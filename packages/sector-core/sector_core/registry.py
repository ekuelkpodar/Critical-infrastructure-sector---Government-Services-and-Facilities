"""Registry describing each content table: its model, knowledge-graph prefix/type and public route.

A new sector reuses this registry unchanged; a new *kind* of content is one entry here plus one YAML file.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from . import models as m


@dataclass(frozen=True)
class ContentType:
    table: str
    model: type
    prefix: str
    node_type: str          # knowledge-graph entity type
    label: str              # human label (singular)
    route: str              # public route template, {slug} substituted
    columns: tuple[str, ...] = ()        # top-level YAML fields stored as real columns
    extras: tuple[str, ...] = ()         # top-level YAML fields stored in `extra`
    children: tuple[str, ...] = field(default=())  # nested collections handled by the loader

    def route_for(self, record: Any) -> str:
        if self.table == "concepts":
            page = {"unit": "jurisdictions", "jurisdiction": "jurisdictions", "role": "roles", "workforce": "workforce", "channel": "service-catalog",
                    "recordclass": "records", "account": "finance", "award": "grants", "tech": "digital-services", "program": "institutions"}[record.kind]
            return f"/{page}#{record.kind}-{record.slug}"
        return self.route.format(slug=record.slug)

    def key_for(self, record: Any) -> str:
        """Durable namespaced identifier, e.g. service:public-records-request or unit:tribal-government."""
        return f"{record.kind if self.table == 'concepts' else self.prefix}:{record.slug}"

    def node_type_for(self, record: Any) -> str:
        if self.table == "concepts":
            return CONCEPT_NODE_TYPES[record.kind]
        if self.table == "regulatory_documents" and record.doc_type not in ("law", "regulation"):
            return "Guidance"
        return self.node_type


CONCEPT_NODE_TYPES = {"unit": "GovernmentUnit", "jurisdiction": "Jurisdiction", "role": "AgencyRole", "program": "Program", "channel": "DeliveryChannel",
                      "workforce": "WorkforceRole", "recordclass": "RecordClass", "account": "BudgetAccount", "award": "AwardCategory", "tech": "TechnologyClass"}

CONTENT_TYPES: dict[str, ContentType] = {c.table: c for c in [
    ContentType("topics", m.Topic, "topic", "Topic", "Topic", "/{slug}", columns=("official_status",), extras=("tool",)),
    ContentType("services", m.Service, "service", "Service", "Service profile", "/service-catalog/{slug}", extras=("layers", "topics")),
    ContentType("archetypes", m.Archetype, "archetype", "FacilityArchetype", "Facility archetype", "/archetypes/{slug}", extras=("layers", "topics")),
    ContentType("concepts", m.Concept, "concept", "Concept", "Concept", "/jurisdictions", columns=("kind",), extras=("topics",)),
    ContentType("security_controls", m.SecurityControl, "control", "Control", "Control", "/controls/{slug}", extras=("topics",)),
    ContentType("regulatory_documents", m.RegulatoryDocument, "regulation", "Statute", "Law, rule or guidance", "/regulations/{slug}",
                columns=("issuing_authority", "jurisdiction", "doc_type", "publication_date", "revision_date", "effective_date", "legal_status", "official_url"),
                extras=("topics",), children=("versions",)),
    ContentType("incidents", m.Incident, "case", "CaseStudy", "Case study", "/cases/{slug}",
                columns=("date", "incident_category", "investigation_status", "official_url"), extras=("topics",), children=("lessons",)),
    ContentType("learning_courses", m.LearningCourse, "course", "Lesson", "Course", "/academy/{slug}",
                columns=("level", "track"), extras=("topics",), children=("modules", "quiz")),
    ContentType("glossary_terms", m.GlossaryTerm, "term", "Lesson", "Glossary term", "/glossary#{slug}", extras=("topics",)),
    ContentType("simulation_models", m.SimulationModel, "scenario", "Scenario", "Simulation lab", "/simulation-lab?model={slug}"),
    ContentType("assessment_templates", m.AssessmentTemplate, "assessment", "Lesson", "Assessment template", "/assessment"),
]}

PREFIX_TO_TYPE: dict[str, ContentType] = {c.prefix: c for c in CONTENT_TYPES.values()} | {k: CONTENT_TYPES["concepts"] for k in CONCEPT_NODE_TYPES}

REL_TYPES = (
    "AUTHORIZES", "FUNDS", "ADMINISTERS", "DELIVERS", "SUPPORTS", "OCCUPIES_TYPE", "MAINTAINS", "RECORDS", "MEASURED_BY",
    "SUBJECT_TO", "MITIGATED_BY", "EVIDENCED_BY", "PART_OF", "USES_CHANNEL", "TEACHES", "EXCHANGES_WITH", "RELATED_TO",
)

ENTITY_TYPES = ("Sector", *CONCEPT_NODE_TYPES.values(), "Service", "FacilityArchetype", "Topic", "Dataset", "Observation", "Statute", "Guidance",
                "Control", "CaseStudy", "Scenario", "Lesson", "Source")


def parse_related(entry: str) -> tuple[str, str]:
    """'SUBJECT_TO regulation:foia' -> ('SUBJECT_TO', 'regulation:foia')."""
    parts = entry.strip().split(None, 1)
    if len(parts) == 2 and parts[0] in REL_TYPES:
        return parts[0], parts[1].strip()
    return "RELATED_TO", entry.strip()
