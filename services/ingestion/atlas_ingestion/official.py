"""Adapters for the official statistical sources.

`parse_*` functions are pure (file in, records out) and are tested on small committed fixtures. `fetch_*`
functions download and call them. Only state, territory and national aggregates leave a parser: rows about
counties, buildings, agencies' sites or election jurisdictions are aggregated or never read.
"""
from __future__ import annotations

import csv
import io
import json
import re
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from collections.abc import Callable
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from openpyxl import load_workbook

from .core import ObservationRecord as Rec
from .core import SchemaDrift, Snapshot, download, expect, http_client, sha256_file
from .regions import ABBREV_TO_CODE, STATE_FIPS, TERRITORY_FIPS, code_for_name

PUBLIC_DOMAIN = "U.S. federal government statistical publication"


def rows(path: Path, sheet: str | None = None) -> list[tuple]:
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        if sheet is not None and sheet not in wb.sheetnames:
            raise SchemaDrift(f"{path.name}: sheet {sheet!r} is missing")
        return list((wb[sheet] if sheet else wb.worksheets[0]).iter_rows(values_only=True))
    finally:
        wb.close()


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def num(v: Any) -> float | None:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, int | float):
        return float(v)
    t = str(v).replace(",", "").replace("$", "").strip()
    try:
        return float(t)
    except ValueError:
        return None


# ------------------------------------------------------------------ Census of Governments: organization
GOV_TYPES = {"GO0002": ("local-total", "All local governments"), "GO0003": ("special-purpose", "Special purpose governments"), "GO0004": ("general-purpose", "General purpose governments"),
             "GO0005": ("county", "County governments"), "GO0006": ("subcounty", "Subcounty governments"), "GO0007": ("municipal", "Municipal governments"),
             "GO0008": ("township", "Town or township governments"), "GO0009": ("special-district", "Special district governments"), "GO0010": ("school-district", "Independent school district governments")}
COG_HEADER = ("GEO_ID", "GEO_TTL", "YEAR", "AMOUNT", "AGG_DESC", "AGG_DESC_TTL")


def parse_governments(all_units: Path, by_type: Path) -> list[Rec]:
    out = []
    for path, kinds in ((all_units, {"GO0001": ("all", "All federal, state and local governments")}), (by_type, GOV_TYPES)):
        data = rows(path)
        expect(tuple(data[0][:6]), COG_HEADER, path.name)
        for r in data[1:]:
            code = code_for_name(str(r[1]))
            if code is None or r[4] not in kinds:
                continue
            slug, label = kinds[r[4]]
            v = num(r[3])
            out.append(Rec(metric="government-units", entity_type="government_type", entity_key=f"government:{slug}", entity_label=label, region_code=code, period=str(r[2]),
                           value=v, unit="governments", suppression_status="none" if v is not None else "not_reported"))
    return out


def fetch_governments() -> Snapshot:
    base = "https://www2.census.gov/programs-surveys/gus/tables/2022/"
    snap = Snapshot(dataset="census-government-units", adapter="governments", version_label="2022-census-of-governments", retrieved_at=date.today(), publisher="U.S. Census Bureau", license=PUBLIC_DOMAIN,
                    coverage="50 states and the District of Columbia, census years 1942 to 2022", locators=["CG2200ORG01", "CG2200ORG02"])
    files = []
    with http_client() as c:
        for n in ("01", "02"):
            url = f"{base}cog2022_cg2200org{n}.zip"
            z = download(c, url, f"cog/org{n}.zip")
            snap.source_urls.append(url)
            snap.raw_checksums[z.name] = sha256_file(z)
            files.append(_unzip(z, "_Data.xlsx"))
    snap.records = parse_governments(*files)
    snap.notes.append("Counts independent governments. A dependent school system is not counted as a separate government. Tribal governments are not part of this census.")
    return snap


def _unzip(z: Path, suffix: str) -> Path:
    with zipfile.ZipFile(z) as zf:
        names = [n for n in zf.namelist() if n.endswith(suffix)]
        if len(names) != 1:
            raise SchemaDrift(f"{z.name}: expected one *{suffix}, found {len(names)}")
        out = z.with_suffix(".extracted" + Path(suffix).suffix)
        out.write_bytes(zf.read(names[0]))
        return out


# ------------------------------------------------------------------ public employment and payroll
APES_STATE_FUNCTIONS = {"Total - All Government Employment Functions", "Police Protection Total", "Fire Protection Total", "Corrections", "Highways", "Public Welfare", "Health", "Hospitals",
                        "Education Total", "Education - Elementary and Secondary Total", "Education - Higher Education Total", "Libraries", "Parks and Recreation", "Financial Administration", "Judicial and Legal"}


def parse_employment(path: Path, year: int, level: str) -> list[Rec]:
    """level: state-local, state or local. CV columns exist only in survey years; 2022 is a census year."""
    data = rows(path)
    head = next((i for i, r in enumerate(data[:30]) if r[0] == "State" and r[1] == "Government Function"), None)
    if head is None or str(year) not in str(data[1][0]):
        raise SchemaDrift(f"{path.name}: header row or March {year} title not found")
    cv = "Variation (%)" in data[head]
    cols = {"public-employment-fte": 10 if cv else 6, "public-employment-headcount": 12 if cv else 7, "public-payroll-march": 14 if cv else 8}
    expect(data[head][cols["public-payroll-march"]], "(whole dollars)", f"{path.name} payroll column")
    units = {"public-employment-fte": "full-time equivalents", "public-employment-headcount": "employees", "public-payroll-march": "USD"}
    label_level = {"state-local": "State and local", "state": "State", "local": "Local"}[level]
    out = []
    for r in data[head + 1:]:
        code, fn = ABBREV_TO_CODE.get(str(r[0] or "").strip()), str(r[1] or "").strip()
        if code is None or not fn or (code != "US" and (level != "state-local" or fn not in APES_STATE_FUNCTIONS)):
            continue
        slug = "total" if fn.startswith("Total - All") else slugify(fn)
        for metric, col in cols.items():
            v = num(r[col])
            c = num(r[col + 1]) if cv else None
            out.append(Rec(metric=metric, entity_type="function", entity_key=f"{level}:{slug}", entity_label=f"{label_level}: {'all functions' if slug == 'total' else fn}", region_code=code, period=str(year),
                           period_type="reference_month", value=v, unit=units[metric], suppression_status="none" if v is not None else "not_reported",
                           quality_flag=f"Coefficient of variation {c:g}%" if c is not None else None, estimate_status="survey_estimate" if cv else "reported", note=f"March {year} pay period"))
    return out


def fetch_employment() -> Snapshot:
    snap = Snapshot(dataset="census-public-employment", adapter="employment", version_label="2021-2023", retrieved_at=date.today(), publisher="U.S. Census Bureau", license=PUBLIC_DOMAIN,
                    coverage="State and local governments, March 2021 to March 2023", locators=["State and local, local, and state tables"])
    with http_client() as c:
        for y in (2021, 2022, 2023):
            for level, name in (("state-local", "state_and_local"), ("local", "local"), ("state", "state")):
                url = f"https://www2.census.gov/programs-surveys/apes/datasets/{y}/{y}_{name}.xlsx"
                p = download(c, url, f"apes/{y}_{name}.xlsx")
                snap.source_urls.append(url)
                snap.raw_checksums[p.name] = sha256_file(p)
                snap.records += parse_employment(p, y, level)
    snap.notes += ["2021 and 2023 are sample surveys; 2022 is a census of governments. Treat small year-to-year changes with care.", "The 2023 file is the preliminary release.",
                   "Newer releases found on 23 December 2026 contained individual unit files only, so they were not used."]
    return snap


# ------------------------------------------------------------------ population
def parse_population(path: Path) -> list[Rec]:
    data = list(csv.DictReader(io.StringIO(path.read_text(encoding="latin-1"))))
    years = sorted(int(k[-4:]) for k in data[0] if re.fullmatch(r"POPESTIMATE\d{4}", k))
    if not years or "SUMLEV" not in data[0]:
        raise SchemaDrift(f"{path.name}: POPESTIMATE columns not found")
    out = []
    for r in data:
        code = "US" if r["SUMLEV"] == "010" else r["STATE"].zfill(2) if r["SUMLEV"] == "040" else None
        if code not in ABBREV_TO_CODE.values():
            continue
        out += [Rec(metric="resident-population", entity_type="population", entity_key="population:resident", entity_label="Resident population", region_code=code, period=str(y),
                    value=float(r[f"POPESTIMATE{y}"]), unit="people", estimate_status="model_estimate", note=f"July 1, {y}") for y in years]
    return out


def fetch_population() -> Snapshot:
    url = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv"
    snap = Snapshot(dataset="census-population-estimates", adapter="population", version_label="vintage-2025", retrieved_at=date.today(), source_urls=[url], publisher="U.S. Census Bureau", license=PUBLIC_DOMAIN,
                    coverage="United States, states, the District of Columbia and Puerto Rico, 2020 to 2025", locators=["POPESTIMATE2020 to POPESTIMATE2025"])
    with http_client() as c:
        p = download(c, url, "popest/nst-est2025.csv")
    snap.raw_checksums[p.name] = sha256_file(p)
    snap.records = parse_population(p)
    snap.notes.append("The U.S. total excludes Puerto Rico and the other territories.")
    return snap


# ------------------------------------------------------------------ state and local finances
FINANCE_LINES = {  # printed line number: (metric, slug, label, expected text)
    "2": ("state-local-revenue", "general-revenue", "General revenue", "General revenue"), "4": ("state-local-revenue", "from-federal", "Revenue from the federal government", "From Federal"),
    "8": ("state-local-revenue", "taxes", "Taxes", "Taxes"), "9": ("state-local-revenue", "property-tax", "Property tax", "Property"), "10": ("state-local-revenue", "sales-tax", "Sales and gross receipts taxes", "Sales and gross"),
    "18": ("state-local-revenue", "individual-income-tax", "Individual income tax", "Individual income"), "23": ("state-local-revenue", "current-charges", "Current charges", "Current charges"),
    "66": ("state-local-expenditure", "direct-general", "Direct general expenditure", "Direct general"), "69": ("state-local-expenditure", "education", "Education", "Education"),
    "71": ("state-local-expenditure", "higher-education", "Higher education", "Higher education"), "73": ("state-local-expenditure", "elementary-secondary", "Elementary and secondary education", "Elementary"),
    "76": ("state-local-expenditure", "libraries", "Libraries", "Libraries"), "77": ("state-local-expenditure", "public-welfare", "Public welfare", "Public welfare"), "81": ("state-local-expenditure", "hospitals", "Hospitals", "Hospitals"),
    "83": ("state-local-expenditure", "health", "Health", "Health"), "86": ("state-local-expenditure", "highways", "Highways", "Highways"), "92": ("state-local-expenditure", "police", "Police protection", "Police"),
    "93": ("state-local-expenditure", "fire", "Fire protection", "Fire"), "94": ("state-local-expenditure", "correction", "Correction", "Correction"), "99": ("state-local-expenditure", "parks", "Parks and recreation", "Parks"),
    "106": ("state-local-expenditure", "financial-administration", "Financial administration", "Financial admin"), "107": ("state-local-expenditure", "judicial-legal", "Judicial and legal", "Judicial"),
    "108": ("state-local-expenditure", "public-buildings", "General public buildings", "General public buildings"),
}


def parse_finances(path: Path) -> list[Rec]:
    data = rows(path)
    head = next((i for i, r in enumerate(data[:20]) if len(r) > 2 and r[1] == "Description" and "United States" in str(r[2])), None)
    if head is None:
        raise SchemaDrift(f"{path.name}: state header row not found")
    starts = {i: code_for_name(str(v).replace(" Total", "")) for i, v in enumerate(data[head]) if v and i > 1}
    if None in starts.values() or len(starts) != 52:
        raise SchemaDrift(f"{path.name}: expected 52 areas, found {len(starts)}")
    out, seen = [], set()
    for r in data[head + 1:]:
        line = str(r[0]).strip() if r[0] is not None else ""
        if line not in FINANCE_LINES or line in seen:
            continue
        seen.add(line)
        metric, slug, label, text = FINANCE_LINES[line]
        if not str(r[1]).strip().startswith(text):
            raise SchemaDrift(f"{path.name}: line {line} is {str(r[1]).strip()!r}, expected {text!r}")
        for col, code in starts.items():
            parts = [("state-local", "State and local", col, col + 1)] + ([("state", "State", col + 2, None), ("local", "Local", col + 3, col + 4)] if code == "US" else [])
            for lv, lab, k, cvk in parts:
                v, cv = num(r[k]), num(r[cvk]) if cvk else None
                out.append(Rec(metric=metric, entity_type="function", entity_key=f"{lv}:{slug}", entity_label=f"{lab}: {label}", region_code=code, period="2022", period_type="fiscal_year",
                               value=None if v is None else v * 1000, unit="USD", suppression_status="none" if v is not None else "not_reported",
                               quality_flag=f"Coefficient of variation {cv:g}%" if cv else None, transformation="Published in thousands of dollars; multiplied by 1,000"))
    if len(seen) != len(FINANCE_LINES):
        raise SchemaDrift(f"{path.name}: lines missing {sorted(set(FINANCE_LINES) - seen)}")
    return out


def fetch_finances() -> Snapshot:
    url = "https://www2.census.gov/programs-surveys/gov-finances/tables/2022/22slsstab1.xlsx"
    snap = Snapshot(dataset="census-government-finances", adapter="finances", version_label="fy2022", retrieved_at=date.today(), source_urls=[url], publisher="U.S. Census Bureau", license=PUBLIC_DOMAIN,
                    coverage="State and local governments, survey fiscal year 2022", locators=["Table 1, printed line numbers"])
    with http_client() as c:
        p = download(c, url, "finances/22slsstab1.xlsx")
    snap.raw_checksums[p.name] = sha256_file(p)
    snap.records = parse_finances(p)
    snap.notes += ["State and local combined figures exclude payments between governments in the same state. State plus local figures can therefore exceed the combined figure.",
                   "Fiscal years end on different dates in different governments."]
    return snap


# ------------------------------------------------------------------ federal awards
AWARD_GROUPS = {"grants": ("Grants", ["02", "03", "04", "05"]), "contracts": ("Contracts", ["A", "B", "C", "D"])}


def parse_awards(payload: dict, fiscal_year: int, group: str) -> list[Rec]:
    if payload.get("geo_layer") != "state" or "results" not in payload:
        raise SchemaDrift("spending_by_geography: state results not found")
    out = []
    for r in payload["results"]:
        code = ABBREV_TO_CODE.get(r.get("shape_code") or "")
        if code and code != "US":
            out.append(Rec(metric="federal-award-obligations", entity_type="award_type", entity_key=f"award:{group}", entity_label=AWARD_GROUPS[group][0], region_code=code, period=str(fiscal_year),
                           period_type="fiscal_year", value=round(float(r["aggregated_amount"]), 2), unit="USD", note="By location of the prime recipient. Not reduced by subawards."))
    return out


def fetch_awards() -> Snapshot:
    url = "https://api.usaspending.gov/api/v2/search/spending_by_geography/"
    today = date.today()
    snap = Snapshot(dataset="usaspending-awards-by-state", adapter="awards", version_label=f"fy2021-fy2025-as-of-{today}", retrieved_at=today, source_urls=[url], publisher="U.S. Department of the Treasury",
                    license=PUBLIC_DOMAIN, coverage="Prime awards by recipient state or territory, fiscal years 2021 to 2025", locators=["scope=recipient_location", "geo_layer=state", "award_type_codes"])
    with http_client() as c:
        for fy in range(2021, 2026):
            for g, (_, codes) in AWARD_GROUPS.items():
                body = {"scope": "recipient_location", "geo_layer": "state", "filters": {"time_period": [{"start_date": f"{fy - 1}-10-01", "end_date": f"{fy}-09-30"}], "award_type_codes": codes}}
                p = download(c, url, f"usaspending/{g}-{fy}.json", method="POST", json_body=body)
                snap.raw_checksums[p.name] = sha256_file(p)
                snap.records += parse_awards(json.loads(p.read_text()), fy, g)
    snap.notes += ["Obligations net of deobligations. Agencies can revise earlier years, so the retrieval date is part of the edition.", "Large multi-state grants are shown where the prime recipient is located, not where services are used."]
    return snap


# ------------------------------------------------------------------ Monthly Treasury Statement, table 9
def parse_treasury(payload: dict) -> list[Rec]:
    out = []
    for r in payload["data"]:
        if r.get("table_nbr") != "9" or r.get("record_calendar_month") != "09":
            raise SchemaDrift("Monthly Treasury Statement: expected table 9, September")
        if r["record_type_cd"] not in ("F", "RSG", "SL") or r["data_type_cd"] not in ("D", "T"):
            continue
        outlay = str(r["sequence_number_cd"]).startswith("2")
        total = r["data_type_cd"] == "T"
        name = ("Total outlays" if outlay else "Total receipts") if total else r["classification_desc"].strip().rstrip(":")
        v = num(r["current_fytd_rcpt_outly_amt"])
        out.append(Rec(metric="federal-outlays" if outlay else "federal-receipts", entity_type="account", entity_key=f"federal:{'total' if total else slugify(name)}", entity_label=name, period=r["record_fiscal_year"],
                       period_type="fiscal_year", value=v, unit="USD", suppression_status="none" if v is not None else "not_reported"))
    return out


def fetch_treasury() -> Snapshot:
    last = date.today().year if date.today().month >= 11 else date.today().year - 1
    url = f"https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/mts/mts_table_9?filter=record_calendar_month:eq:09,record_fiscal_year:gte:2016,record_fiscal_year:lte:{last}&page%5Bsize%5D=1000"
    snap = Snapshot(dataset="treasury-monthly-statement", adapter="treasury", version_label=f"fy2016-fy{last}", retrieved_at=date.today(), source_urls=[url], publisher="U.S. Department of the Treasury", license=PUBLIC_DOMAIN,
                    coverage="Federal government, fiscal years 2016 onward", locators=["mts_table_9", "current_fytd_rcpt_outly_amt, September"])
    with http_client() as c:
        p = download(c, url, "treasury/mts9.json")
    snap.raw_checksums[p.name] = sha256_file(p)
    snap.records = parse_treasury(json.loads(p.read_text()))
    snap.notes += ["September values are fiscal-year-to-date, so they cover the full federal fiscal year.", "Some functions are negative because offsetting collections exceed payments."]
    return snap


# ------------------------------------------------------------------ school enrollment
class _Table(HTMLParser):
    """Rows of cells; superscript footnote marks are dropped."""

    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self.cell: list[str] | None = None
        self.sup = 0

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.rows.append([])
        elif tag in ("td", "th"):
            self.cell = []
        elif tag == "sup":
            self.sup += 1

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None and self.rows:
            self.rows[-1].append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "sup":
            self.sup = max(0, self.sup - 1)

    def handle_data(self, data):
        if self.cell is not None and not self.sup:
            self.cell.append(data)


def parse_enrollment(path: Path) -> list[Rec]:
    t = _Table()
    t.feed(path.read_text(encoding="utf-8", errors="replace"))
    head = next((r for r in t.rows if sum(bool(re.fullmatch(r"Fall\s*\d{4}", c)) for c in r) >= 5), None)
    if head is None:
        raise SchemaDrift(f"{path.name}: 'Fall YYYY' header not found")
    years = [re.sub(r"\D", "", c) for c in head if re.fullmatch(r"Fall\s*\d{4}", c)]
    out, seen = [], set()
    for r in t.rows:
        code = code_for_name(r[0]) if r else None
        if code is None or code in seen:
            continue
        cells = [c for c in r[1:] if c]
        if len(cells) < len(years):
            raise SchemaDrift(f"{path.name}: {r[0]} has {len(cells)} values for {len(years)} years")
        seen.add(code)
        for y, c in zip(years, cells, strict=False):
            v = num(c)
            if v is None and not re.search(r"[—\-‡†#]", c):
                raise SchemaDrift(f"{path.name}: unexpected value {c!r} for {r[0]}, fall {y}")
            status = "none" if v is not None else "suppressed_by_source" if "‡" in c else "not_applicable" if "†" in c else "not_available"
            out.append(Rec(metric="public-school-enrollment", entity_type="population", entity_key="students:public-k12", entity_label="Public elementary and secondary students", region_code=code, period=y,
                           period_type="academic_year", value=v, unit="students", suppression_status=status, note=f"Fall {y}, school year {y} to {int(y) + 1}"))
    if len(seen) < 52:
        raise SchemaDrift(f"{path.name}: only {len(seen)} areas parsed")
    return out


def fetch_enrollment() -> Snapshot:
    url = "https://nces.ed.gov/programs/digest/d25/tables/dt25_203.20.asp"
    snap = Snapshot(dataset="nces-public-enrollment", adapter="enrollment", version_label="digest-2025-table-203-20", retrieved_at=date.today(), source_urls=[url], publisher="National Center for Education Statistics",
                    license=PUBLIC_DOMAIN, coverage="Public elementary and secondary schools, selected falls 1990 to 2024", locators=["Digest of Education Statistics 2025, table 203.20"])
    with http_client() as c:
        p = download(c, url, "nces/dt25_203.20.html")
    snap.raw_checksums[p.name] = sha256_file(p)
    snap.records = parse_enrollment(p)
    snap.notes += ["The U.S. total covers the 50 states and the District of Columbia. Fall 2019 and later totals include imputed prekindergarten counts.", "Selected years only. Lines are not drawn across years that the table omits."]
    return snap


# ------------------------------------------------------------------ Election Administration and Voting Survey
EAVS_ITEMS = {"A1a": ("registered-voters", "Registered voters reported (active and inactive)", "registrations"), "A1b": ("active-voters", "Active registered voters reported", "registrations"),
              "F1a": ("voters-participating", "Voters who participated", "voters"), "C1a": ("mail-ballots-sent", "Mail ballots transmitted", "ballots"), "C1b": ("mail-ballots-returned", "Mail ballots returned", "ballots"),
              "D2a": ("polling-places", "Polling places (count only)", "polling places"), "D7a": ("poll-workers", "Poll workers", "poll workers"), "E1a": ("provisional-ballots", "Provisional ballots cast", "ballots")}


def parse_eavs(path: Path, year: int = 2024) -> list[Rec]:
    """Aggregate to state totals. Jurisdiction names and codes are never kept."""
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    missing = {"State_Abbr", *EAVS_ITEMS} - set(reader.fieldnames or [])
    if missing:
        raise SchemaDrift(f"{path.name}: columns missing {sorted(missing)}")
    acc: dict[tuple[str, str], dict[str, float]] = defaultdict(lambda: dict(sum=0.0, reported=0, na=0, missing=0))
    for r in reader:
        st = ABBREV_TO_CODE.get(r["State_Abbr"].strip())
        if st is None:
            raise SchemaDrift(f"{path.name}: unknown state {r['State_Abbr']!r}")
        for item in EAVS_ITEMS:
            v = num(r[item])
            for code in (st, "US"):
                a = acc[(code, item)]
                if v is not None and v >= 0:
                    a["sum"] += v
                    a["reported"] += 1
                elif v in (-88, -77):
                    a["na"] += 1
                elif v is None or v == -99:
                    a["missing"] += 1
                else:
                    raise SchemaDrift(f"{path.name}: unknown code {v} in {item}")
    out = []
    for (code, item), a in sorted(acc.items()):
        slug, label, unit = EAVS_ITEMS[item]
        expected = a["reported"] + a["missing"]
        status = "none" if a["reported"] else "not_applicable" if not a["missing"] else "not_reported"
        share = a["reported"] / expected if expected else None
        flag = None
        if status == "none" and a["missing"]:
            flag = f"Partial: {int(a['reported'])} of {int(expected)} jurisdictions reported"
        value: float | None = a["sum"] if status == "none" else None
        if share is not None and 0 < share < 0.5:
            status, value, flag = "unreliable", None, f"Fewer than half of jurisdictions reported ({int(a['reported'])} of {int(expected)})"
        out.append(Rec(metric=f"election-{slug}", entity_type="survey_item", entity_key=f"eavs:{item.lower()}", entity_label=label, region_code=code, period=str(year), period_type="election_cycle", value=value,
                       unit=unit, suppression_status=status, quality_flag=flag, estimate_status="aggregated", numerator=a["reported"], denominator=expected or None,
                       coverage=f"{int(a['reported'])} of {int(expected)} jurisdictions reported; {int(a['na'])} not applicable", transformation="Atlas sum of jurisdiction reports; missing codes are not counted as zero"))
    return out


def fetch_eavs() -> Snapshot:
    url = "https://www.eac.gov/sites/default/files/2025-06/2024_EAVS_for_Public_Release_nolabel_V1_csv.zip"
    snap = Snapshot(dataset="eac-eavs", adapter="eavs", version_label="2024-general-v1", retrieved_at=date.today(), source_urls=[url], publisher="U.S. Election Assistance Commission", license=PUBLIC_DOMAIN,
                    coverage="2024 general election, state and territory totals of jurisdiction reports", locators=[f"{k}: {v[1]}" for k, v in EAVS_ITEMS.items()])
    with http_client() as c:
        z = download(c, url, "eavs/2024.zip")
    snap.raw_checksums[z.name] = sha256_file(z)
    snap.records = parse_eavs(_unzip(z, ".csv"))
    snap.notes += ["Self-reported survey of administrative activity. It is not a source of election results.", "Definitions and reporting units differ by state, so totals do not rank performance."]
    return snap


# ------------------------------------------------------------------ Federal Real Property Profile summary
INTERESTS = (("owned", "Owned"), ("leased", "Leased"), ("otherwise-managed", "Otherwise managed"), ("total", "Total"))


def parse_property(path: Path, fy: int) -> list[Rec]:
    out: list[Rec] = []
    common = dict(period=str(fy), period_type="fiscal_year")

    def table(sheet: str, header: str) -> list[tuple]:
        data = rows(path, sheet)
        if f"FY {fy}" not in " ".join(str(c) for r in data[:3] for c in r if c):
            raise SchemaDrift(f"{path.name}/{sheet}: title does not mention FY {fy}")
        for i, r in enumerate(data):
            if any(str(c or "").strip().startswith(header) for c in r[:2]):
                return data[i:]
        raise SchemaDrift(f"{path.name}/{sheet}: header {header!r} not found")

    def label_cells(r: tuple) -> tuple[str, list[Any]]:
        cells = list(r)
        while cells and cells[0] is None:
            cells.pop(0)
        return (str(cells[0]).strip() if cells else ""), cells[1:]

    states = table("9.SFbyState", "State Name")
    expect([str(c).split(" ")[0] for c in label_cells(states[0])[1][:4]], ["Owned", "Leased", "Otherwise", "Total"], "table 9 columns")
    for r in states[1:]:
        name, v = label_cells(r)
        code = code_for_name(name)
        if code and code != "US":
            for (slug, lab), x in zip(INTERESTS, v, strict=False):
                n = num(x)
                out.append(Rec(metric="federal-building-area", entity_type="ownership", entity_key=f"interest:{slug}", entity_label=f"{lab} federal buildings", region_code=code, value=n, unit="square feet",
                               suppression_status="none" if n is not None else "not_reported", **common))
    hist = table("20.HistoricbyState", "State")
    for r in hist[1:]:
        name, v = label_cells(r)
        code = code_for_name(name)
        if code and code != "US":
            for (slug, lab), x in zip((("landmark", "National Historic Landmark assets"), ("register", "National Register listed assets")), v, strict=False):
                n = num(x)
                out.append(Rec(metric="federal-historic-assets", entity_type="property_use", entity_key=f"historic:{slug}", entity_label=lab, region_code=code, value=n, unit="assets",
                               suppression_status="none" if n is not None else "not_reported", **common))
    use = table("3.Bldg Use", "Buildings Real Property Use")
    expect(str(use[0][1] or use[0][2]).strip()[:17], "Owned Square Feet", "table 3 columns")
    for r in use[1:]:
        name, v = label_cells(r)
        name = name.rstrip("*").strip()
        if not name or num(v[0] if v else None) is None:
            break
        key = "total" if name.lower().startswith(("total", "grand")) else slugify(name)
        for metric, idx, unit in (("federal-owned-area-by-use", 0, "square feet"), ("federal-owned-operating-cost-rate", 2, "USD per square foot")):
            n = num(v[idx])
            out.append(Rec(metric=metric, entity_type="property_use", entity_key=f"use:{key}", entity_label="All building uses" if key == "total" else name, value=n, unit=unit,
                           suppression_status="none" if n is not None else "not_reported", transformation=None if idx == 0 else "Ratio published by GSA: annual operations and maintenance cost / owned square feet", **common))
    if not any(x.entity_key == "use:total" for x in out):
        for metric, unit in (("federal-owned-area-by-use", "square feet"),):
            out.append(Rec(metric=metric, entity_type="property_use", entity_key="use:total", entity_label="All building uses", value=sum(x.value or 0 for x in out if x.metric == metric), unit=unit,
                           estimate_status="aggregated", transformation="Atlas sum of the listed uses", **common))
    return out


FRPP_URLS = {  # GSA publishes each summary workbook under its own path
    2023: "https://www.gsa.gov/system/files/FY_2023_Summary_Data_Set_FINAL.xlsx",
    2024: "https://www.gsa.gov/system/files/FY_2024_Summary_Data_Set_Final%20.xlsx",
    2025: "https://www.gsa.gov/system/files/FY_2025_Summary_Data_Set.xlsx",
}


def fetch_property() -> Snapshot:
    snap = Snapshot(dataset="gsa-federal-real-property", adapter="property", version_label="fy2023-fy2025", retrieved_at=date.today(), publisher="U.S. General Services Administration", license=PUBLIC_DOMAIN,
                    coverage="Executive branch agencies reporting to the Federal Real Property Profile, summary tables only", locators=["Table 3", "Table 9", "Table 20"])
    with http_client() as c:
        for fy, url in FRPP_URLS.items():
            p = download(c, url, f"frpp/{fy}.xlsx")
            snap.source_urls.append(url)
            snap.raw_checksums[p.name] = sha256_file(p)
            snap.records += parse_property(p, fy)
    snap.notes += ["Summary tables only. The Atlas does not read or keep building-level records.", "Covers executive branch agencies. It is not a count of all government buildings, and state, local, Tribal and territorial property is not included."]
    return snap


# ------------------------------------------------------------------ National Park Service visits
def parse_visits(path: Path, year: int) -> Rec:
    ns = {"n": "http://schemas.datacontract.org/2004/07/NPS.IrmaServices.Rest.v3.Stats"}
    months = {int(d.findtext("n:Month", "0", ns)): int(d.findtext("n:RecreationVisitors", "0", ns)) for d in ET.fromstring(path.read_bytes()).findall("n:VisitationData", ns)
              if d.findtext("n:Year", "", ns) == str(year)}
    if set(months) != set(range(1, 13)):
        raise SchemaDrift(f"{path.name}: expected 12 months of {year}, found {sorted(months)}")
    return Rec(metric="park-recreation-visits", entity_type="visit_type", entity_key="visits:recreation", entity_label="National Park System recreation visits", period=str(year), value=float(sum(months.values())),
               unit="visits", estimate_status="aggregated", transformation="Atlas sum of 12 published monthly totals")


def fetch_visits() -> Snapshot:
    last = date.today().year - 1
    snap = Snapshot(dataset="nps-visitation", adapter="visits", version_label=f"2015-{last}", retrieved_at=date.today(), publisher="National Park Service", license=PUBLIC_DOMAIN,
                    coverage="National Park System units that report visitation, all units combined", locators=["stats/total/{year}", "RecreationVisitors"])
    with http_client() as c:
        for y in range(2015, last + 1):
            url = f"https://irmaservices.nps.gov/v3/rest/stats/total/{y}"
            p = download(c, url, f"nps/total-{y}.xml")
            snap.source_urls.append(url)
            snap.raw_checksums[p.name] = sha256_file(p)
            snap.records.append(parse_visits(p, y))
    snap.notes.append("A visit is an entry, not a unique person. Not every unit reports, and counting methods differ between units.")
    return snap


# ------------------------------------------------------------------ BLS QCEW government ownership
OWNERS = {"1": ("federal", "Federal government"), "2": ("state", "State government"), "3": ("local", "Local government")}


def parse_qcew(path: Path, year: int) -> list[Rec]:
    data = csv.DictReader(io.StringIO(path.read_text()))
    if not {"area_fips", "own_code", "annual_avg_emplvl", "disclosure_code"} <= set(data.fieldnames or []):
        raise SchemaDrift(f"{path.name}: columns changed")
    known = {"US", *STATE_FIPS, *TERRITORY_FIPS}
    out = []
    for r in data:
        a = r["area_fips"]
        code = "US" if a == "US000" else a[:2] if a.endswith("000") else None
        if code not in known or r["own_code"] not in OWNERS or r["size_code"] != "0" or r["year"] != str(year):
            continue
        slug, label = OWNERS[r["own_code"]]
        hidden = r["disclosure_code"].strip() == "N"
        out.append(Rec(metric="covered-government-employment", entity_type="ownership", entity_key=f"owner:{slug}", entity_label=label, region_code=code, period=str(year), value=None if hidden else float(r["annual_avg_emplvl"]),
                       unit="jobs", suppression_status="suppressed_by_source" if hidden else "none", note="Annual average of monthly covered jobs, by place of work"))
    if len({x.region_code for x in out}) < 52:
        raise SchemaDrift(f"{path.name}: too few areas")
    return out


def fetch_qcew() -> Snapshot:
    snap = Snapshot(dataset="bls-qcew-government", adapter="qcew", version_label="2021-2025", retrieved_at=date.today(), publisher="U.S. Bureau of Labor Statistics", license=PUBLIC_DOMAIN,
                    coverage="Jobs covered by unemployment insurance, by government ownership, states and territories", locators=["industry 10 (all industries)", "own_code 1, 2, 3", "annual_avg_emplvl"])
    with http_client() as c:
        for y in range(2021, 2026):
            url = f"https://data.bls.gov/cew/data/api/{y}/a/industry/10.csv"
            p = download(c, url, f"qcew/{y}.csv")
            snap.source_urls.append(url)
            snap.raw_checksums[p.name] = sha256_file(p)
            snap.records += parse_qcew(p, y)
    snap.notes.append("Counts jobs, not people or full-time equivalents. Military personnel and some other workers are not covered.")
    return snap


ADAPTERS: dict[str, tuple[str, Callable[[], Snapshot]]] = {
    "governments": ("census-government-units", fetch_governments), "employment": ("census-public-employment", fetch_employment), "population": ("census-population-estimates", fetch_population),
    "finances": ("census-government-finances", fetch_finances), "awards": ("usaspending-awards-by-state", fetch_awards), "treasury": ("treasury-monthly-statement", fetch_treasury),
    "enrollment": ("nces-public-enrollment", fetch_enrollment), "eavs": ("eac-eavs", fetch_eavs), "property": ("gsa-federal-real-property", fetch_property), "visits": ("nps-visitation", fetch_visits),
    "qcew": ("bls-qcew-government", fetch_qcew),
}
