"""Human publication decisions: approve, reject, retract, restore and roll back."""
from __future__ import annotations

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from atlas_kg.build import build_graph
from sector_core import models as m
from sector_core.publication import has_role, transition, utcnow
from sector_core.registry import CONTENT_TYPES


def _obs(s: Session, version_id: int, **values) -> None:
    s.execute(update(m.StatisticalObservation).where(m.StatisticalObservation.dataset_version_id == version_id).values(**values))


def _log(s: Session, kind: str, ref: str, action: str, before: str | None, after: str, reason: str | None, actor_id: int | None, role: str, content_hash: str | None = None) -> None:
    s.add(m.PublicationRevision(record_type=kind, record_ref=ref, action=action, from_status=before, to_status=after, reason=reason, content_hash=content_hash))
    s.add(m.AuditLog(actor_id=actor_id, actor_role=role, action=f"publication.{action}", target=f"{kind}:{ref}", detail={"reason": reason}))


def _version_ref(v: m.DatasetVersion) -> str:
    return f"{v.dataset.slug}@{v.version_label}"


def _publish(record, role: str) -> None:
    for step in ("validated", "reviewed", "approved", "published"):
        if record.status != step and not (step == "validated" and record.status != "draft"):
            transition(record, step, role)


def decide_review(s: Session, item_id: int, approve: bool, actor_id: int | None, role: str, notes: str | None) -> m.ReviewItem:
    item = s.get(m.ReviewItem, item_id)
    if item is None or item.state != "pending":
        raise ValueError("no pending review item with that id")
    v = s.get(m.DatasetVersion, int(item.item_ref))
    before = v.status
    if approve:
        _publish(v, role)
        v.verified_at = utcnow().date()
        _obs(s, v.id, status="published", verification_status="reviewed")
    else:
        v.status, v.classification = "archived", "rejected"
        _obs(s, v.id, status="archived", classification="rejected")
    item.state, item.decided_at, item.decided_by, item.notes = ("approved" if approve else "rejected"), utcnow(), actor_id, notes
    _log(s, "dataset_version", _version_ref(v), "approved" if approve else "rejected", before, v.status, notes, actor_id, role)
    return item


def rollback(s: Session, dataset_slug: str, reason: str, actor_id: int | None, role: str) -> str:
    """Withdraw the edition now shown; the previous approved edition becomes current again."""
    from atlas_analytics.observations import current_version

    if not has_role(role, "administrator"):
        raise PermissionError("rollback requires an administrator")
    v = current_version(s, dataset_slug)
    if v is None:
        raise ValueError("no current edition")
    before = v.status
    v.status = "archived"
    _obs(s, v.id, status="archived")
    _log(s, "dataset_version", _version_ref(v), "rolled_back", before, "archived", reason, actor_id, role)
    s.flush()
    now = current_version(s, dataset_slug)
    return _version_ref(now) if now else "no edition is shown"


def decide_content(s: Session, table: str, slug: str, action: str, reason: str | None, actor_id: int | None, role: str) -> str:
    """action: approve, retract or restore. The graph is rebuilt so no copy of a retracted record remains."""
    ct = CONTENT_TYPES.get(table)
    rec = s.scalar(select(ct.model).where(ct.model.slug == slug)) if ct else None
    if rec is None:
        raise ValueError("no such record")
    before = rec.status
    if action == "approve":
        if not has_role(role, "administrator"):
            raise PermissionError("publishing requires an administrator")
        _publish(rec, role)
        done = "approved"
    elif action == "retract":
        transition(rec, "archived", role)
        done = "retracted"
    elif action == "restore":
        transition(rec, "draft", role)
        transition(rec, "validated", role)
        done = "restored"
    else:
        raise ValueError("unknown action")
    _log(s, table, slug, done, before, rec.status, reason, actor_id, role, (rec.extra or {}).get("content_hash"))
    s.flush()
    build_graph(s)
    return rec.status
