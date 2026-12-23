"""Authenticated endpoints: accounts, private assessments, shareable collections, bookmarks and administration.

Private assessment data is read and written only here, always filtered by the owner's user id on the server.
It is never added to the search index, the knowledge graph, exports, share links or the assistant's retrieval.
"""
from __future__ import annotations

import re
import secrets
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field, model_validator
from sqlalchemy import delete, func, select

from atlas_analytics.assessment import score
from sector_core import models as m
from sector_core.disclosure import public_filter
from sector_core.publication import ROLES, WorkflowError, has_role, utcnow
from sector_core.registry import CONTENT_TYPES
from sector_core.settings import get_settings

from ..deps import (
    COOKIE,
    Db,
    Principal,
    User,
    Who,
    audit,
    create_session,
    hash_password,
    require_role,
    strict_limit,
    verify_password,
)
from ..publishing import decide_content, decide_review, rollback

router = APIRouter()
SELF_SERVICE_ROLES = ("registered_learner", "organization_assessment_user")


# ----------------------------------------------------------------------------- accounts
class Register(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=10, max_length=200)
    display_name: str | None = Field(None, max_length=80)
    purpose: str = Field("registered_learner", pattern="^(registered_learner|organization_assessment_user)$")


class Login(BaseModel):
    email: EmailStr
    password: str = Field(..., max_length=200)


def _me(who) -> dict:
    if who.user is None:
        return {"authenticated": False, "role": "public"}
    u = who.user
    return {"authenticated": True, "id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role, "csrf_token": who.session.csrf_token if who.session else None}


def _set_cookie(response: Response, token: str) -> None:
    s = get_settings()
    response.set_cookie(COOKIE, token, max_age=s.session_ttl_hours * 3600, httponly=True, samesite="lax", secure=s.cookie_secure, path="/")


@router.post("/auth/register", tags=["account"], dependencies=[Depends(strict_limit("auth"))])
def register(req: Register, db: Db, response: Response) -> dict:
    email = req.email.lower()
    if db.scalar(select(m.UserProfile).where(m.UserProfile.email == email)) is not None:
        raise HTTPException(409, "An account with this e-mail already exists")
    s = get_settings()
    role = req.purpose
    if s.bootstrap_admin_email and email == s.bootstrap_admin_email.lower() and not db.scalar(select(func.count()).select_from(m.UserProfile).where(m.UserProfile.role == "administrator")):
        role = "administrator"
    user = m.UserProfile(email=email, display_name=(req.display_name or "").strip() or None, password_hash=hash_password(req.password), role=role)
    db.add(user)
    db.flush()
    token, csrf = create_session(db, user)
    audit(db, None, "user.register", f"user:{user.id}", role=role)
    db.commit()
    _set_cookie(response, token)
    return {"authenticated": True, "id": user.id, "email": user.email, "display_name": user.display_name, "role": user.role, "csrf_token": csrf}


@router.post("/auth/login", tags=["account"], dependencies=[Depends(strict_limit("auth"))])
def login(req: Login, db: Db, response: Response) -> dict:
    user = db.scalar(select(m.UserProfile).where(m.UserProfile.email == req.email.lower()))
    # Verify against a dummy hash when the account is unknown so timing does not reveal which e-mails exist.
    ok = verify_password(req.password, user.password_hash if user else "scrypt$14$8$1$00$00")
    if user is None or not ok or not user.is_active:
        audit(db, None, "user.login_failed")
        db.commit()
        raise HTTPException(401, "Incorrect e-mail or password")
    token, csrf = create_session(db, user)
    audit(db, None, "user.login", f"user:{user.id}")
    db.commit()
    _set_cookie(response, token)
    return {"authenticated": True, "id": user.id, "email": user.email, "display_name": user.display_name, "role": user.role, "csrf_token": csrf}


@router.post("/auth/logout", tags=["account"])
def logout(who: Who, db: Db, response: Response) -> dict:
    if who.session is not None:
        db.delete(who.session)
        db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"authenticated": False}


@router.get("/auth/me", tags=["account"])
def me(who: Who) -> dict:
    return _me(who)


@router.delete("/me", tags=["account"])
def delete_account(who: User, db: Db, response: Response) -> dict:
    """Delete the account and everything owned by it (assessments, collections, bookmarks, sessions)."""
    uid = who.id
    db.execute(delete(m.SavedView).where(m.SavedView.user_id == uid))   # published collections carry the user's own notes
    db.delete(who.user)
    audit(db, None, "user.delete", f"user:{uid}")
    db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"deleted": True}


# ----------------------------------------------------------------------------- assessment
def _template(db) -> m.AssessmentTemplate:
    t = db.scalar(select(m.AssessmentTemplate).where(public_filter(m.AssessmentTemplate)).order_by(m.AssessmentTemplate.id.desc()))
    if t is None:
        raise HTTPException(503, "No assessment template is loaded")
    return t


def demo_profiles(details: dict) -> list[dict]:
    """Three fictional completed examples, built by rule so they never resemble a real submission."""
    demos = [("local-office", "Cedar County clerk's office (fictional)", (3, 2, 4, 1)), ("education-provider", "Maple Valley school district (fictional)", (2, 3, 1, 3)),
             ("cultural-institution", "Riverbend museum and archive (fictional)", (4, 1, 2, 0))]
    out = []
    for n, (slug, title, pattern) in enumerate(demos):
        responses = []
        for i, d in enumerate(details.get("domains") or []):
            for k, p in enumerate(d["practices"]):
                if (i + n) % 7 == 5 and k == 3:
                    responses.append({"question_key": p["key"], "state": "not_applicable", "level": None, "evidence_checked": False})
                elif (i + 2 * k + n) % 6 == 4:
                    responses.append({"question_key": p["key"], "state": "unknown", "level": None, "evidence_checked": False})
                else:
                    lvl = max(0, min(5, pattern[(i + k) % 4] + (1 if (i * 3 + k) % 5 == 0 else 0)))
                    responses.append({"question_key": p["key"], "state": "scored", "level": lvl, "evidence_checked": k % 2 == 0})
        out.append({"slug": slug, "title": title, "responses": responses})
    return out


def _scale(details: dict) -> list[dict]:
    out = []
    for row in details.get("scale") or []:
        lvl, name, desc = [x.strip() for x in row.split("::")]
        out.append({"level": int(lvl), "name": name, "description": desc})
    return out


@router.get("/assessment/template", tags=["assessment"])
def assessment_template(db: Db) -> dict:
    t = _template(db)
    return {"slug": t.slug, "name": t.name, "summary": t.summary, "disclaimer": t.details.get("disclaimer"), "scale": _scale(t.details),
            "states": t.details.get("states") or [], "domains": t.details.get("domains") or [], "demos": demo_profiles(t.details)}


class ResponseIn(BaseModel):
    question_key: str = Field(..., max_length=120)
    state: Literal["scored", "unknown", "not_applicable"] = "scored"
    level: int | None = Field(None, ge=0, le=5)
    evidence_checked: bool = False

    @model_validator(mode="after")
    def _state(self) -> ResponseIn:
        if (self.state == "scored") != (self.level is not None):
            raise ValueError("a scored answer needs a level from 0 to 5; other answers must not have one")
        return self


class ScoreRequest(BaseModel):
    responses: list[ResponseIn] = Field(default_factory=list, max_length=200)


@router.post("/assessment/score", tags=["assessment"], dependencies=[Depends(strict_limit("score", 60))])
def assessment_score(req: ScoreRequest, db: Db) -> dict:
    """Stateless scoring for guest mode. The request body is not stored and not logged."""
    t = _template(db)
    return score(t.details, {r.question_key: r.model_dump() for r in req.responses})


def _require_assessor(who: User) -> User:
    if not (who.role == "organization_assessment_user" or has_role(who.role, "reviewer")):
        raise HTTPException(403, "Saving assessments requires an organization assessment account")
    return who


def _owned(db, who, assessment_id: int) -> m.PrivateAssessment:
    # Ownership is enforced in the query itself: another user's id simply does not exist for this caller.
    a = db.scalar(select(m.PrivateAssessment).where(m.PrivateAssessment.id == assessment_id, m.PrivateAssessment.user_id == who.id))
    if a is None:
        raise HTTPException(404, "Not found")
    return a


def _assessment_out(db, a: m.PrivateAssessment, with_report: bool = True) -> dict:
    responses = {r.question_key: {"question_key": r.question_key, "state": r.state, "level": r.level, "evidence_checked": r.evidence_checked} for r in a.responses}
    out: dict[str, Any] = {"id": a.id, "title": a.title, "template": a.template_slug, "classification": a.classification,
                           "created_at": a.created_at.isoformat(), "updated_at": a.updated_at.isoformat(), "responses": list(responses.values())}
    if with_report:
        out["report"] = score(_template(db).details, responses)
        out["history"] = [{"saved_at": h.saved_at.isoformat(), "overall": h.overall, "scored": h.scored, "applicable": h.applicable} for h in a.history]
    return out


class AssessmentIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    responses: list[ResponseIn] = Field(default_factory=list, max_length=200)


@router.get("/assessments", tags=["assessment"])
def my_assessments(who: User, db: Db) -> dict:
    _require_assessor(who)
    rows = db.scalars(select(m.PrivateAssessment).where(m.PrivateAssessment.user_id == who.id).order_by(m.PrivateAssessment.updated_at.desc()))
    return {"items": [{"id": a.id, "title": a.title, "updated_at": a.updated_at.isoformat(),
                       "overall": _assessment_out(db, a)["report"]["overall"], "coverage_percent": _assessment_out(db, a)["report"]["coverage"]["percent"]} for a in rows]}


def _apply(db, a: m.PrivateAssessment, req: AssessmentIn) -> None:
    valid = {p["key"]: d["key"] for d in _template(db).details["domains"] for p in d["practices"]}
    a.title = req.title.strip()
    a.updated_at = utcnow()
    a.responses.clear()
    db.flush()
    for r in req.responses:
        if r.question_key in valid:
            a.responses.append(m.AssessmentResponse(domain=valid[r.question_key], question_key=r.question_key, state=r.state, level=r.level, evidence_checked=r.evidence_checked))
    rep = score(_template(db).details, {r.question_key: r.model_dump() for r in req.responses})
    a.history.append(m.AssessmentRevision(overall=rep["overall"], scored=rep["coverage"]["scored"], applicable=rep["coverage"]["applicable"],
                                          responses={r.question_key: {"state": r.state, "level": r.level} for r in req.responses if r.question_key in valid}))


@router.post("/assessments", tags=["assessment"])
def create_assessment(req: AssessmentIn, who: User, db: Db) -> dict:
    _require_assessor(who)
    if (db.scalar(select(func.count()).select_from(m.PrivateAssessment).where(m.PrivateAssessment.user_id == who.id)) or 0) >= 50:
        raise HTTPException(409, "Assessment limit reached; delete one first")
    a = m.PrivateAssessment(user_id=who.id, template_slug=_template(db).slug, title=req.title.strip())
    db.add(a)
    db.flush()
    _apply(db, a, req)
    audit(db, who, "assessment.create", f"assessment:{a.id}")  # the audit record never contains responses
    db.commit()
    return _assessment_out(db, a)


@router.get("/assessments/{assessment_id}", tags=["assessment"])
def get_assessment(assessment_id: int, who: User, db: Db) -> dict:
    return _assessment_out(db, _owned(db, who, assessment_id))


@router.put("/assessments/{assessment_id}", tags=["assessment"])
def update_assessment(assessment_id: int, req: AssessmentIn, who: User, db: Db) -> dict:
    a = _owned(db, who, assessment_id)
    _apply(db, a, req)
    audit(db, who, "assessment.update", f"assessment:{a.id}")
    db.commit()
    return _assessment_out(db, a)


@router.delete("/assessments/{assessment_id}", tags=["assessment"])
def delete_assessment(assessment_id: int, who: User, db: Db) -> dict:
    a = _owned(db, who, assessment_id)
    db.delete(a)
    audit(db, who, "assessment.delete", f"assessment:{assessment_id}")
    db.commit()
    return {"deleted": True}


# ----------------------------------------------------------------------------- shareable public collections
# Only public application routes can be placed in a collection. Private areas are excluded by construction.
_TOPICS = "jurisdictions|institutions|roles|service-catalog|education|elections|heritage|archetypes|ownership|operations|accessibility|maintenance|energy|workforce|finance|spending|procurement|grants|service-performance|digital-services|data-governance|records|identity|cloud|building-technology|responsible-ai|privacy|physical-safety|continuity"
_PUBLIC_PATH = re.compile(
    rf"^(/sectors/government-services-and-facilities)?/(overview|ecosystem|atlas|comparison|knowledge-graph|dependencies|{_TOPICS}|controls|cases|regulations|follow-a-request|follow-a-dollar|"
    r"simulation-lab|scenario-comparison|calculators|academy|glossary|research|reports|sources|datasets|methodology|change-log|coverage)(/[a-z0-9\-]+)*(\?[A-Za-z0-9\-_=&%:.,+]*)?(#[a-z0-9\-]+)?$")


def is_public_path(path: str) -> bool:
    return bool(_PUBLIC_PATH.match(path)) and len(path) <= 400


class CollectionItem(BaseModel):
    path: str = Field(..., max_length=400)
    title: str = Field(..., min_length=1, max_length=200)
    note: str | None = Field(None, max_length=300)


class CollectionIn(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: str | None = Field(None, max_length=500)
    items: list[CollectionItem] = Field(..., min_length=1, max_length=40)


@router.post("/collections", tags=["sharing"], dependencies=[Depends(strict_limit("share", 20))])
def create_collection(req: CollectionIn, who: User, db: Db) -> dict:
    bad = [i.path for i in req.items if not is_public_path(i.path)]
    if bad:
        raise HTTPException(422, f"These paths cannot be shared publicly: {', '.join(bad[:5])}")
    token = secrets.token_urlsafe(12)
    db.add(m.SavedView(token=token, user_id=who.id, title=req.title.strip(), description=(req.description or "").strip() or None,
                       items=[i.model_dump() for i in req.items]))
    audit(db, who, "collection.create", f"collection:{token}", items=len(req.items))
    db.commit()
    return {"token": token, "path": f"/collections/{token}"}


@router.get("/collections/mine", tags=["sharing"])
def my_collections(who: User, db: Db) -> dict:
    rows = db.scalars(select(m.SavedView).where(m.SavedView.user_id == who.id).order_by(m.SavedView.id.desc()))
    return {"items": [{"token": v.token, "title": v.title, "items": len(v.items), "created_at": v.created_at.isoformat()} for v in rows]}


@router.get("/collections/{token}", tags=["sharing"])
def get_collection(token: str, db: Db) -> dict:
    v = db.scalar(select(m.SavedView).where(m.SavedView.token == token))
    if v is None:
        raise HTTPException(404, "Not found")
    return {"token": v.token, "title": v.title, "description": v.description, "created_at": v.created_at.isoformat(),
            "items": [i for i in v.items if is_public_path(i.get("path", ""))]}


@router.delete("/collections/{token}", tags=["sharing"])
def delete_collection(token: str, who: User, db: Db) -> dict:
    n = db.execute(delete(m.SavedView).where(m.SavedView.token == token, m.SavedView.user_id == who.id)).rowcount
    if n:
        audit(db, who, "collection.delete", f"collection:{token}")
    db.commit()
    if not n:
        raise HTTPException(404, "Not found")
    return {"deleted": True}


# ----------------------------------------------------------------------------- learning progress (optional, owner only)
class ProgressIn(BaseModel):
    lessons: list[str] = Field(default_factory=list, max_length=40)
    correct: int | None = Field(None, ge=0, le=100)
    total: int | None = Field(None, ge=1, le=100)


@router.get("/me/progress", tags=["account"])
def my_progress(who: User, db: Db) -> dict:
    return {"items": [{"course": p.course_slug, "lessons": p.lessons, "best_correct": p.best_correct, "total": p.total}
                      for p in db.scalars(select(m.LearningProgress).where(m.LearningProgress.user_id == who.id))]}


@router.put("/me/progress/{course}", tags=["account"])
def save_progress(course: str, req: ProgressIn, who: User, db: Db) -> dict:
    if db.scalar(select(m.LearningCourse.id).where(m.LearningCourse.slug == course, public_filter(m.LearningCourse))) is None:
        raise HTTPException(404, "Not found")
    p = db.scalar(select(m.LearningProgress).where(m.LearningProgress.user_id == who.id, m.LearningProgress.course_slug == course))
    if p is None:
        p = m.LearningProgress(user_id=who.id, course_slug=course, lessons=[])
        db.add(p)
    p.lessons = sorted(set(p.lessons or []) | {x[:120] for x in req.lessons})
    if req.correct is not None and req.correct >= (p.best_correct or 0):
        p.best_correct, p.total = req.correct, req.total
    db.commit()
    return {"course": course, "lessons": p.lessons, "best_correct": p.best_correct, "total": p.total}


# ----------------------------------------------------------------------------- administration
@router.get("/admin/review", tags=["administration"])
def review_queue(db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    items = []
    for it in db.scalars(select(m.ReviewItem).order_by(m.ReviewItem.state.desc(), m.ReviewItem.id.desc()).limit(100)):
        quality = None
        if it.item_type == "dataset_version":
            v = db.get(m.DatasetVersion, int(it.item_ref))
            quality = v.quality_report if v else None
        items.append({"id": it.id, "type": it.item_type, "ref": it.item_ref, "title": it.title, "state": it.state,
                      "submitted_at": it.submitted_at.isoformat(), "decided_at": it.decided_at.isoformat() if it.decided_at else None,
                      "notes": it.notes, "quality": quality})
    return {"items": items, "can_publish": has_role(who.role, "administrator")}


class Decision(BaseModel):
    approve: bool
    notes: str | None = Field(None, max_length=1000)


@router.post("/admin/review/{item_id}", tags=["administration"])
def decide(item_id: int, req: Decision, db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    # Publication is an administrator action; reviewers may reject but not publish.
    if req.approve and not has_role(who.role, "administrator"):
        raise HTTPException(403, "Only an administrator can approve for publication")
    try:
        item = decide_review(db, item_id, req.approve, who.id, who.role, req.notes)
    except ValueError as exc:
        raise HTTPException(404, str(exc))
    db.commit()
    return {"id": item.id, "state": item.state}


class ContentDecision(BaseModel):
    action: Literal["approve", "retract", "restore"]
    reason: str = Field(..., min_length=3, max_length=1000)


@router.get("/admin/content/{table}", tags=["administration"])
def admin_content(table: str, db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    ct = CONTENT_TYPES.get(table)
    if ct is None:
        raise HTTPException(404, "Unknown content type")
    return {"items": [{"slug": r.slug, "name": r.name, "status": r.status, "last_verified": r.last_verified.isoformat() if r.last_verified else None, "sources": r.source_refs} for r in db.scalars(select(ct.model).order_by(ct.model.id))],
            "tables": {k: v.label for k, v in CONTENT_TYPES.items()}, "can_publish": has_role(who.role, "administrator")}


@router.post("/admin/content/{table}/{slug}", tags=["administration"])
def admin_decide_content(table: str, slug: str, req: ContentDecision, db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    try:
        status = decide_content(db, table, slug, req.action, req.reason, who.id, who.role)
    except PermissionError as exc:
        raise HTTPException(403, str(exc))
    except WorkflowError as exc:
        raise HTTPException(409, str(exc))
    except ValueError as exc:
        raise HTTPException(404, str(exc))
    db.commit()
    return {"slug": slug, "status": status}


class RollbackIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=1000)


@router.get("/admin/ingestion", tags=["administration"])
def admin_ingestion(db: Db, who: Principal = Depends(require_role("reviewer"))) -> dict:
    jobs = db.scalars(select(m.IngestionJob).order_by(m.IngestionJob.id.desc()).limit(100))
    versions = db.scalars(select(m.DatasetVersion).order_by(m.DatasetVersion.id.desc()).limit(100))
    return {"jobs": [{"id": j.id, "adapter": j.adapter, "dataset": j.dataset_slug, "status": j.status, "started_at": j.started_at.isoformat(), "rows_read": j.rows_read, "rows_loaded": j.rows_loaded,
                      "rows_rejected": j.rows_rejected, "message": j.message} for j in jobs],
            "versions": [{"id": v.id, "dataset": v.dataset.slug, "label": v.version_label, "status": v.status, "rows": v.row_count, "retrieved_at": v.retrieved_at.isoformat()} for v in versions],
            "how_to_refresh": "Run `atlas ingest <adapter>` on the server. Refreshes are not started from the browser."}


@router.post("/admin/datasets/{slug}/rollback", tags=["administration"])
def admin_rollback(slug: str, req: RollbackIn, db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    try:
        now = rollback(db, slug, req.reason, who.id, who.role)
    except ValueError as exc:
        raise HTTPException(404, str(exc))
    db.commit()
    return {"now_showing": now}


@router.get("/admin/audit", tags=["administration"])
def audit_log(db: Db, who: Principal = Depends(require_role("administrator")), limit: int = 100) -> dict:
    rows = db.scalars(select(m.AuditLog).order_by(m.AuditLog.id.desc()).limit(min(limit, 500)))
    return {"items": [{"id": a.id, "at": a.at.isoformat(), "actor_id": a.actor_id, "actor_role": a.actor_role, "action": a.action, "target": a.target, "detail": a.detail} for a in rows]}


@router.get("/admin/users", tags=["administration"])
def users(db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    return {"roles": [r for r in ROLES if r != "public"],
            "items": [{"id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role, "created_at": u.created_at.isoformat()}
                      for u in db.scalars(select(m.UserProfile).order_by(m.UserProfile.id))]}


class RoleChange(BaseModel):
    role: str


@router.put("/admin/users/{user_id}/role", tags=["administration"])
def change_role(user_id: int, req: RoleChange, db: Db, who: Principal = Depends(require_role("administrator"))) -> dict:
    if req.role not in ROLES or req.role == "public":
        raise HTTPException(422, "Unknown role")
    u = db.get(m.UserProfile, user_id)
    if u is None:
        raise HTTPException(404, "Not found")
    if u.id == who.id and req.role != "administrator":
        raise HTTPException(409, "Administrators cannot demote themselves")
    u.role = req.role
    audit(db, who, "user.set_role", f"user:{u.id}", role=req.role)
    db.commit()
    return {"id": u.id, "role": u.role}
