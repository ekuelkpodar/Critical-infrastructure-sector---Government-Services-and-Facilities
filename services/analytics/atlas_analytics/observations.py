"""Query helpers for statistical observations.

Rules enforced here for every public read:
- only published rows with a public classification (server-side disclosure filter);
- by default only the latest published version of each dataset, so a refresh never silently mixes
  vintages - earlier versions remain queryable by id;
- NULL values are returned as null with their suppression status; they are never coerced to zero.
"""
from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from sector_core import models as m
from sector_core.disclosure import ALLOWED_GEO_LEVELS, public_filter


def latest_version_ids(session: Session) -> list[int]:
    """Current edition of each dataset. An approved edition always wins over one awaiting review."""
    rows = session.execute(
        select(m.DatasetVersion.dataset_id, m.DatasetVersion.id, m.DatasetVersion.status, m.DatasetVersion.retrieved_at).where(public_filter(m.DatasetVersion))).all()
    best: dict[int, tuple] = {}
    for dataset_id, vid, status, retrieved in rows:
        rank = (status == "published", retrieved, vid)
        if dataset_id not in best or rank > best[dataset_id]:
            best[dataset_id] = rank
    return [r[2] for r in best.values()]


def current_version(session: Session, dataset_slug: str) -> m.DatasetVersion | None:
    return session.scalar(select(m.DatasetVersion).join(m.Dataset).where(m.Dataset.slug == dataset_slug, m.DatasetVersion.id.in_(latest_version_ids(session))))


def observation_query(session: Session, *, metric: str | None = None, entity_key: str | None = None, region: str | None = None,
                      region_level: str | None = None, period: str | None = None, dataset: str | None = None,
                      version_id: int | None = None, domain: str | None = None):
    q = (select(m.StatisticalObservation).join(m.Metric)
         .join(m.GeographicRegion, m.GeographicRegion.code == m.StatisticalObservation.region_code)
         .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id)
         .join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
         .where(public_filter(m.StatisticalObservation), public_filter(m.DatasetVersion), m.GeographicRegion.level.in_(ALLOWED_GEO_LEVELS)))
    if version_id is not None:
        q = q.where(m.StatisticalObservation.dataset_version_id == version_id)
    else:
        q = q.where(m.StatisticalObservation.dataset_version_id.in_(latest_version_ids(session)))
    if metric:
        q = q.where(m.Metric.slug == metric)
    if domain:
        q = q.where(m.Metric.domain == domain)
    if entity_key:
        q = q.where(m.StatisticalObservation.entity_key == entity_key)
    if region:
        q = q.where(m.StatisticalObservation.region_code == region)
    if region_level:
        q = q.where(m.GeographicRegion.level == region_level)
    if period:
        q = q.where(m.StatisticalObservation.period == period)
    if dataset:
        q = q.where(m.Dataset.slug == dataset)
    return q


_EAGER = (joinedload(m.StatisticalObservation.metric), joinedload(m.StatisticalObservation.source),
          joinedload(m.StatisticalObservation.dataset_version).joinedload(m.DatasetVersion.dataset))


def fetch(session: Session, limit: int | None = None, order: bool = True, **filters: Any) -> list[m.StatisticalObservation]:
    q = observation_query(session, **filters).options(*_EAGER)
    if order:
        q = q.order_by(m.StatisticalObservation.period, m.StatisticalObservation.region_code, m.StatisticalObservation.entity_key)
    if limit:
        q = q.limit(limit)
    return list(session.scalars(q).unique())


def latest(session: Session, metric: str, entity_key: str, region: str = "US", dataset: str | None = None, with_value: bool = True) -> m.StatisticalObservation | None:
    q = observation_query(session, metric=metric, entity_key=entity_key, region=region, dataset=dataset).options(*_EAGER)
    if with_value:
        q = q.where(m.StatisticalObservation.value.is_not(None))
    return session.scalars(q.order_by(m.StatisticalObservation.period.desc()).limit(1)).unique().first()


def region_names(session: Session) -> dict[str, m.GeographicRegion]:
    return {r.code: r for r in session.scalars(select(m.GeographicRegion))}


def provenance(o: m.StatisticalObservation) -> dict[str, Any]:
    v, ds, src, mt = o.dataset_version, o.dataset_version.dataset, o.source, o.metric
    return {
        "metric": {"slug": mt.slug, "name": mt.name, "definition": mt.definition, "unit": mt.unit, "domain": mt.domain,
                   "methodology": mt.methodology, "limitations": mt.limitations, "universe": mt.universe, "additive": mt.additive},
        "source": {"slug": src.slug, "name": src.name, "publisher": src.publisher, "url": src.url, "license": src.license},
        "dataset": {"slug": ds.slug, "name": ds.name, "methodology": ds.methodology, "limitations": ds.limitations, "coverage": ds.coverage,
                    "update_frequency": ds.update_frequency},
        "version": {"id": v.id, "label": v.version_label, "retrieved_at": v.retrieved_at.isoformat(),
                    "last_verified": v.verified_at.isoformat() if v.verified_at else None,
                    "status": v.status, "checksum": v.checksum, "transformation_version": (v.quality_report or {}).get("transformation_version")},
    }


def full(o: m.StatisticalObservation, regions: dict[str, m.GeographicRegion] | None = None) -> dict[str, Any]:
    """Observation with complete provenance (definition, value, unit, period, scope, source, verification, methodology, limitations)."""
    r = regions.get(o.region_code) if regions else None
    return {
        "id": o.id, "value": o.value, "unit": o.unit, "period": o.period, "period_type": o.period_type,
        "entity": {"type": o.entity_type, "key": o.entity_key, "label": o.entity_label},
        "region": {"code": o.region_code, "name": r.name if r else o.region_code, "level": r.level if r else None},
        "suppression_status": o.suppression_status, "quality_flag": o.quality_flag, "coverage": o.coverage, "note": o.note,
        "estimate_status": o.estimate_status, "numerator": o.numerator, "denominator": o.denominator, "transformation": o.transformation,
        "verification_status": o.verification_status, **provenance(o),
    }


def compact(o: m.StatisticalObservation) -> dict[str, Any]:
    return {"metric": o.metric.slug, "entity_key": o.entity_key, "entity_label": o.entity_label, "region": o.region_code, "period": o.period,
            "value": o.value, "unit": o.unit, "suppression_status": o.suppression_status, "quality_flag": o.quality_flag, "period_type": o.period_type, "estimate_status": o.estimate_status,
            "dataset": o.dataset_version.dataset.slug, "version": o.dataset_version.version_label}


def distinct_dimensions(session: Session) -> list[dict[str, Any]]:
    """Which metric x entity x region-level x period combinations exist (drives filters and the atlas)."""
    q = (select(m.Metric.slug, m.StatisticalObservation.entity_key, func.max(m.StatisticalObservation.entity_label), m.GeographicRegion.level,
                m.StatisticalObservation.period, m.StatisticalObservation.period_type, func.count())
         .join(m.Metric, m.Metric.id == m.StatisticalObservation.metric_id)
         .join(m.GeographicRegion, m.GeographicRegion.code == m.StatisticalObservation.region_code)
         .where(public_filter(m.StatisticalObservation), m.StatisticalObservation.dataset_version_id.in_(latest_version_ids(session)))
         .group_by(m.Metric.slug, m.StatisticalObservation.entity_key, m.GeographicRegion.level, m.StatisticalObservation.period, m.StatisticalObservation.period_type))
    return [dict(metric=a, entity_key=b, entity_label=c, level=d, period=e, period_type=f, n=g) for a, b, c, d, e, f, g in session.execute(q)]


def pct_change(new: float | None, old: float | None) -> float | None:
    if new is None or old is None or old == 0:
        return None
    return (new - old) / old * 100
