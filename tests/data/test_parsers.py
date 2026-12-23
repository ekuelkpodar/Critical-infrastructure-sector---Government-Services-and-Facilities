"""Parser tests on small hand-made files. No network. These do not show that the live sources are reachable."""
import json

import pytest
from openpyxl import Workbook

from atlas_ingestion import official
from atlas_ingestion.core import SchemaDrift
from atlas_ingestion.openalex import dedupe, normalize_doi
from atlas_ingestion.regions import STATE_FIPS


def book(path, rows):
    wb = Workbook()
    for r in rows:
        wb.active.append(r)
    wb.save(path)
    return path


def test_governments_parser_and_header_drift(tmp_path):
    head = list(official.COG_HEADER)
    ok = book(tmp_path / "all.xlsx", [head, ["x", "Alabama", 2022, "1,195", "GO0001", ""], ["x", "Atlantis", 2022, 5, "GO0001", ""]])
    typ = book(tmp_path / "type.xlsx", [head])
    recs = official.parse_governments(ok, typ)
    assert [(r.region_code, r.value) for r in recs] == [("01", 1195.0)]
    with pytest.raises(SchemaDrift):
        official.parse_governments(book(tmp_path / "bad.xlsx", [["A", "B", "C", "D", "E", "F"]]), typ)


def test_treasury_parser_keeps_signs_and_rejects_other_tables():
    row = dict(table_nbr="9", record_calendar_month="09", record_type_cd="F", data_type_cd="D", sequence_number_cd="2.1", classification_desc="Undistributed Offsetting Receipts",
               current_fytd_rcpt_outly_amt="-100", record_fiscal_year="2024")
    r = official.parse_treasury({"data": [row]})[0]
    assert r.value == -100 and r.metric == "federal-outlays" and r.period_type == "fiscal_year"
    with pytest.raises(SchemaDrift):
        official.parse_treasury({"data": [row | {"table_nbr": "5"}]})


def test_awards_parser_ignores_unknown_places_and_rejects_drift():
    out = official.parse_awards({"geo_layer": "state", "results": [{"shape_code": "PR", "aggregated_amount": 5}, {"shape_code": "ZZ", "aggregated_amount": 9}]}, 2024, "grants")
    assert [r.region_code for r in out] == ["72"]
    with pytest.raises(SchemaDrift):
        official.parse_awards({"geo_layer": "county", "results": []}, 2024, "grants")


def test_qcew_suppressed_cells_are_missing_not_zero_and_counties_are_dropped(tmp_path):
    lines = ["area_fips,own_code,size_code,year,annual_avg_emplvl,disclosure_code"]
    lines += [f"{f}000,1,0,2024,{0 if f == '01' else 10},{'N' if f == '01' else ''}" for f in STATE_FIPS] + ["US000,1,0,2024,99,", "01001,1,0,2024,7,"]
    p = tmp_path / "q.csv"
    p.write_text("\n".join(lines))
    recs = {r.region_code: r for r in official.parse_qcew(p, 2024)}
    assert recs["01"].value is None and recs["01"].suppression_status == "suppressed_by_source"
    assert all(len(c) == 2 for c in recs)
    p.write_text("area,own\n01000,1")
    with pytest.raises(SchemaDrift):
        official.parse_qcew(p, 2024)


def test_enrollment_marks_and_visits_need_twelve_months(tmp_path):
    names = ["United States", *[v[1] for v in STATE_FIPS.values()]]
    head = "<tr>" + "".join(f"<th>Fall {y}</th>" for y in range(2019, 2025)) + "</tr>"
    body = "".join(f"<tr><th>{n}</th>" + "<td>1,000</td>" * 5 + ("<td>‡</td>" if n == "Ohio" else "<td>—</td>" if n == "Iowa" else "<td>7</td>") + "</tr>" for n in names)
    p = tmp_path / "e.html"
    p.write_text(f"<table>{head}{body}</table>", encoding="utf-8")
    last = {r.region_code: r for r in official.parse_enrollment(p) if r.period == "2024"}
    assert last["39"].suppression_status == "suppressed_by_source" and last["19"].suppression_status == "not_available" and last["39"].value is None
    ns = 'xmlns="http://schemas.datacontract.org/2004/07/NPS.IrmaServices.Rest.v3.Stats"'
    x = tmp_path / "v.xml"
    def months(n): return f"<A {ns}>" + "".join(f"<VisitationData><Month>{i}</Month><RecreationVisitors>2</RecreationVisitors><Year>2024</Year></VisitationData>" for i in range(1, n + 1)) + "</A>"
    x.write_text(months(12))
    assert official.parse_visits(x, 2024).value == 24
    x.write_text(months(11))
    with pytest.raises(SchemaDrift):
        official.parse_visits(x, 2024)


def test_doi_normalisation_and_deduplication():
    assert normalize_doi("https://doi.org/10.1000/ABC") == normalize_doi("10.1000/abc") == "10.1000/abc"
    works = [{"openalex_id": "W1", "doi": "10.1/a", "title": "A"}, {"openalex_id": "W2", "doi": "10.1/a", "title": "A"}, {"openalex_id": "W3", "doi": None, "title": "B"}]
    assert [w["openalex_id"] for w in dedupe(works)] == ["W1", "W3"]
    json.dumps(works)
