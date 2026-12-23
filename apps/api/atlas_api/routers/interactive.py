"""Public interactive endpoints: simulations and the assistant. Stateless apart from a run log of parameters."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from atlas_analytics.calculators import CALCULATORS
from atlas_research import assistant as assistant_mod
from atlas_simulation.journey import JourneyParams, journey
from atlas_simulation.ledger import PRESET_STEPS, LedgerError, build, statement
from atlas_simulation.models import MODEL_VERSION, MODELS, NOTICE, parameter_schema, run_model, sensitivity
from sector_core import models as m
from sector_core.disclosure import public_filter

from ..deps import Db, strict_limit

router = APIRouter()


def _invalid(exc: ValidationError) -> HTTPException:
    return HTTPException(422, [{"field": ".".join(str(x) for x in e["loc"]) or "form", "message": e["msg"].removeprefix("Value error, ")} for e in exc.errors()])


# ----------------------------------------------------------------------------- journeys and calculators
@router.get("/journeys/records", tags=["journeys"])
def records_journey(search_a: int = Query(2, ge=1, le=60), search_b: int = Query(4, ge=1, le=60), search_c: int = Query(3, ge=1, le=60), review: int = Query(2, ge=0, le=60),
                    correction: bool = False) -> dict:
    return journey(JourneyParams(search_days=(search_a, search_b, search_c), review_days=review, correction=correction))


@router.get("/journeys/dollar", tags=["journeys"])
def dollar_journey(steps: str = Query("", max_length=200), fiscal_year: int | None = Query(None, ge=2000, le=2100)) -> dict:
    wanted = [s for s in steps.split(",") if s]
    try:
        out = statement(build(wanted), fiscal_year)
    except LedgerError as exc:
        raise HTTPException(422, str(exc))
    return out | {"steps": wanted, "available_steps": [{"id": k, "type": e.entry_type, "memo": e.memo, "amount_cents": e.amount_cents, "fiscal_year": e.fiscal_year} for k, e in PRESET_STEPS.items()]}


@router.get("/calculators", tags=["calculators"])
def calculators() -> dict:
    out = []
    for slug, (name, cls, fn) in CALCULATORS.items():
        fields = [{"name": k, "title": f.title or k, "default": f.default, "kind": "list" if k == "days" else "text" if k == "measure" else "number"} for k, f in cls.model_fields.items()]
        out.append({"slug": slug, "name": name, "fields": fields, "example": fn(cls())})
    return {"calculators": out, "note": "Values you enter are used for this calculation only and are not stored."}


@router.post("/calculators/{slug}", tags=["calculators"], dependencies=[Depends(strict_limit("calc", 120))])
def calculate(slug: str, values: dict[str, Any]) -> dict:
    if slug not in CALCULATORS:
        raise HTTPException(404, "Unknown calculator")
    _, cls, fn = CALCULATORS[slug]
    try:
        return fn(cls(**values))
    except ValidationError as exc:
        raise _invalid(exc)




@router.get("/simulations", tags=["simulation"])
def simulations(db: Db) -> dict:
    out = []
    for rec in db.scalars(select(m.SimulationModel).where(public_filter(m.SimulationModel)).order_by(m.SimulationModel.id)):
        if rec.slug in MODELS:
            out.append({"slug": rec.slug, "name": rec.name, "category": rec.category, "summary": rec.summary, "details": rec.details,
                        "classification": rec.classification, "parameters": parameter_schema(rec.slug), "example_intervention": MODELS[rec.slug][3], "model_version": MODEL_VERSION})
    return {"models": out, "notice": NOTICE}


class RunRequest(BaseModel):
    params: dict[str, Any] = Field(default_factory=dict)
    seed: int = Field(42, ge=0, le=2**31 - 1)


@router.post("/simulations/{slug}/run", tags=["simulation"], dependencies=[Depends(strict_limit("sim", 40))])
def simulate(slug: str, req: RunRequest, db: Db) -> dict:
    if slug not in MODELS:
        raise HTTPException(404, "Unknown model")
    try:
        result = run_model(slug, req.params, req.seed)
    except ValidationError as exc:
        raise _invalid(exc)
    db.add(m.SimulationRun(model_slug=slug, params=result["params"], seed=req.seed, summary={"headline": result["headline"]}))
    db.commit()
    return result


@router.post("/simulations/{slug}/sensitivity", tags=["simulation"], dependencies=[Depends(strict_limit("sens", 10))])
def simulate_sensitivity(slug: str, req: RunRequest) -> dict:
    if slug not in MODELS:
        raise HTTPException(404, "Unknown model")
    try:
        return sensitivity(slug, req.params, req.seed)
    except ValidationError as exc:
        raise _invalid(exc)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=assistant_mod.MAX_QUESTION)
    mode: str = Field("beginner", pattern="^(beginner|advanced)$")


@router.get("/assistant/status", tags=["assistant"])
def assistant_status() -> dict:
    gen = assistant_mod.generative_available()
    return {"mode": "generative" if gen else "extractive", "generative": gen,
            "description": ("Answers are written by an AI model from retrieved Atlas passages and cite them." if gen else
                            "No AI model is configured. The assistant retrieves and shows the most relevant Atlas passages with their sources."),
            "examples": assistant_mod.EXAMPLES}


@router.post("/assistant/ask", tags=["assistant"], dependencies=[Depends(strict_limit("ask", 12))])
def ask(req: AskRequest, db: Db) -> dict:
    return assistant_mod.answer(db, req.question, req.mode)
