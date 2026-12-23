"""Load reference content and committed data snapshots (idempotent).

YAML is the source of truth for encyclopedia records, so those tables are rebuilt on each run. Statistical
editions are append-only. User-owned tables are never touched. Everything loads as `validated`: a machine
checked it. A person's approval is remembered per record with a hash of the approved text, so a re-seed keeps
approvals and retractions, and an edited record goes back to `validated`.
"""
from __future__ import annotations

import hashlib
import json
from datetime import date
from pathlib import Path
from typing import Any

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from atlas_ingestion.core import Snapshot, load_snapshot
from atlas_ingestion.regions import CENSUS_REGIONS, STATE_FIPS, TERRITORY_FIPS
from atlas_kg.build import build_graph
from sector_core import models as m
from sector_core.registry import CONTENT_TYPES
from sector_core.sectors import SECTOR_ALIASES, SECTOR_CONFIGS, SECTORS
from sector_core.settings import get_settings

DATE_COLUMNS = ("publication_date", "revision_date", "effective_date", "date")


def _date(v: Any) -> date | None:
    if isinstance(v, date):
        return v
    try:
        return date.fromisoformat(str(v)[:10]) if v else None
    except ValueError:
        return None


def _s(v: Any) -> str | None:
    return None if v is None else str(v)


def content_hash(item: dict) -> str:
    return hashlib.sha256(json.dumps(item, sort_keys=True, default=str).encode()).hexdigest()


def _upsert(session: Session, model: type, slug: str, **values: Any):
    obj = session.scalar(select(model).where(model.slug == slug))
    if obj is None:
        obj = model(slug=slug, **values)
        session.add(obj)
    else:
        for k, v in values.items():
            setattr(obj, k, v)
    return obj


def seed_core(session: Session) -> None:
    cfg = SECTOR_CONFIGS[get_settings().sector]
    for i, (slug, name, srma) in enumerate(SECTORS, start=1):
        primary = slug == cfg.slug
        _upsert(session, m.Sector, slug, number=i, name=name, srma=srma, is_primary=primary, description=cfg.description if primary else None,
                source_refs=["cisa-gsf-sector", "nsm-22"] if primary else ["cisa-sectors"])
    session.flush()
    for alias, slug in SECTOR_ALIASES.items():
        session.merge(m.SectorAlias(alias=alias, sector_slug=slug, note="Earlier name; resolves to the canonical sector"))
    have = set(session.scalars(select(m.GeographicRegion.code)))

    def region(code: str, **v: Any) -> None:
        if code not in have:
            session.add(m.GeographicRegion(code=code, **v))
    region("US", abbrev="US", name="United States", level="nation")
    for r in CENSUS_REGIONS:
        region(f"R-{r}", name=f"{r} (Census region)", level="region", parent_code="US")
    for fips, (ab, name, reg) in STATE_FIPS.items():
        region(fips, abbrev=ab, name=name, level="state", parent_code="US", census_region=reg)
    for fips, (ab, name) in TERRITORY_FIPS.items():
        region(fips, abbrev=ab, name=name, level="territory", parent_code="US")
    session.flush()


def seed_registry(session: Session, extra_sources: list[dict]) -> None:
    data = yaml.safe_load((get_settings().content_dir / "sources.yaml").read_text())
    for s in data["sources"] + extra_sources:
        _upsert(session, m.Source, s["slug"], **{k: s.get(k) for k in ("name", "publisher", "url", "license", "access_method", "notes")})
    session.flush()
    src = {s.slug: s.id for s in session.scalars(select(m.Source))}
    for d in data["datasets"]:
        d = dict(d)
        _upsert(session, m.Dataset, d.pop("slug"), source_id=src[d.pop("source")], **d)
    for mt in data["metrics"]:
        mt = dict(mt)
        _upsert(session, m.Metric, mt.pop("slug"), **mt)
    session.flush()


def _load_content(session: Session, path: Path, doc: dict, sector_id: int, decisions: dict, report: dict) -> None:
    ct = CONTENT_TYPES[doc["table"]]
    for item in doc.get("items") or []:
        slug = item["slug"]
        decision, approved_hash = decisions.get((ct.table, slug), (None, None))
        status = "validated"
        if decision == "retracted":
            status = "archived"
        elif decision == "approved" and approved_hash == content_hash(item):
            status = "published"
        values: dict[str, Any] = dict(
            sector_id=sector_id, name=item["name"], category=item.get("category"), summary=item.get("summary"), details=item.get("details") or {},
            source_refs=item.get("sources") or [], related=item.get("related") or [], last_verified=_date(item.get("last_verified")), status=status,
            classification="synthetic" if ct.table == "simulation_models" else "public_educational",
            extra={k: item[k] for k in ct.extras if item.get(k) is not None} | {"content_hash": content_hash(item)})
        for col in ct.columns:
            v = item.get(col)
            if v is not None:
                values[col] = _s(v) if col in DATE_COLUMNS else v
        obj = ct.model(slug=slug, **values)
        if ct.table == "regulatory_documents":
            obj.versions = [m.RegulatoryVersion(position=i, label=str(v.get("label")), date=_s(v.get("date")), change_summary=v.get("change_summary"))
                            for i, v in enumerate(item.get("versions") or [])]
        elif ct.table == "incidents":
            obj.lessons = [m.IncidentLesson(position=i, lesson=x["lesson"], kind=x.get("kind", "lesson"), evidence_status=x.get("evidence_status", "preliminary"))
                           for i, x in enumerate(item.get("lessons") or [])]
        elif ct.table == "learning_courses":
            obj.modules = [m.LearningModule(position=i, slug=x["slug"], title=x["title"], body=x.get("body") or [], key_terms=x.get("key_terms") or [], see_also=x.get("see_also") or [])
                           for i, x in enumerate(item.get("modules") or [])]
            for i, q in enumerate(item.get("quiz") or []):
                if not 0 <= int(q["answer"]) < len(q["options"]):
                    raise ValueError(f"{path.name}: {slug} question {i + 1} has an answer out of range")
                obj.quizzes.append(m.Quiz(position=i, question=q["q"], options=q["options"], answer_index=int(q["answer"]), explanation=q.get("explain")))
        session.add(obj)
        report["content"][ct.table] = report["content"].get(ct.table, 0) + 1


def seed_content(session: Session, report: dict) -> None:
    root = get_settings().content_dir
    sector = session.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))
    docs = [(f, yaml.safe_load(f.read_text())) for f in sorted((root / "content").glob("*.yaml"))]
    seed_registry(session, [s for _, d in docs for s in d.get("sources") or []])
    decisions = {(r.record_type, r.record_ref): (r.action, r.content_hash) for r in session.scalars(
        select(m.PublicationRevision).where(m.PublicationRevision.action.in_(("approved", "retracted", "restored"))).order_by(m.PublicationRevision.id))}

    for model in (m.KnowledgeGraphEdge, m.KnowledgeGraphNode, m.RegulatoryVersion, m.IncidentLesson, m.LearningModule, m.Quiz, m.SectorRelationship):
        session.execute(delete(model))
    for ct in CONTENT_TYPES.values():
        session.execute(delete(ct.model))
    session.flush()
    session.expire_all()
    for f, d in docs:
        _load_content(session, f, d, sector.id, decisions, report)
    known_sectors = set(session.scalars(select(m.Sector.slug)))
    for r in yaml.safe_load((root / "relationships.yaml").read_text())["relationships"]:
        r = dict(r)
        other = r.pop("sector")
        if other not in known_sectors:
            raise ValueError(f"relationships.yaml: unknown sector {other}")
        session.add(m.SectorRelationship(other_sector=other, source_refs=r.pop("sources"), status="validated", classification="public_educational", **r))
    session.flush()

    known = set(session.scalars(select(m.Source.slug)))
    for ct in CONTENT_TYPES.values():
        for rec in session.scalars(select(ct.model)):
            bad = [s for s in rec.source_refs if s not in known]
            if bad:
                report["warnings"].append(f"{ct.table}/{rec.slug}: unknown sources {bad} removed")
                rec.source_refs = [s for s in rec.source_refs if s in known]
            if not rec.source_refs:
                report["warnings"].append(f"{ct.table}/{rec.slug}: no source")


def seed_statistics(session: Session, report: dict) -> None:
    for p in sorted((get_settings().content_dir / "snapshots").glob("*/*.json")):
        snap = Snapshot.read(p)
        v = load_snapshot(session, snap, status="validated", snapshot_path=p)
        report["statistics"][f"{snap.dataset}:{snap.version_label}"] = "already loaded" if v is None else v.row_count
        if v is not None:
            for w in snap.extra.get("works") or []:
                if session.scalar(select(m.ResearchPublication.id).where(m.ResearchPublication.openalex_id == w["openalex_id"])) is None:
                    session.add(m.ResearchPublication(**w, retrieved_at=snap.retrieved_at, status="validated", classification="public_educational"))
            if v.quality_report["rows_rejected"]:
                report["warnings"].append(f"{snap.dataset}: {v.quality_report['rows_rejected']} rows rejected {v.quality_report['rejections']}")


def run_seed(session: Session) -> dict:
    report: dict = {"content": {}, "statistics": {}, "warnings": []}
    seed_core(session)
    seed_content(session, report)
    seed_statistics(session, report)
    kg = build_graph(session)
    report["graph"] = {"nodes": kg["nodes"], "edges": kg["edges"], "dangling_references": len(kg["dangling"])}
    report["warnings"].extend(f"graph: dropped {d}" for d in kg["dangling"])
    session.add(m.AuditLog(action="seed.run", detail={k: report[k] for k in ("content", "graph")}))
    return report
