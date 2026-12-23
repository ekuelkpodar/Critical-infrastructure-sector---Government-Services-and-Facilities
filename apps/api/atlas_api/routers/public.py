"""Public read-only endpoints. Everything here passes the server-side disclosure filter."""
from __future__ import annotations

import csv
import io
import json
import re
from collections import Counter, defaultdict
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import func, or_, select

from atlas_analytics import observations as obs
from atlas_analytics.calculators import comparison_guard
from atlas_research.index import get_index
from sector_core import models as m
from sector_core.contract import (
    ContractEntity,
    ContractObservation,
    ContractRelationship,
    ContractSource,
    SectorContract,
    SectorDependency,
)
from sector_core.disclosure import MISSING_STATUSES, csv_safe, public_filter, scrub, visible_statuses
from sector_core.registry import CONTENT_TYPES, PREFIX_TO_TYPE
from sector_core.sectors import SECTOR_ALIASES, canonical_sector
from sector_core.settings import get_settings

from ..deps import Db

router = APIRouter()


# ----------------------------------------------------------------------------- helpers
def _sources(db, slugs: list[str]) -> list[dict]:
    if not slugs:
        return []
    rows = {s.slug: s for s in db.scalars(select(m.Source).where(m.Source.slug.in_(slugs)))}
    return [{"slug": s, "name": rows[s].name, "publisher": rows[s].publisher, "url": rows[s].url or None, "license": rows[s].license}
            for s in slugs if s in rows]


def _node_lookup(db, keys: list[str]) -> dict[str, m.KnowledgeGraphNode]:
    if not keys:
        return {}
    return {n.key: n for n in db.scalars(select(m.KnowledgeGraphNode).where(m.KnowledgeGraphNode.key.in_(keys), public_filter(m.KnowledgeGraphNode)))}


def _list_item(ct, rec) -> dict:
    extra, details = rec.extra or {}, rec.details or {}
    d = {"slug": rec.slug, "key": ct.key_for(rec), "name": rec.name, "category": rec.category, "summary": rec.summary, "route": ct.route_for(rec),
         "classification": rec.classification, "last_verified": rec.last_verified.isoformat() if rec.last_verified else None, "review_state": rec.status,
         "topics": extra.get("topics") or []}
    for col in ct.columns:
        d[col] = getattr(rec, col)
    if ct.table == "security_controls":
        d["csf_function"] = details.get("csf_function")
        d["owner_role"] = details.get("owner_role")
        d["details"] = {k: details.get(k) for k in ("csf_function", "owner_role", "review_frequency", "implementation_checklist")}
    elif ct.table == "learning_courses":
        d.update(lessons=len(rec.modules), questions=len(rec.quizzes), reading_time=details.get("reading_time"))
    elif ct.table in ("glossary_terms", "concepts"):
        d["details"] = details
    elif ct.table == "topics":
        d["tool"] = extra.get("tool")
    return d


# ----------------------------------------------------------------------------- generic content
@router.get("/content/{table}", tags=["content"])
def list_content(table: str, db: Db, q: str | None = Query(None, max_length=120), category: str | None = None, topic: str | None = None,
                 kind: str | None = None, doc_type: str | None = None) -> dict:
    ct = CONTENT_TYPES.get(table)
    if ct is None:
        raise HTTPException(404, "Unknown content type")
    base = list(db.scalars(select(ct.model).where(public_filter(ct.model)).order_by(ct.model.id)))
    rows = base
    if category:
        rows = [r for r in rows if r.category == category or (r.details or {}).get("csf_function") == category]
    if topic:
        rows = [r for r in rows if topic in ((r.extra or {}).get("topics") or [])]
    if kind:
        rows = [r for r in rows if getattr(r, "kind", None) in kind.split(",")]
    if doc_type:
        rows = [r for r in rows if getattr(r, "doc_type", None) == doc_type]
    if q:
        ql = q.lower()
        rows = [r for r in rows if ql in f"{r.name} {r.summary} {r.category}".lower()]
    cats = Counter(r.category for r in base if r.category)
    return scrub({"type": table, "label": ct.label, "count": len(rows), "total": len(base), "categories": [{"name": k, "count": v} for k, v in cats.items()],
                  "items": [_list_item(ct, r) for r in rows]})


@router.get("/content/{table}/{slug}", tags=["content"])
def get_content(table: str, slug: str, db: Db) -> dict:
    ct = CONTENT_TYPES.get(table)
    if ct is None:
        raise HTTPException(404, "Unknown content type")
    rec = db.scalar(select(ct.model).where(ct.model.slug == slug, public_filter(ct.model)))
    if rec is None:
        raise HTTPException(404, "Not found")
    key = ct.key_for(rec)
    out = _list_item(ct, rec) | {"type": table, "type_label": ct.label, "details": rec.details or {}, "layers": (rec.extra or {}).get("layers"),
                                "sources": _sources(db, rec.source_refs or [])}
    # Related entities come from the graph in both directions, so they always resolve to visible records.
    edges = list(db.scalars(select(m.KnowledgeGraphEdge).where(
        or_(m.KnowledgeGraphEdge.source_key == key, m.KnowledgeGraphEdge.target_key == key), public_filter(m.KnowledgeGraphEdge))))
    nodes = _node_lookup(db, [e.target_key if e.source_key == key else e.source_key for e in edges])
    out["related"] = []
    for e in edges:
        other = e.target_key if e.source_key == key else e.source_key
        n = nodes.get(other)
        if n is not None and n.type != "Source":
            out["related"].append({"key": other, "label": n.label, "type": n.type, "route": n.route, "rel": e.rel_type,
                                   "direction": "out" if e.source_key == key else "in", "confidence": e.confidence})
    if table == "regulatory_documents":
        out["versions"] = [{"label": v.label, "date": v.date, "change_summary": v.change_summary} for v in rec.versions]
    elif table == "incidents":
        out["lessons"] = [{"lesson": x.lesson, "kind": x.kind, "evidence_status": x.evidence_status} for x in rec.lessons]
    elif table == "learning_courses":
        out["modules"] = [{"slug": x.slug, "title": x.title, "body": x.body, "key_terms": x.key_terms, "see_also": x.see_also} for x in rec.modules]
        out["quiz"] = [{"id": x.position, "question": x.question, "options": x.options} for x in rec.quizzes]  # answers stay on the server
    return scrub(out)


@router.post("/courses/{slug}/check", tags=["content"])
def check_quiz(slug: str, answers: dict[str, int], db: Db) -> dict:
    """Score a quiz attempt. Nothing is stored: guest progress lives in the browser."""
    course = db.scalar(select(m.LearningCourse).where(m.LearningCourse.slug == slug, public_filter(m.LearningCourse)))
    if course is None:
        raise HTTPException(404, "Not found")
    results = [{"id": q.position, "chosen": answers.get(str(q.position)), "correct": answers.get(str(q.position)) == q.answer_index,
                "answer_index": q.answer_index, "explanation": q.explanation} for q in course.quizzes]
    correct, total = sum(r["correct"] for r in results), len(results)
    return {"course": slug, "correct": correct, "total": total, "passed": total > 0 and correct / total >= 0.7, "results": results}


# ----------------------------------------------------------------------------- site state and overview
@router.get("/status", tags=["operations"])
def site_status(db: Db) -> dict:
    counts = Counter()
    for ct in CONTENT_TYPES.values():
        for st, n in db.execute(select(ct.model.status, func.count()).group_by(ct.model.status)):
            counts[st] += n
    preview = get_settings().preview
    return {"editorial_preview": preview, "content_by_status": dict(counts),
            "message": "Local preview. Records are machine-checked and sourced, but no person has completed editorial review." if preview else None}


@router.get("/sectors/{slug}", tags=["content"])
def sector_identity(slug: str, db: Db) -> dict:
    canonical = canonical_sector(slug)
    s = db.scalar(select(m.Sector).where(m.Sector.slug == canonical)) if canonical else None
    if s is None:
        raise HTTPException(404, "Unknown sector")
    return {"requested": slug, "slug": s.slug, "is_alias": slug != s.slug, "number": s.number, "name": s.name, "srma": s.srma, "is_primary": s.is_primary,
            "aliases": sorted(db.scalars(select(m.SectorAlias.alias).where(m.SectorAlias.sector_slug == s.slug)))}


KPIS = [
    ("governments", "Government units", "government-units", "government:all", "census-government-units", "Federal, state and local governments. Tribal governments are not part of this count."),
    ("workforce", "State and local jobs (full-time equivalent)", "public-employment-fte", "state-local:total", "census-public-employment", "State and local governments only, in one March pay period. Federal jobs are not included."),
    ("spending", "State and local direct general spending", "state-local-expenditure", "state-local:direct-general", "census-government-finances", "State and local governments only, for one survey fiscal year."),
    ("students", "Public school students", "public-school-enrollment", "students:public-k12", "nces-public-enrollment", "Public elementary and secondary schools in the 50 states and the District of Columbia."),
    ("space", "Federal owned building area", "federal-owned-area-by-use", "use:total", "gsa-federal-real-property", "Owned buildings reported by executive branch agencies. Leased space is separate."),
    ("visits", "National park recreation visits", "park-recreation-visits", "visits:recreation", "nps-visitation", "Entries to reporting park units, not unique visitors."),
]


@router.get("/overview", tags=["statistics"])
def overview(db: Db) -> dict:
    regions = obs.region_names(db)
    sector = db.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    kpis = []
    for id_, label, metric, entity, dataset, note in KPIS:
        o = obs.latest(db, metric, entity, dataset=dataset)
        if o is not None:
            kpis.append({"id": id_, "label": label, "group": o.metric.domain, "note": note, "observation": obs.full(o, regions)})
    counts = {ct.table: db.scalar(select(func.count()).select_from(ct.model).where(public_filter(ct.model))) or 0 for ct in CONTENT_TYPES.values()}
    dims = obs.distinct_dimensions(db)
    return {"sector": {"slug": sector.slug, "name": sector.name, "number": sector.number, "description": sector.description, "srma": sector.srma,
                       "sources": _sources(db, ["cisa-gsf-sector", "nsm-22"])},
            "kpis": kpis, "kpi_note": "These six figures count different things, in different years. They cannot be added or ranked against each other.",
            "coverage": counts | {"observations": sum(d["n"] for d in dims), "metrics": len({d["metric"] for d in dims}),
                                  "datasets": len({v for v in obs.latest_version_ids(db)})}}


@router.get("/coverage", tags=["data"])
def coverage(db: Db) -> dict:
    """What each measure covers, and what the Atlas does not have."""
    dims = obs.distinct_dimensions(db)
    counts: dict[str, Counter] = defaultdict(Counter)
    q = (select(m.Metric.slug, m.StatisticalObservation.suppression_status, func.count()).join(m.Metric, m.Metric.id == m.StatisticalObservation.metric_id)
         .where(public_filter(m.StatisticalObservation), m.StatisticalObservation.dataset_version_id.in_(obs.latest_version_ids(db)))
         .group_by(m.Metric.slug, m.StatisticalObservation.suppression_status))
    for slug, st, n in db.execute(q):
        counts[slug][st] += n
    out = []
    for mt in db.scalars(select(m.Metric).order_by(m.Metric.domain, m.Metric.name)):
        mine = [d for d in dims if d["metric"] == mt.slug]
        if mine:
            out.append({"metric": mt.slug, "name": mt.name, "domain": mt.domain, "universe": mt.universe, "levels": sorted({d["level"] for d in mine}),
                        "periods": sorted({d["period"] for d in mine}), "statuses": dict(counts[mt.slug]), "limitations": mt.limitations})
    return {"measures": out, "missing_statuses": list(MISSING_STATUSES), "unavailable": UNAVAILABLE,
            "geography": "National, state, District of Columbia and territory totals. Nothing below state level is stored."}


UNAVAILABLE = [
    {"label": "Freedom of information request volumes and processing times", "reason": "FOIA.gov publishes annual reports, but no stable aggregate download was retrieved for this edition.", "source": "foia-gov"},
    {"label": "Tribal government workforce, finance and service counts", "reason": "The Census of Governments does not cover Tribal governments. No substitute value is estimated.", "source": "bia"},
    {"label": "State and local building area and condition", "reason": "No complete national source was found. Federal property data must not be read as a total for all governments.", "source": "gsa-frpp"},
    {"label": "Counts of school districts, schools and colleges", "reason": "The selected NCES tables could not be retrieved in this edition. Independent school district governments from the Census are a different count.", "source": "nces-ccd"},
    {"label": "Local service completion times", "reason": "Places define and record these differently, so there is no comparable national measure.", "source": "applied-insight-editorial"},
    {"label": "Remedies and closure status of audit findings", "reason": "Each case page states what was verified. There is no combined statistic.", "source": "gao"},
]


# ----------------------------------------------------------------------------- observations
@router.get("/metrics", tags=["statistics"])
def metrics(db: Db) -> dict:
    dims = obs.distinct_dimensions(db)
    by_metric: dict[str, dict[str, Any]] = {}
    for d in dims:
        e = by_metric.setdefault(d["metric"], {"entities": {}, "levels": set(), "periods": set(), "n": 0})
        e["entities"][d["entity_key"]] = d["entity_label"]
        e["levels"].add(d["level"]); e["periods"].add(d["period"]); e["n"] += d["n"]
    out = []
    for mt in db.scalars(select(m.Metric).order_by(m.Metric.domain, m.Metric.name)):
        e = by_metric.get(mt.slug)
        if e is None:
            continue
        out.append({"slug": mt.slug, "name": mt.name, "definition": mt.definition, "unit": mt.unit, "domain": mt.domain,
                    "methodology": mt.methodology, "limitations": mt.limitations, "universe": mt.universe, "additive": mt.additive, "observations": e["n"],
                    "entities": [{"key": k, "label": v} for k, v in sorted(e["entities"].items())] if e else [],
                    "levels": sorted(e["levels"]) if e else [], "periods": sorted(e["periods"]) if e else []})
    return {"metrics": out}


@router.get("/observations", tags=["statistics"])
def observations(db: Db, metric: str | None = None, entity: str | None = None, region: str | None = None, level: str | None = None,
                 period: str | None = None, dataset: str | None = None, domain: str | None = None, version: int | None = None,
                 format: str = Query("json", pattern="^(json|csv)$"), limit: int = Query(2000, ge=1, le=20000)) -> Any:
    rows = obs.fetch(db, limit=limit, metric=metric, entity_key=entity, region=region, region_level=level, period=period,
                     dataset=dataset, domain=domain, version_id=version)
    regions = obs.region_names(db)
    if format == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["metric", "metric_definition", "entity_key", "entity_label", "region_code", "region_name", "period", "value", "unit",
                    "suppression_status", "quality_flag", "coverage", "note", "source", "source_url", "dataset", "dataset_version", "retrieved_at",
                    "reviewed_by_person_on", "methodology", "limitations"])
        for o in rows:
            v, ds = o.dataset_version, o.dataset_version.dataset
            # An empty value cell means "missing/suppressed" (see suppression_status). It is never written as 0.
            w.writerow([csv_safe(c) for c in [o.metric.slug, o.metric.definition, o.entity_key, o.entity_label, o.region_code, regions[o.region_code].name, o.period,
                        "" if o.value is None else repr(o.value) if o.value != int(o.value) else int(o.value), o.unit, o.suppression_status,
                        o.quality_flag or "", o.coverage or "", o.note or "", o.source.name, o.source.url or "", ds.slug, v.version_label,
                        v.retrieved_at.isoformat(), v.verified_at.isoformat() if v.verified_at else "", ds.methodology or "", ds.limitations or ""]])
        name = re.sub(r"[^A-Za-z0-9\-]+", "", "-".join(filter(None, ["atlas", metric, entity, region, period])))
        return Response(buf.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": f'attachment; filename="{name}.csv"'})
    prov: dict[str, dict] = {}
    for o in rows:
        prov.setdefault(o.dataset_version.dataset.slug, obs.provenance(o) | {"metric": None})
    return {"count": len(rows), "truncated": len(rows) == limit, "rows": [obs.compact(o) | {"region_name": regions[o.region_code].name} for o in rows],
            "provenance": prov}


@router.get("/observations/{obs_id}", tags=["statistics"])
def observation(obs_id: int, db: Db) -> dict:
    o = db.scalar(select(m.StatisticalObservation).where(m.StatisticalObservation.id == obs_id, public_filter(m.StatisticalObservation)))
    if o is None or o.dataset_version.status not in visible_statuses():
        raise HTTPException(404, "Not found")
    return obs.full(o, obs.region_names(db))


@router.get("/compare", tags=["statistics"])
def compare_measures(db: Db, a: str, a_entity: str, b: str, b_entity: str, a_period: str, b_period: str, region: str = "US") -> dict:
    """Two measures side by side. Unsafe comparisons return the reason and no ratio."""
    regions = obs.region_names(db)
    found = []
    for metric, entity, period in ((a, a_entity, a_period), (b, b_entity, b_period)):
        rows = obs.fetch(db, metric=metric, entity_key=entity, region=region, period=period)
        if not rows:
            raise HTTPException(404, f"No {metric} value for this selection")
        found.append(rows[0])
    desc = [dict(metric=o.metric.slug, unit=o.unit, period=o.period, period_type=o.period_type, universe=o.metric.universe, level=regions[o.region_code].level) for o in found]
    reasons = comparison_guard(*desc)
    x, y = found[0].value, found[1].value
    if x is None or y is None:
        reasons.append("One of the values is missing.")
    return {"a": obs.full(found[0], regions), "b": obs.full(found[1], regions), "allowed": not reasons, "reasons": reasons,
            "difference": None if reasons else y - x, "percent_change": None if reasons or x == 0 else round(100 * (y - x) / x, 2)}


# ----------------------------------------------------------------------------- atlas (state and territory totals only)
# Computed by the Atlas from two measures that cover the same places and year.
DERIVED = {
    "fte-per-1000": dict(name="State and local FTE per 1,000 residents", unit="FTE per 1,000 residents", numerator="public-employment-fte", scale=1000, domain="workforce",
                         definition="March full-time equivalent employment divided by July resident population of the same year, times 1,000.",
                         limitations="States divide work between governments and contractors differently. A higher or lower rate is not a measure of quality."),
    "spending-per-resident": dict(name="State and local spending per resident", unit="USD per resident", numerator="state-local-expenditure", scale=1, domain="finance",
                                  definition="Direct spending in survey fiscal year 2022 divided by resident population on July 1, 2022.",
                                  limitations="Fiscal years and prices differ between places. Spending is not a measure of results."),
}


@router.get("/atlas/options", tags=["atlas"])
def atlas_options(db: Db) -> dict:
    dims = [d for d in obs.distinct_dimensions(db) if d["level"] in ("state", "territory")]
    metrics_ = {x.slug: x for x in db.scalars(select(m.Metric))}
    layers: dict[str, dict] = {}
    for d in dims:
        mt = metrics_[d["metric"]]
        layer = layers.setdefault(mt.slug, {"metric": mt.slug, "name": mt.name, "unit": mt.unit, "domain": mt.domain, "definition": mt.definition, "limitations": mt.limitations,
                                            "universe": mt.universe, "period_type": d["period_type"], "periods": set(), "entities": {}, "derived": False})
        layer["periods"].add(d["period"])
        layer["entities"][d["entity_key"]] = d["entity_label"]
    for slug, x in DERIVED.items():
        src, pop = layers.get(x["numerator"]), layers.get("resident-population")
        if src and pop:
            layers[slug] = {"metric": slug, **{k: x[k] for k in ("name", "unit", "domain", "definition", "limitations")}, "universe": "State and local governments and their residents",
                            "period_type": src["period_type"], "periods": src["periods"] & pop["periods"], "entities": src["entities"], "derived": True}
    out = [x | {"periods": sorted(x["periods"]), "entities": [{"key": k, "label": v} for k, v in sorted(x["entities"].items(), key=lambda kv: (not kv[0].endswith((":total", ":all", ":direct-general")), kv[1]))]}
           for x in layers.values()]
    return {"layers": sorted(out, key=lambda x: (x["domain"], x["name"])), "geography": "States, the District of Columbia and, where the source covers them, territories."}


@router.get("/atlas/data", tags=["atlas"])
def atlas_data(db: Db, metric: str, period: str, entity: str) -> dict:
    regions = obs.region_names(db)
    derived = DERIVED.get(metric)
    data = obs.fetch(db, metric=derived["numerator"] if derived else metric, entity_key=entity, period=period)
    pop = {o.region_code: o for o in obs.fetch(db, metric="resident-population", period=period)} if derived else {}
    if not data or (derived and not pop):
        raise HTTPException(404, "No data for this selection")
    rows, national = [], None
    for o in data:
        r = regions[o.region_code]
        row = {"code": o.region_code, "abbrev": r.abbrev, "name": r.name, "level": r.level, "value": o.value, "suppression_status": o.suppression_status,
               "quality_flag": o.quality_flag, "detail": o.note or o.coverage, "observation_id": o.id}
        if derived:
            d = pop.get(o.region_code)
            ok = d is not None and d.value and o.value is not None
            row.update(value=round(o.value / d.value * derived["scale"], 3) if ok else None, suppression_status="none" if ok else "not_available",
                       detail=f"{o.value:,.0f} / {d.value:,.0f} residents" if ok else None, numerator=o.value, denominator=d.value if d else None)
        if r.level == "nation":
            national = row
        else:
            rows.append(row)
    sample = data[0]
    p = obs.provenance(sample)
    info = p["metric"] if not derived else {"slug": metric, **{k: derived[k] for k in ("name", "unit", "definition", "limitations", "domain")}, "universe": "State and local governments and their residents",
                                             "methodology": "Computed by the Atlas from two published datasets."}
    return {"metric": info, "period": period, "period_type": sample.period_type, "entity": {"key": entity, "label": sample.entity_label}, "rows": rows, "national": national,
            "coverage": sample.dataset_version.dataset.coverage, "provenance": p, "also_uses": obs.provenance(next(iter(pop.values()))) if derived else None, "derived": bool(derived)}


@router.get("/atlas/region/{code}", tags=["atlas"])
def atlas_region(code: str, db: Db) -> dict:
    regions = obs.region_names(db)
    r = regions.get(code)
    if r is None or r.level == "region":
        raise HTTPException(404, "Unknown region")
    by: dict[tuple[str, str], list] = defaultdict(list)
    for o in obs.fetch(db, region=code):
        by[(o.metric.slug, o.entity_key)].append(o)
    lead = (":total", ":all", ":direct-general", ":general-revenue", ":resident", ":public-k12", "award:grants", "award:contracts", "owner:federal", "owner:state", "owner:local")
    rows = [obs.full(v[-1], regions) for (_, ent), v in by.items() if ent.endswith(lead) or v[-1].metric.domain in ("elections", "heritage")]
    return {"region": {"code": r.code, "abbrev": r.abbrev, "name": r.name, "level": r.level, "census_region": r.census_region},
            "headline": sorted(rows, key=lambda x: (x["metric"]["domain"], x["metric"]["name"], x["entity"]["label"] or "")),
            "note": "Each row has its own source, period and universe. A missing value is not a zero."}


# ----------------------------------------------------------------------------- knowledge graph
GUIDED_PATHS = [
    {"slug": "records-service", "title": "A public records service",
     "description": "From the law that creates a right, through the people and channel, to the record and the control that protects it.",
     "keys": ["regulation:state-public-records-laws", "service:public-records-request", "role:records-officer", "channel:online-portal", "recordclass:request-log", "archetype:records-center", "control:accessible-content-publishing"]},
    {"slug": "school-support", "title": "School support",
     "description": "How a student service connects districts, education records, buildings and continuity.",
     "keys": ["unit:independent-school-district", "service:student-support-services", "regulation:ferpa", "recordclass:education-record", "archetype:elementary-secondary-school", "topic:education", "control:alternate-channel-activation"]},
    {"slug": "grant-program", "title": "A grant program",
     "description": "From budget authority to an award, a payment and the rules that apply to it.",
     "keys": ["account:budget-authority", "account:obligation", "account:outlay", "award:grant", "service:grant-application-administration", "regulation:uniform-guidance-2cfr200", "control:payment-change-verification"]},
]


def _graph_payload(db, nodes: list[m.KnowledgeGraphNode], edges: list[m.KnowledgeGraphEdge]) -> dict:
    keys = {n.key for n in nodes}
    return {
        "nodes": [{"key": n.key, "type": n.type, "label": n.label, "route": n.route, "classification": n.classification, "summary": n.summary} for n in nodes],
        "edges": [{"id": e.id, "source": e.source_key, "target": e.target_key, "rel": e.rel_type, "confidence": e.confidence,
                   "verification_status": e.verification_status, "assertion": e.assertion} for e in edges if e.source_key in keys and e.target_key in keys],
    }


@router.get("/graph", tags=["knowledge graph"])
def graph(db: Db, types: str | None = None, rels: str | None = None, q: str | None = None, center: str | None = None,
          depth: int = Query(1, ge=1, le=2), path: str | None = None, limit: int = Query(350, ge=10, le=1500)) -> dict:
    all_nodes = list(db.scalars(select(m.KnowledgeGraphNode).where(public_filter(m.KnowledgeGraphNode))))
    all_edges = list(db.scalars(select(m.KnowledgeGraphEdge).where(public_filter(m.KnowledgeGraphEdge))))
    meta = {"missing_path_nodes": [k for p in GUIDED_PATHS for k in p["keys"] if k not in {n.key for n in all_nodes}], "types": dict(Counter(n.type for n in all_nodes)), "rels": dict(Counter(e.rel_type for e in all_edges)),
            "total_nodes": len(all_nodes), "total_edges": len(all_edges),
            "guided_paths": [{k: p[k] for k in ("slug", "title", "description")} for p in GUIDED_PATHS]}
    by_key = {n.key: n for n in all_nodes}
    type_set = set(types.split(",")) if types else None
    rel_set = set(rels.split(",")) if rels else None
    edges = [e for e in all_edges if not rel_set or e.rel_type in rel_set]
    adj: dict[str, list[m.KnowledgeGraphEdge]] = defaultdict(list)
    for e in edges:
        adj[e.source_key].append(e); adj[e.target_key].append(e)

    highlight: list[str] = []
    if path:
        gp = next((p for p in GUIDED_PATHS if p["slug"] == path), None)
        if gp is None:
            raise HTTPException(404, "Unknown guided path")
        highlight = [k for k in gp["keys"] if k in by_key]
        keep = set(highlight)
        for k in highlight:
            for e in adj[k][:14]:
                other = e.target_key if e.source_key == k else e.source_key
                if by_key[other].type not in ("Source", "Dataset"):
                    keep.add(other)
                if len(keep) > 90:
                    break
    elif center:
        if center not in by_key:
            raise HTTPException(404, "Unknown node")
        keep, frontier = {center}, {center}
        for _ in range(depth):
            nxt = set()
            for k in frontier:
                for e in adj[k]:
                    other = e.target_key if e.source_key == k else e.source_key
                    if not type_set or by_key[other].type in type_set or other == center:
                        nxt.add(other)
            frontier = nxt - keep
            keep |= nxt
    else:
        cand = [n for n in all_nodes if (not type_set or n.type in type_set)]
        if not type_set:
            cand = [n for n in cand if n.type not in ("Source", "Dataset")]  # provenance nodes are opt-in to keep the default view legible
        if q:
            ql = q.lower()
            cand = [n for n in cand if ql in n.label.lower() or ql in n.key]
        keep = {n.key for n in cand}
    nodes = [by_key[k] for k in keep]
    truncated = len(nodes) > limit
    if truncated:
        deg = Counter()
        for e in edges:
            if e.source_key in keep and e.target_key in keep:
                deg[e.source_key] += 1; deg[e.target_key] += 1
        must = set(highlight) | ({center} if center else set())
        nodes = sorted(nodes, key=lambda n: (n.key not in must, -deg[n.key]))[:limit]
    return _graph_payload(db, nodes, edges) | {"meta": meta, "truncated": truncated, "highlight": highlight,
                                              "path": next((p for p in GUIDED_PATHS if p["slug"] == path), None) if path else None}


@router.get("/graph/node", tags=["knowledge graph"])
def graph_node(key: str, db: Db) -> dict:
    n = db.scalar(select(m.KnowledgeGraphNode).where(m.KnowledgeGraphNode.key == key, public_filter(m.KnowledgeGraphNode)))
    if n is None:
        raise HTTPException(404, "Unknown node")
    edges = list(db.scalars(select(m.KnowledgeGraphEdge).where(or_(m.KnowledgeGraphEdge.source_key == key, m.KnowledgeGraphEdge.target_key == key),
                                                               public_filter(m.KnowledgeGraphEdge))))
    others = _node_lookup(db, [e.target_key if e.source_key == key else e.source_key for e in edges])
    rels = []
    for e in edges:
        other = others.get(e.target_key if e.source_key == key else e.source_key)
        if other is None:
            continue
        rels.append({"id": e.id, "rel": e.rel_type, "direction": "out" if e.source_key == key else "in",
                     "other": {"key": other.key, "label": other.label, "type": other.type, "route": other.route},
                     "source_identifier": e.source_slug, "citation_url": e.citation_url, "evidence": e.evidence, "confidence": e.confidence, "confidence_rationale": e.confidence_rationale, "scope": e.scope, "assertion": e.assertion,
                     "review_state": e.review_state,
                     "valid_from": e.valid_from, "valid_to": e.valid_to, "publication_date": e.publication_date,
                     "review_date": e.review_date.isoformat() if e.review_date else None, "verification_status": e.verification_status,
                     "disclosure_classification": e.classification})
    return {"key": n.key, "type": n.type, "label": n.label, "summary": n.summary, "route": n.route, "classification": n.classification, "relationships": rels}


@router.get("/graph/export", tags=["knowledge graph"])
def graph_export(db: Db, types: str | None = None, rels: str | None = None) -> Response:
    """Export of the approved public graph (published nodes and edges only) with edge provenance."""
    type_set = set(types.split(",")) if types else None
    rel_set = set(rels.split(",")) if rels else None
    nodes = [n for n in db.scalars(select(m.KnowledgeGraphNode).where(public_filter(m.KnowledgeGraphNode))) if not type_set or n.type in type_set]
    keys = {n.key for n in nodes}
    edges = [e for e in db.scalars(select(m.KnowledgeGraphEdge).where(public_filter(m.KnowledgeGraphEdge)))
             if e.source_key in keys and e.target_key in keys and (not rel_set or e.rel_type in rel_set)]
    payload = {"title": "Government Services and Facilities Intelligence Atlas - public knowledge graph", "publisher": "Applied Insight",
               "format_version": "1.0.0", "notice": "Concepts, categories and public documents only. Contains no named sites, offices or people.",
               "nodes": [{"key": n.key, "type": n.type, "label": n.label, "summary": n.summary} for n in nodes],
               "edges": [{"source": e.source_key, "target": e.target_key, "type": e.rel_type, "source_identifier": e.source_slug, "citation_url": e.citation_url,
                          "evidence": e.evidence, "scope": e.scope, "assertion": e.assertion, "review_state": e.review_state, "classification": e.classification,
                          "valid_from": e.valid_from, "valid_to": e.valid_to, "confidence": e.confidence, "confidence_rationale": e.confidence_rationale, "verification_status": e.verification_status,
                          "review_date": e.review_date.isoformat() if e.review_date else None} for e in edges]}
    return Response(json.dumps(scrub(payload), indent=1, default=str), media_type="application/json",
                    headers={"Content-Disposition": 'attachment; filename="atlas-knowledge-graph.json"'})


# ----------------------------------------------------------------------------- other sectors
@router.get("/dependencies", tags=["relationships"])
def dependencies(db: Db) -> dict:
    by = {r.other_sector: r for r in db.scalars(select(m.SectorRelationship).where(public_filter(m.SectorRelationship)))}
    out = []
    for s in db.scalars(select(m.Sector).order_by(m.Sector.number)):
        r = by.get(s.slug)
        if not s.is_primary and r is not None:
            out.append({"slug": s.slug, "name": s.name, "number": s.number, "srma": s.srma, **{k: getattr(r, k) for k in
                        ("direction", "exchanged", "description", "scope", "continuity_practice", "uncertainty", "strength")}, "sources": _sources(db, r.source_refs or [])})
    return {"sectors": out, "strengths": ["direct", "indirect", "conditional", "insufficient_evidence"],
            "note": "General relationships between sectors, written by the editors. This is not a map of real operational dependencies, and it does not rank exposure."}


@router.get("/contract", tags=["relationships"])
def contract(db: Db, observations: int = Query(200, ge=0, le=2000)) -> SectorContract:
    """Versioned read-only reference contract for other sector atlases. Integrations are proposed, not live."""
    sector = db.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    nodes = {n.key: n for n in db.scalars(select(m.KnowledgeGraphNode).where(public_filter(m.KnowledgeGraphNode), m.KnowledgeGraphNode.type.not_in(("Source", "Sector"))).order_by(m.KnowledgeGraphNode.key))}
    edges = list(db.scalars(select(m.KnowledgeGraphEdge).where(public_filter(m.KnowledgeGraphEdge)).order_by(m.KnowledgeGraphEdge.id)))
    regions = obs.region_names(db)
    cites: dict[str, list[str]] = defaultdict(list)
    for e in edges:
        if e.target_key.startswith("source:") and e.source_key in nodes:
            cites[e.source_key].append(e.target_key[7:])
    rows = [o for _, _, metric, entity, dataset, _ in KPIS for o in obs.fetch(db, metric=metric, entity_key=entity, dataset=dataset)][:observations]
    used = {s for v in cites.values() for s in v} | {o.source.slug for o in rows} | {e.source_slug for e in edges if e.source_slug}
    return SectorContract(
        sector=sector.slug, sector_number=sector.number, aliases=sorted(SECTOR_ALIASES),
        sources=[ContractSource(**{k: x[k] for k in ("slug", "name", "publisher", "url")}) for x in _sources(db, sorted(used))],
        entities=[ContractEntity(key=n.key, type=n.type, name=n.label, summary=n.summary, classification=n.classification, review_state=n.status, sources=sorted(cites[n.key])) for n in nodes.values()],
        relationships=[ContractRelationship(source=e.source_key, target=e.target_key, type=e.rel_type, scope=e.scope, assertion=e.assertion, confidence=e.confidence, evidence=e.evidence, source_slug=e.source_slug)
                       for e in edges if e.source_key in nodes and e.target_key in nodes],
        observations=[ContractObservation(metric=o.metric.slug, entity_key=o.entity_key, geography=o.region_code, geography_level=regions[o.region_code].level, period=o.period, period_type=o.period_type,
                                          value=o.value, unit=o.unit, missing_status=o.suppression_status, dataset=o.dataset_version.dataset.slug, edition=o.dataset_version.version_label, source_slug=o.source.slug) for o in rows],
        sector_dependencies=[SectorDependency(**{k: getattr(r, k) for k in ("other_sector", "direction", "strength", "exchanged", "uncertainty")})
                             for r in db.scalars(select(m.SectorRelationship).where(public_filter(m.SectorRelationship)))])


@router.get("/contract/schema", tags=["relationships"])
def contract_schema() -> dict:
    return SectorContract.model_json_schema()


# ----------------------------------------------------------------------------- search, data registry, research, route resolution
@router.get("/search", tags=["search"])
def search(db: Db, q: str = Query(..., min_length=1, max_length=120), limit: int = Query(20, ge=1, le=50), types: str | None = None) -> dict:
    hits = get_index(db).search(q, limit=limit, types=set(types.split(",")) if types else None)
    return {"query": q, "count": len(hits), "results": [{"key": d.key, "type": d.type, "type_label": d.type_label, "title": d.title,
                                                         "summary": d.summary[:260], "route": d.route, "score": round(s, 4)} for d, s in hits]}


@router.get("/data/registry", tags=["data"])
def registry(db: Db) -> dict:
    datasets = []
    for ds in db.scalars(select(m.Dataset).order_by(m.Dataset.name)):
        versions = [{"id": v.id, "label": v.version_label, "retrieved_at": v.retrieved_at.isoformat(), "last_verified": v.verified_at.isoformat() if v.verified_at else None,
                     "row_count": v.row_count, "status": v.status, "checksum": v.checksum, "source_urls": (v.source_url or "").split("\n") if v.source_url else [], "snapshot_path": v.snapshot_path,
                     "quality": {k: v.quality_report.get(k) for k in ("rows_read", "rows_valid", "rows_rejected", "rejections", "missing_values", "notes", "publisher", "license", "coverage", "locators", "transformation_version", "checksums") if k in (v.quality_report or {})}}
                    for v in ds.versions if v.status in visible_statuses() and v.classification != "rejected"]
        datasets.append({"slug": ds.slug, "name": ds.name, "description": ds.description, "methodology": ds.methodology, "limitations": ds.limitations,
                         "coverage": ds.coverage, "update_frequency": ds.update_frequency, "source": ds.source.slug, "versions": versions, "loaded": bool(versions)})
    used = Counter()
    for ct in CONTENT_TYPES.values():
        for refs in db.scalars(select(ct.model.source_refs).where(public_filter(ct.model))):
            used.update(refs or [])
    sources = [{"slug": s.slug, "name": s.name, "publisher": s.publisher, "url": s.url or None, "license": s.license, "access_method": s.access_method,
                "notes": s.notes, "content_records_citing": used.get(s.slug, 0), "datasets": [d["slug"] for d in datasets if d["source"] == s.slug]}
               for s in db.scalars(select(m.Source).order_by(m.Source.publisher, m.Source.name))]
    jobs = [{"id": j.id, "adapter": j.adapter, "dataset": j.dataset_slug, "status": j.status, "started_at": j.started_at.isoformat(),
             "rows_read": j.rows_read, "rows_loaded": j.rows_loaded, "rows_rejected": j.rows_rejected}
            for j in db.scalars(select(m.IngestionJob).order_by(m.IngestionJob.id.desc()).limit(25))]
    return {"sources": sources, "datasets": datasets, "ingestion_jobs": jobs,
            "pipeline": ["Find source", "Download", "Check layout", "Validate", "Aggregate", "Apply disclosure rules", "Stage", "Review", "Publish"],
            "classifications": ["public_educational", "public_statistical", "synthetic", "private_organizational", "restricted", "rejected"],
            "workflow": ["draft", "validated", "reviewed", "approved", "published", "archived"],
            "disclosure": {"min_cell_size": get_settings().min_cell_size, "finest_geography": "state or territory"}}


@router.get("/research", tags=["research"])
def research(db: Db, q: str | None = Query(None, max_length=120), theme: str | None = None, year_from: int | None = None, evidence: str | None = None, open_access: bool | None = None,
             limit: int = Query(60, ge=1, le=200)) -> dict:
    P = m.ResearchPublication
    query = select(P).where(public_filter(P), P.is_retracted.is_(False))
    if theme:
        query = query.where(P.theme == theme)
    if evidence:
        query = query.where(P.evidence_class == evidence)
    if year_from:
        query = query.where(P.year >= year_from)
    if open_access is not None:
        query = query.where(P.is_open_access.is_(open_access))
    if q:
        query = query.where(or_(func.lower(P.title).like(f"%{q.lower()}%"), P.openalex_id == q, P.doi == q.lower()))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = list(db.scalars(query.order_by(P.cited_by_count.desc()).limit(limit)))

    def count(col) -> list[dict]:
        return [{"name": k, "count": n} for k, n in db.execute(select(col, func.count()).where(public_filter(P)).group_by(col).order_by(col)) if k]
    retrieved = db.scalar(select(func.max(P.retrieved_at)))
    return {"count": len(rows), "total": total, "themes": count(P.theme), "evidence_classes": count(P.evidence_class), "years": count(P.year), "retrieved_at": retrieved.isoformat() if retrieved else None,
            "items": [{"id": p.openalex_id, "title": p.title, "year": p.year, "venue": p.venue, "authors": p.authors, "institutions": p.institutions, "cited_by_count": p.cited_by_count,
                       "topics": p.topics, "is_open_access": p.is_open_access, "url": p.url, "doi": p.doi, "theme": p.theme, "publication_type": p.publication_type, "evidence_class": p.evidence_class,
                       "openalex_url": f"https://openalex.org/{p.openalex_id}"} for p in rows],
            "sources": _sources(db, ["openalex"]),
            "note": "Records come from fixed searches of OpenAlex, one per DOI. Selection is automated. A preprint has not been peer reviewed, and OpenAlex does not confirm peer review for other records."}


@router.get("/changes", tags=["data"])
def changes(db: Db, limit: int = Query(100, ge=1, le=500)) -> dict:
    rows = db.scalars(select(m.PublicationRevision).order_by(m.PublicationRevision.id.desc()).limit(limit))
    return {"items": [{"id": r.id, "at": r.at.isoformat(), "record_type": r.record_type, "record": r.record_ref, "action": r.action, "from": r.from_status, "to": r.to_status, "reason": r.reason} for r in rows]}


@router.get("/resolve", tags=["search"])
def resolve(db: Db, paths: str = Query(..., max_length=4000)) -> dict:
    """Resolve application paths to public titles and summaries (used by collections and briefs)."""
    wanted = [p.strip() for p in paths.split(",") if p.strip()][:40]
    nodes = {n.route: n for n in db.scalars(select(m.KnowledgeGraphNode).where(m.KnowledgeGraphNode.route.in_(wanted), public_filter(m.KnowledgeGraphNode)))}
    out = []
    for p in wanted:
        n = nodes.get(p)
        item: dict[str, Any] = {"path": p, "found": n is not None}
        if n is not None:
            item.update(title=n.label, type=n.type, summary=n.summary)
            prefix, _, slug = n.key.partition(":")
            ct = PREFIX_TO_TYPE.get(prefix)
            if ct is not None:
                rec = db.scalar(select(ct.model).where(ct.model.slug == slug, public_filter(ct.model)))
                if rec is not None:
                    item["sources"] = _sources(db, rec.source_refs or [])
        out.append(item)
    return {"items": out}
