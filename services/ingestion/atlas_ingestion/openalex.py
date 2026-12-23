"""OpenAlex works metadata for the Research Intelligence module."""
from __future__ import annotations

import re
from datetime import date

from sector_core.settings import get_settings

from .core import RateLimiter, Snapshot, http_client, request_with_retry

API = "https://api.openalex.org/works"
# Exact phrases that must appear in the title. Broader searches returned mostly unrelated work.
QUERIES = {
    "Public records and transparency": '"freedom of information"|"government transparency"|"public records"',
    "Digital public services": '"digital government"|"e-government services"|"government websites"',
    "Public service continuity": '"continuity of government"|"continuity of operations"|"public service resilience"|"government resilience"',
    "Public facilities": '"public buildings"|"government buildings"|"public facilities"',
    "Grants and public finance": '"intergovernmental grants"|"federal grants"|"local government spending"',
    "Administrative burden": '"administrative burden"|"administrative burdens"',
    "Education continuity": '"school closures"|"school facilities"',
    "Election administration": '"election administration"|"poll workers"|"election officials"',
    "Cultural heritage preservation": '"heritage preservation"|"heritage conservation"|"archives preservation"',
    "Public-sector AI": '"artificial intelligence in the public sector"|"algorithmic accountability"|"public sector AI"',
    "Public-sector cybersecurity": '"local government cybersecurity"|"cybersecurity in local governments"|"local governments" cybersecurity',
}
FIELDS = "id,doi,title,publication_year,cited_by_count,primary_location,authorships,open_access,topics,type,is_retracted"


# OpenAlex type -> what kind of evidence the record is. Peer review itself is not asserted by OpenAlex.
EVIDENCE = {"article": "journal_or_book", "review": "review", "book-chapter": "journal_or_book", "book": "journal_or_book", "preprint": "preprint",
            "report": "report", "dataset": "dataset", "dissertation": "thesis"}


def normalize_doi(doi: str | None) -> str | None:
    """Lower-case bare DOI, so https://doi.org/10.X, doi:10.x and 10.x are one record."""
    if not doi:
        return None
    d = re.sub(r"^(https?://(dx\.)?doi\.org/|doi:\s*)", "", doi.strip().lower())
    return d or None


def dedupe(works: list[dict]) -> list[dict]:
    """One record per DOI; works without a DOI are kept by OpenAlex id."""
    out: dict[str, dict] = {}
    for w in works:
        out.setdefault(w["doi"] or w["openalex_id"], w)
    return list(out.values())


def parse_work(w: dict, theme: str, query: str) -> dict | None:
    if not w.get("title") or not w.get("id"):
        return None
    loc = w.get("primary_location") or {}
    return {
        "openalex_id": w["id"].rsplit("/", 1)[-1], "doi": normalize_doi(w.get("doi")), "title": re.sub(r"<[^>]+>", "", w["title"]), "year": w.get("publication_year"),
        "venue": ((loc.get("source") or {}).get("display_name")), "cited_by_count": w.get("cited_by_count"),
        "authors": [a["author"]["display_name"] for a in (w.get("authorships") or [])[:8] if a.get("author", {}).get("display_name")],
        "topics": [t["display_name"] for t in (w.get("topics") or [])[:3]],
        "is_open_access": (w.get("open_access") or {}).get("is_oa"),
        "url": w.get("doi") or w["id"], "theme": theme, "query": query,
        "publication_type": w.get("type") or "other", "evidence_class": EVIDENCE.get(w.get("type") or "", "other"), "is_retracted": bool(w.get("is_retracted")),
        "institutions": sorted({i["display_name"] for a in (w.get("authorships") or [])[:8] for i in a.get("institutions") or [] if i.get("display_name")})[:6],
    }


def fetch(per_query: int = 15) -> Snapshot:
    snap = Snapshot(dataset="openalex-government-services", adapter="openalex", version_label=date.today().isoformat(),
                    retrieved_at=date.today(), source_urls=[API])
    key = get_settings().openalex_api_key
    limiter = RateLimiter(2)
    works: dict[str, dict] = {}
    with http_client(60) as client:
        for theme, q in QUERIES.items():
            limiter.wait()
            params = {"per-page": per_query, "select": FIELDS, "sort": "cited_by_count:desc", "filter": f"title.search:{q},type:article|review|book-chapter|book|preprint|report,from_publication_date:2008-01-01"}
            if key:
                params["api_key"] = key
            try:
                data = request_with_retry(client, "GET", API, params=params, retries=2).json()
            except Exception as exc:  # budget exhausted or network issue: keep what we have, record the gap
                snap.notes.append(f"{theme}: request failed ({type(exc).__name__})")
                continue
            for w in data.get("results", []):
                rec = parse_work(w, theme, q)
                if rec and rec["openalex_id"] not in works:
                    works[rec["openalex_id"]] = rec
    snap.extra["works"] = dedupe([w for w in works.values() if not w["is_retracted"]])
    if not snap.extra["works"]:
        raise RuntimeError("no works retrieved")
    snap.notes.append("Ranked by citation count within each fixed query; inclusion is automated and not an endorsement.")
    return snap
