"""The 16 U.S. critical infrastructure sectors and the per-sector configuration object.

Adding a sector to the platform means: add a SectorConfig, add seed files under data/seeds/<sector>/,
and (optionally) sector-specific adapters. Models, API routers and UI shells are shared.
"""
from __future__ import annotations

from dataclasses import dataclass

# (slug, name, Sector Risk Management Agency) as listed by CISA.
SECTORS: list[tuple[str, str, str]] = [
    ("chemical", "Chemical", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("commercial-facilities", "Commercial Facilities", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("communications", "Communications", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("critical-manufacturing", "Critical Manufacturing", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("dams", "Dams", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("defense-industrial-base", "Defense Industrial Base", "Department of Defense"),
    ("emergency-services", "Emergency Services", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("energy", "Energy", "Department of Energy"),
    ("financial-services", "Financial Services", "Department of the Treasury"),
    ("food-and-agriculture", "Food and Agriculture", "Department of Agriculture and Department of Health and Human Services"),
    ("government-services-and-facilities", "Government Services and Facilities", "Department of Homeland Security and General Services Administration (co-SRMAs, NSM-22, 30 April 2024)"),
    ("healthcare-and-public-health", "Healthcare and Public Health", "Department of Health and Human Services"),
    ("information-technology", "Information Technology", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("nuclear", "Nuclear Reactors, Materials, and Waste", "Cybersecurity and Infrastructure Security Agency (DHS)"),
    ("transportation-systems", "Transportation Systems", "Department of Homeland Security and Department of Transportation"),
    ("water-and-wastewater", "Water and Wastewater Systems", "Environmental Protection Agency"),
]


@dataclass(frozen=True)
class SectorConfig:
    slug: str
    name: str
    number: int
    description: str


GOVERNMENT = SectorConfig(
    slug="government-services-and-facilities",
    name="Government Services and Facilities",
    number=11,
    description=(
        "The Government Services and Facilities Sector covers the public services that federal, state, local, Tribal and "
        "territorial governments provide and the buildings and systems that support them. Sector materials describe focus areas in "
        "education, elections, and national monuments and icons. A service, the organization that runs it, the building it uses and "
        "the channel people reach it through are four different things."
    ),
)

SECTOR_CONFIGS: dict[str, SectorConfig] = {GOVERNMENT.slug: GOVERNMENT}

# Legacy identifiers resolve to the canonical slug. They never create a second sector record.
SECTOR_ALIASES: dict[str, str] = {
    "government-facilities": GOVERNMENT.slug,
    "government-facilities-sector": GOVERNMENT.slug,
    "government-services-facilities": GOVERNMENT.slug,
}


def canonical_sector(slug: str) -> str | None:
    slug = slug.strip().lower()
    slug = SECTOR_ALIASES.get(slug, slug)
    return slug if any(slug == s[0] for s in SECTORS) else None
