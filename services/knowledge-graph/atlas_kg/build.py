"""Build the knowledge graph from the relational content.

The graph is derived and rebuilt on each seed and publication decision, so an edge never outlives the record
that supports it. Nodes are concepts, categories and public documents: never a named office, site or person.
"""
from __future__ import annotations

from datetime import date

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from sector_core import models as m
from sector_core.disclosure import visible_statuses
from sector_core.registry import CONTENT_TYPES, parse_related

GENERIC = ("applied-insight-editorial", "applied-insight-synthetic")
RATIONALE = {
    "structural": "Follows directly from a field in the source record.",
    "cited": "The record cites an official source for this subject; the exact link is an editorial reading.",
    "editorial": "Editorial reading of general public-administration practice. No official source states this exact link.",
}
# Existing tables that supply observation nodes: dataset -> related topic
OBSERVATION_TOPICS = {"government-units": "jurisdictions", "public-employment-fte": "workforce", "covered-government-employment": "workforce", "state-local-expenditure": "finance",
                      "state-local-revenue": "finance", "federal-outlays": "finance", "federal-receipts": "finance", "federal-award-obligations": "spending", "public-school-enrollment": "education",
                      "election-voters-participating": "elections", "election-polling-places": "elections", "federal-building-area": "ownership", "federal-owned-operating-cost-rate": "maintenance",
                      "federal-historic-assets": "heritage", "park-recreation-visits": "heritage"}


def _day(v: object) -> date | None:
    try:
        return date.fromisoformat(str(v)[:10])
    except ValueError:
        return None  # only a month or year is known; no exact day is invented


def build_graph(session: Session) -> dict:
    session.execute(delete(m.KnowledgeGraphEdge))
    session.execute(delete(m.KnowledgeGraphNode))
    session.flush()
    show = visible_statuses()
    nodes: dict[str, m.KnowledgeGraphNode] = {}
    pending: list[dict] = []
    sources = {s.slug: s for s in session.scalars(select(m.Source))}
    sector = session.scalar(select(m.Sector).where(m.Sector.is_primary.is_(True)))

    def node(key: str, type_: str, label: str, summary: str | None, route: str | None, *, status: str = "validated", classification: str = "public_educational") -> None:
        nodes[key] = m.KnowledgeGraphNode(key=key, type=type_, label=label[:300], summary=summary, route=route, status=status, classification=classification, sector_id=sector.id)

    def edge(src: str, dst: str, rel: str, evidence: str, basis: str, *, source: str | None = None, assertion: str = "interpreted", review: date | None = None,
             status: str = "validated", scope: str | None = None, valid_from: date | None = None) -> None:
        pending.append(dict(src=src, dst=dst, rel=rel, evidence=evidence, basis=basis, source=source, assertion=assertion, review=review, status=status, scope=scope, valid_from=valid_from))

    for s in session.scalars(select(m.Sector)):
        node(f"sector:{s.slug}", "Sector", f"{s.name} Sector", s.description or f"One of 16 critical infrastructure sectors. Sector risk management: {s.srma}.",
             "/overview" if s.is_primary else f"/dependencies?sector={s.slug}")
    hub = f"sector:{sector.slug}"

    cited: set[str] = set()
    for ct in CONTENT_TYPES.values():
        if ct.table == "assessment_templates":
            continue
        for rec in session.scalars(select(ct.model).where(ct.model.status.in_(show))):
            key = ct.key_for(rec)
            fictional = rec.classification == "synthetic"
            node(key, ct.node_type_for(rec), rec.name, rec.summary, ct.route_for(rec), status=rec.status, classification=rec.classification)
            real = [s for s in rec.source_refs if s in sources and s not in GENERIC]
            basis = "cited" if real else "editorial"
            first = real[0] if real else (rec.source_refs or [None])[0]
            kw = dict(source=first, review=rec.last_verified, status=rec.status, assertion="fictional" if fictional else "interpreted")
            for entry in rec.related:
                rel, target = parse_related(str(entry))
                edge(key, target, rel, f"Recorded on the {ct.label.lower()} “{rec.name}”.", basis, **kw)
            for t in (rec.extra or {}).get("topics") or []:
                edge(key, f"topic:{t}", "PART_OF", f"“{rec.name}” is listed under this topic.", "structural", **kw)
            for slug in real:
                cited.add(slug)
                edge(key, f"source:{slug}", "EVIDENCED_BY", f"“{rec.name}” cites {sources[slug].name}.", "structural", source=slug, assertion="observed", review=rec.last_verified, status=rec.status)
            d = rec.details or {}
            if ct.table == "topics":
                edge(key, hub, "PART_OF", "Atlas topic page. A navigation grouping unless the page says it is an official designation.", "structural", **kw)
            elif ct.table == "security_controls":
                for s in d.get("relevant_services") or []:
                    edge(f"service:{s}", key, "MITIGATED_BY", f"The control “{rec.name}” lists this service as relevant.", basis, **kw)
            elif ct.table == "regulatory_documents":
                for c in d.get("relevant_controls") or []:
                    edge(f"control:{c}", key, "SUBJECT_TO", f"“{rec.name}” lists this control as relevant. Applicability depends on the organization.", basis,
                         **kw, valid_from=_day(rec.effective_date), scope=str(d.get("applicability") or "")[:200] or None)
            elif ct.table == "incidents" and d.get("control"):
                edge(key, f"control:{d['control']}", "MITIGATED_BY", "The case study names this control as the practice that addresses its lesson.", basis, **kw)

    for ds in session.scalars(select(m.Dataset)):
        if not any(v.status in show for v in ds.versions):
            continue
        node(f"dataset:{ds.slug}", "Dataset", ds.name, ds.description, f"/datasets?dataset={ds.slug}", classification="public_statistical")
        cited.add(ds.source.slug)
        edge(f"dataset:{ds.slug}", f"source:{ds.source.slug}", "EVIDENCED_BY", "Dataset registry entry.", "structural", source=ds.source.slug, assertion="observed")
    for mt, ds in session.execute(select(m.Metric, m.Dataset).distinct().join(m.StatisticalObservation, m.StatisticalObservation.metric_id == m.Metric.id)
                                  .join(m.DatasetVersion, m.DatasetVersion.id == m.StatisticalObservation.dataset_version_id).join(m.Dataset, m.Dataset.id == m.DatasetVersion.dataset_id)
                                  .where(m.DatasetVersion.status.in_(show))):
        node(f"observation:{mt.slug}", "Observation", mt.name, mt.definition, f"/atlas?metric={mt.slug}", classification="public_statistical")
        edge(f"observation:{mt.slug}", f"dataset:{ds.slug}", "EVIDENCED_BY", "Values for this measure come from this dataset.", "structural", source=ds.source.slug, assertion="observed")
        if mt.slug in OBSERVATION_TOPICS:
            edge(f"topic:{OBSERVATION_TOPICS[mt.slug]}", f"observation:{mt.slug}", "MEASURED_BY", f"Partial measure only. {mt.limitations or ''}", "editorial", source=ds.source.slug)
    for r in session.scalars(select(m.SectorRelationship).where(m.SectorRelationship.status.in_(show))):
        if r.strength == "insufficient_evidence":
            continue
        other = f"sector:{r.other_sector}"
        a, b = (other, hub) if r.direction == "to_government" else (hub, other)
        edge(a, b, "EXCHANGES_WITH", f"{r.exchanged}. {r.description or ''}", "editorial", source=(r.source_refs or [None])[0], scope=r.scope)
    for slug in sorted(cited):
        s = sources[slug]
        node(f"source:{slug}", "Source", s.name, s.publisher, f"/sources?source={slug}")

    session.add_all(nodes.values())
    session.flush()
    edges: dict[tuple[str, str, str], m.KnowledgeGraphEdge] = {}
    dangling = []
    hidden = _hidden_keys(session, show)
    for p in pending:
        if p["src"] not in nodes or p["dst"] not in nodes:
            if p["src"] not in hidden and p["dst"] not in hidden:
                dangling.append(f"{p['src']} -{p['rel']}-> {p['dst']}")
            continue
        k = (p["src"], p["dst"], p["rel"])
        if k in edges or p["src"] == p["dst"]:
            continue
        src = sources.get(p["source"] or "")
        edges[k] = m.KnowledgeGraphEdge(
            source_key=p["src"], target_key=p["dst"], rel_type=p["rel"], source_slug=p["source"], citation_url=(src.url or None) if src else None, evidence=p["evidence"],
            confidence={"structural": "high", "cited": "medium", "editorial": "low"}[p["basis"]], confidence_rationale=RATIONALE[p["basis"]], review_date=p["review"], assertion=p["assertion"],
            valid_from=p["valid_from"], verification_status=p["basis"], review_state=p["status"], status=p["status"], classification="synthetic" if p["assertion"] == "fictional" else "public_educational",
            **({"scope": p["scope"]} if p["scope"] else {}))
    session.add_all(edges.values())
    session.flush()
    return {"nodes": len(nodes), "edges": len(edges), "dangling": sorted(set(dangling))}


def _hidden_keys(session: Session, show: tuple[str, ...]) -> set[str]:
    """Records that exist but are not visible: missing edges to them are expected, not errors."""
    return {ct.key_for(r) for ct in CONTENT_TYPES.values() for r in session.scalars(select(ct.model).where(ct.model.status.not_in(show)))}
