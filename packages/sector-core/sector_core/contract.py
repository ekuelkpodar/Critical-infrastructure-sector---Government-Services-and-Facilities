"""Versioned, read-only cross-sector contract.

It carries public reference concepts and public aggregates only. Private assessments, user data, drafts and
operational data have no representation here. Integrations with other sector atlases are proposed, not live.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

CONTRACT_VERSION = "1.0.0"
Key = str


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ContractSource(Strict):
    slug: str
    name: str
    publisher: str | None = None
    url: str | None = None


class ContractEntity(Strict):
    key: Key = Field(pattern=r"^[a-z]+:[a-z0-9\-]+$")
    type: str
    name: str
    summary: str | None = None
    classification: Literal["public_educational", "public_statistical", "synthetic"]
    review_state: Literal["validated", "published"]
    sources: list[str] = []


class ContractRelationship(Strict):
    source: Key
    target: Key
    type: str
    scope: str
    assertion: Literal["observed", "interpreted", "fictional"]
    confidence: Literal["high", "medium", "low"]
    evidence: str | None = None
    source_slug: str | None = None


class ContractObservation(Strict):
    metric: str
    entity_key: str
    geography: str
    geography_level: Literal["nation", "region", "state", "territory"]
    period: str
    period_type: str
    value: float | None
    unit: str
    missing_status: str
    dataset: str
    edition: str
    source_slug: str


class SectorDependency(Strict):
    other_sector: str
    direction: Literal["to_government", "from_government", "mutual"]
    strength: Literal["direct", "indirect", "conditional", "insufficient_evidence"]
    exchanged: str
    uncertainty: str | None = None


class SectorContract(Strict):
    contract_version: Literal["1.0.0"] = CONTRACT_VERSION
    sector: str
    sector_number: int
    aliases: list[str]
    publisher: str = "Applied Insight"
    integration_status: Literal["proposed"] = "proposed"
    notice: str = "Read-only public reference data. Contains no private assessments, drafts, site records or operational data."
    sources: list[ContractSource]
    entities: list[ContractEntity]
    relationships: list[ContractRelationship]
    observations: list[ContractObservation]
    sector_dependencies: list[SectorDependency]
