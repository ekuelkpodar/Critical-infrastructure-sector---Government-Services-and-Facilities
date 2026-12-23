"""Publication workflow and data classifications.

Draft -> Validated -> Reviewed -> Approved -> Published -> Archived
Nothing reaches a public query unless it is Published *and* carries a public classification.
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

STATUSES = ("draft", "validated", "reviewed", "approved", "published", "archived")

PUBLIC_EDUCATIONAL = "public_educational"
PUBLIC_STATISTICAL = "public_statistical"
SYNTHETIC = "synthetic"
PRIVATE_ORGANIZATIONAL = "private_organizational"
RESTRICTED = "restricted"
REJECTED = "rejected"
CLASSIFICATIONS = (PUBLIC_EDUCATIONAL, PUBLIC_STATISTICAL, SYNTHETIC, PRIVATE_ORGANIZATIONAL, RESTRICTED, REJECTED)
PUBLIC_CLASSIFICATIONS = (PUBLIC_EDUCATIONAL, PUBLIC_STATISTICAL, SYNTHETIC)

_ALLOWED: dict[str, tuple[str, ...]] = {
    "draft": ("validated", "archived"),
    "validated": ("reviewed", "draft", "archived"),
    "reviewed": ("approved", "draft", "archived"),
    "approved": ("published", "draft", "archived"),
    "published": ("archived",),
    "archived": ("draft",),
}

# Minimum role needed to move a record *into* a status.
_ROLE_FOR: dict[str, str] = {
    "draft": "research_contributor",
    "validated": "research_contributor",
    "reviewed": "reviewer",
    "approved": "reviewer",
    "published": "administrator",
    "archived": "reviewer",
}

ROLES = ("public", "registered_learner", "research_contributor", "organization_assessment_user", "reviewer", "administrator")
# Reviewer and administrator are strictly ordered; the middle roles are capability sets (see has_role).
_RANK = {"public": 0, "registered_learner": 1, "research_contributor": 2, "organization_assessment_user": 2, "reviewer": 3, "administrator": 4}


class WorkflowError(ValueError):
    pass


def has_role(user_role: str | None, required: str) -> bool:
    role = user_role or "public"
    if role not in _RANK or required not in _RANK:
        return False
    if _RANK[role] >= 3 or _RANK[required] <= 1:
        return _RANK[role] >= _RANK[required]
    # rank-2 roles are distinct capabilities: a contributor is not an assessment user and vice versa
    return role == required


def can_transition(current: str, target: str) -> bool:
    return target in _ALLOWED.get(current, ())


def required_role(target: str) -> str:
    return _ROLE_FOR[target]


def transition(record: Any, target: str, actor_role: str) -> None:
    """Move a record through the workflow, enforcing order, role and classification rules."""
    if target not in STATUSES:
        raise WorkflowError(f"unknown status {target!r}")
    if not can_transition(record.status, target):
        raise WorkflowError(f"cannot move from {record.status} to {target}; the workflow does not skip steps")
    if not has_role(actor_role, required_role(target)):
        raise WorkflowError(f"role {actor_role} may not move records to {target}")
    if target == "published" and getattr(record, "classification", None) not in PUBLIC_CLASSIFICATIONS:
        raise WorkflowError("only records with a public classification can be published")
    record.status = target


def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)
