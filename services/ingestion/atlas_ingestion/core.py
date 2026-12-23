"""Ingestion pipeline core.

download (conditional) -> parse -> validate -> normalize -> disclosure rules -> stage -> review -> publish.

Every load creates a new immutable dataset version. A refresh is staged as `draft`: it is never shown, and the
last visible edition stays in place, until an administrator approves it. Editions committed under data/seeds
are machine-validated only; they load as `validated`, visible only while the marked editorial preview is on.
A payload whose layout changed raises SchemaDrift and is quarantined with nothing loaded.
"""
from __future__ import annotations

import hashlib
import json
import math
import time
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any

import httpx
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from sector_core import models as m
from sector_core.disclosure import ALLOWED_OBSERVATION_ENTITIES, MISSING_STATUSES
from sector_core.publication import utcnow
from sector_core.settings import REPO_ROOT, get_settings

SUPPRESSION = ("none", *MISSING_STATUSES)
WITHHELD = ("suppressed_by_source", "suppressed_by_platform")
TRANSFORMATION_VERSION = "1"


class SchemaDrift(ValueError):
    """The source layout differs from what the parser was written for."""


def expect(actual: Any, wanted: Any, where: str) -> None:
    if actual != wanted:
        raise SchemaDrift(f"{where}: expected {wanted!r}, found {str(actual)[:200]!r}")


class ObservationRecord(BaseModel):
    metric: str
    entity_type: str
    entity_key: str
    entity_label: str | None = None
    region_code: str = "US"
    period: str
    period_type: str = "calendar_year"
    value: float | None = None
    unit: str
    suppression_status: str = "none"
    quality_flag: str | None = None
    coverage: str | None = None
    note: str | None = None
    estimate_status: str = "reported"
    numerator: float | None = None
    denominator: float | None = None
    transformation: str | None = None
    verification_status: str = "machine_validated"

    @field_validator("value")
    @classmethod
    def _finite(cls, v: float | None) -> float | None:
        if v is not None and not math.isfinite(v):
            raise ValueError("value must be finite")
        return v

    def key(self) -> tuple[str, str, str, str]:
        return (self.metric, self.entity_key, self.region_code, self.period)


class Snapshot(BaseModel):
    dataset: str
    adapter: str
    version_label: str
    retrieved_at: date
    source_urls: list[str] = Field(default_factory=list)
    publisher: str | None = None
    license: str | None = None
    coverage: str | None = None
    locators: list[str] = Field(default_factory=list)  # table, sheet or column names used
    transformation_version: str = TRANSFORMATION_VERSION
    raw_checksums: dict[str, str] = Field(default_factory=dict)
    notes: list[str] = Field(default_factory=list)
    records: list[ObservationRecord] = Field(default_factory=list)
    extra: dict[str, Any] = Field(default_factory=dict)  # adapter-specific non-observation payload

    def path(self) -> Path:
        return get_settings().content_dir / "snapshots" / self.dataset / f"{self.version_label}.json"

    def write(self, *, staging: bool = True) -> Path:
        p = REPO_ROOT / "data" / "staging" / self.dataset / f"{self.version_label}.json" if staging else self.path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(self.model_dump(mode="json", exclude_none=True), indent=None, separators=(",", ":")) + "\n")
        return p

    @classmethod
    def read(cls, path: Path) -> Snapshot:
        return cls.model_validate_json(path.read_text())


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class RateLimiter:
    """Minimum interval between requests to one host (polite client)."""

    def __init__(self, per_second: float) -> None:
        self.interval = 1.0 / per_second
        self._last = 0.0

    def wait(self) -> None:
        delta = time.monotonic() - self._last
        if delta < self.interval:
            time.sleep(self.interval - delta)
        self._last = time.monotonic()


def http_client(timeout: float = 120.0) -> httpx.Client:
    return httpx.Client(timeout=timeout, follow_redirects=True, headers={"User-Agent": get_settings().http_user_agent})


def request_with_retry(client: httpx.Client, method: str, url: str, *, retries: int = 3, backoff: float = 2.0, **kw) -> httpx.Response:
    last: Exception | None = None
    for attempt in range(retries):
        try:
            r = client.request(method, url, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                raise httpx.HTTPStatusError(f"retryable status {r.status_code}", request=r.request, response=r)
            r.raise_for_status()
            return r
        except (httpx.TransportError, httpx.HTTPStatusError) as exc:
            last = exc
            if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(backoff * (attempt + 1))
    assert last is not None
    raise last


def download(client: httpx.Client, url: str, name: str, *, method: str = "GET", json_body: Any = None) -> Path:
    """Cache-aware download to data/raw (git-ignored). Sends validators, so an unchanged file is not transferred again."""
    dest = REPO_ROOT / "data" / "raw" / name
    meta = dest.with_name(dest.name + ".meta.json")
    dest.parent.mkdir(parents=True, exist_ok=True)
    headers = {}
    if dest.exists() and meta.exists() and method == "GET":
        old = json.loads(meta.read_text())
        if old.get("url") == url:
            headers = {k: v for k, v in (("If-None-Match", old.get("etag")), ("If-Modified-Since", old.get("last_modified"))) if v}
    if method == "GET":
        r = client.get(url, headers=headers)
        if r.status_code == 304:
            return dest
        if r.status_code != 200:
            r = request_with_retry(client, "GET", url)
    else:
        r = request_with_retry(client, method, url, json=json_body)
    tmp = dest.with_name(dest.name + ".part")
    tmp.write_bytes(r.content)
    tmp.replace(dest)
    meta.write_text(json.dumps({"url": url, "etag": r.headers.get("etag"), "last_modified": r.headers.get("last-modified"), "sha256": sha256_file(dest)}))
    return dest


# --------------------------------------------------------------------------- validation
SIGNED_METRICS = ("federal-outlays",)  # offsetting collections make some functions legitimately negative


def validate_records(session: Session, records: list[ObservationRecord]) -> tuple[list[ObservationRecord], dict]:
    """Schema/domain validation, duplicate detection and a data-quality report."""
    metrics = {x.slug: x for x in session.scalars(select(m.Metric))}
    regions = {x.code for x in session.scalars(select(m.GeographicRegion))}
    seen: set[tuple] = set()
    good: list[ObservationRecord] = []
    rejected: Counter[str] = Counter()
    examples: dict[str, str] = {}

    def reject(reason: str, rec: ObservationRecord) -> None:
        rejected[reason] += 1
        examples.setdefault(reason, "/".join(rec.key()))

    for rec in records:
        if rec.metric not in metrics:
            reject("unknown_metric", rec)
        elif rec.region_code not in regions:
            reject("region_not_permitted", rec)  # includes anything finer than state
        elif rec.entity_type not in ALLOWED_OBSERVATION_ENTITIES:
            reject("entity_type_not_permitted", rec)
        elif rec.suppression_status not in SUPPRESSION:
            reject("bad_suppression_status", rec)
        elif rec.value is None and rec.suppression_status == "none":
            reject("missing_value_without_reason", rec)
        elif rec.value is not None and rec.suppression_status != "none":
            reject("missing_but_has_value", rec)
        elif rec.value is not None and rec.value < 0 and rec.metric not in SIGNED_METRICS:
            reject("negative_value", rec)
        elif rec.unit != metrics[rec.metric].unit:
            reject("unit_mismatch", rec)
        elif rec.key() in seen:
            reject("duplicate", rec)
        else:
            seen.add(rec.key())
            good.append(rec)

    report = {
        "rows_read": len(records),
        "rows_valid": len(good),
        "rows_rejected": int(sum(rejected.values())),
        "rejections": dict(rejected),
        "rejection_examples": examples,
        "missing_values": sum(1 for r in good if r.value is None),
        "by_metric": dict(Counter(r.metric for r in good)),
        "periods": sorted({r.period for r in good})[:3] + (["..."] if len({r.period for r in good}) > 6 else []) + sorted({r.period for r in good})[-3:],
        "regions": len({r.region_code for r in good}),
    }
    return good, report


def compare(session: Session, snap: Snapshot) -> dict[str, Any]:
    """Difference between a candidate edition and the edition the public currently sees."""
    from atlas_analytics.observations import latest_version_ids

    old = {(slug, o.entity_key, o.region_code, o.period): o.value for o, slug in session.execute(
        select(m.StatisticalObservation, m.Metric.slug).join(m.Metric)
        .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id)
        .join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
        .where(m.Dataset.slug == snap.dataset, m.DatasetVersion.id.in_(latest_version_ids(session))))}
    new = {r.key(): r.value for r in snap.records}
    changed = [k for k in new.keys() & old.keys() if new[k] != old[k]]
    return {"added": len(new.keys() - old.keys()), "removed": len(old.keys() - new.keys()), "changed": len(changed),
            "unchanged": len(new.keys() & old.keys()) - len(changed),
            "examples": [{"key": "/".join(k), "from": old[k], "to": new[k]} for k in sorted(changed)[:10]]}


def load_snapshot(session: Session, snap: Snapshot, *, status: str = "draft", snapshot_path: Path | None = None) -> m.DatasetVersion | None:
    """Store a snapshot as a new dataset version. Returns None when that version is already loaded.

    status: `draft` stages a refresh (never visible); `validated` marks a committed, machine-checked edition.
    No loader ever writes `published`; that requires a recorded human decision.
    """
    if status not in ("draft", "validated"):
        raise ValueError("a loader cannot publish; use the review queue")
    dataset = session.scalar(select(m.Dataset).where(m.Dataset.slug == snap.dataset))
    if dataset is None:
        raise ValueError(f"dataset {snap.dataset!r} is not in the registry (sources.yaml)")
    if session.scalar(select(m.DatasetVersion.id).where(
            m.DatasetVersion.dataset_id == dataset.id, m.DatasetVersion.version_label == snap.version_label)) is not None:
        return None
    job = m.IngestionJob(adapter=snap.adapter, dataset_slug=snap.dataset, status="running")
    session.add(job)
    session.flush()
    good, report = validate_records(session, snap.records)
    extra_rows = len(snap.extra.get("works") or [])
    report |= {"notes": snap.notes, "publisher": snap.publisher, "license": snap.license, "coverage": snap.coverage, "locators": snap.locators,
               "transformation_version": snap.transformation_version, "checksums": snap.raw_checksums, "diff": compare(session, snap) if status == "draft" else None}
    version = m.DatasetVersion(
        dataset_id=dataset.id, version_label=snap.version_label, retrieved_at=snap.retrieved_at, verified_at=None,
        source_url="\n".join(snap.source_urls), checksum=hashlib.sha256(json.dumps(snap.raw_checksums, sort_keys=True).encode()).hexdigest(),
        snapshot_path=str(snapshot_path.relative_to(REPO_ROOT)) if snapshot_path and snapshot_path.is_relative_to(REPO_ROOT) else None,
        row_count=len(good) + extra_rows, quality_report=report, status=status, classification="public_statistical")
    session.add(version)
    session.flush()
    metric_ids = {x.slug: x.id for x in session.scalars(select(m.Metric))}
    fields = ("entity_type", "entity_key", "entity_label", "region_code", "period", "period_type", "value", "unit", "suppression_status", "quality_flag",
              "estimate_status", "numerator", "denominator", "transformation", "coverage", "note", "verification_status")
    if good:
        session.execute(insert(m.StatisticalObservation), [
            {f: getattr(r, f) for f in fields} | {"metric_id": metric_ids[r.metric], "dataset_version_id": version.id, "source_id": dataset.source_id,
                                                  "status": status, "classification": "public_statistical"} for r in good])
    job.status, job.rows_read, job.rows_loaded = "succeeded", report["rows_read"] + extra_rows, len(good) + extra_rows
    job.rows_rejected, job.quality_report, job.finished_at = report["rows_rejected"], report, utcnow()
    session.add(m.ReviewItem(item_type="dataset_version", item_ref=str(version.id), title=f"{dataset.name} - edition {snap.version_label} ({version.row_count} records)"))
    session.add(m.PublicationRevision(record_type="dataset_version", record_ref=f"{snap.dataset}@{snap.version_label}", action="loaded", to_status=status,
                                      reason="Machine-validated import. No editorial review has taken place."))
    session.add(m.AuditLog(action="ingestion.load", target=f"dataset_version:{version.id}", detail={"dataset": snap.dataset, "rows": len(good), "status": status}))
    return version


def quarantine(session: Session, adapter: str, dataset: str | None, exc: Exception) -> None:
    session.add(m.IngestionJob(adapter=adapter, dataset_slug=dataset, status="quarantined" if isinstance(exc, SchemaDrift) else "failed", message=str(exc)[:2000], finished_at=utcnow()))
