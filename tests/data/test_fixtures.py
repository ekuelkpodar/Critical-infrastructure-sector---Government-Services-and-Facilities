"""Teaching fixtures: event log, ledger, labs, calculators, assessment. Expected values come from the specification."""
from datetime import date, timedelta

import pytest

from atlas_analytics.assessment import score
from atlas_analytics.calculators import CALCULATORS, comparison_guard
from atlas_simulation.journey import ConflictingEvent, InvalidTransition, JourneyParams, build, journey
from atlas_simulation.ledger import PRESET_STEPS, Entry, LedgerError, base_ledger, statement
from atlas_simulation.ledger import build as ledger
from atlas_simulation.models import MODELS, run_model, sensitivity


# ---------------------------------------------------------------- records request
def test_records_request_delivers_on_day_seven_with_seven_unique_documents():
    s = journey()["summary"]
    assert (s["delivery_day"], s["elapsed_search_days"], s["search_task_days"]) == (7, 4, 9)
    assert (s["references_returned"], s["duplicate_references"], s["unique_documents"]) == (9, 2, 7)
    assert (s["requests"], s["responses"], s["closed_cases"]) == (1, 1, 1)


def test_only_the_longest_search_changes_delivery():
    def day(*d): return journey(JourneyParams(search_days=d))["summary"]["delivery_day"]
    assert day(1, 4, 3) == 7
    assert day(2, 3, 3) == 6
    assert day(2, 4, 3) == 7


def test_correction_branch_keeps_one_request():
    s = journey(JourneyParams(correction=True))["summary"]
    assert s["requests"] == 1 and s["corrections"] == 1 and s["closed_cases"] == 1


def test_event_log_is_idempotent_and_rejects_conflicts():
    log = build()
    before = log.replay()
    events = log.ordered()
    assert all(log.append(e) is False for e in events)
    assert log.replay() == before
    with pytest.raises(ConflictingEvent):
        log.append(events[0].model_copy(update={"sequence": 99}))


def test_out_of_order_arrival_replays_identically():
    from atlas_simulation.journey import EventLog
    log = EventLog()
    for e in reversed(build().ordered()):
        log.append(e)
    assert log.replay() == build().replay()


def test_impossible_transition_is_rejected():
    from atlas_simulation.journey import EventLog
    log = EventLog()
    for e in build().ordered():
        if e.event_type != "search_completed":
            log.append(e)
    with pytest.raises(InvalidTransition):
        log.replay()


def test_every_event_is_synthetic_and_explains_itself():
    d = journey(JourneyParams(correction=True))
    assert d["synthetic"] is True
    for e in d["events"]:
        assert e["event_id"].startswith("synthetic:") and e["resident_text"] and e["administrator_text"]


# ---------------------------------------------------------------- ledger
def test_grant_balances_reconcile():
    s = statement(base_ledger())
    assert (s["authority_cents"], s["obligations_cents"], s["outlays_cents"]) == (100_000_000, 80_000_000, 52_000_000)
    assert (s["unobligated_cents"], s["unpaid_cents"]) == (20_000_000, 28_000_000)
    assert (s["percent_obligated"], s["percent_paid_of_authority"], s["percent_paid_of_obligations"]) == (80.0, 52.0, 65.0)
    assert s["reconciles"] and sum(x["cents"] for x in s["diagram"]) == s["authority_cents"]


def test_extra_payment_leaves_200k_unpaid_and_subaward_changes_no_total():
    assert statement(ledger(["payment"]))["unpaid_cents"] == 20_000_000
    a, b = statement(base_ledger()), statement(ledger(["subaward"]))
    assert all(a[k] == b[k] for k in ("authority_cents", "obligations_cents", "outlays_cents"))


def test_ledger_rejects_overspending_and_conflicting_entries():
    led = base_ledger()
    with pytest.raises(LedgerError):
        led.append(Entry(entry_id="synthetic:too-much", entry_type="outlay", amount_cents=30_000_000_00, day=1, memo="x"))
    led.append(PRESET_STEPS["payment"])
    n = len(led.entries())
    led.append(PRESET_STEPS["payment"])
    assert len(led.entries()) == n
    with pytest.raises(LedgerError):
        led.append(PRESET_STEPS["payment"].model_copy(update={"amount_cents": 1}))


def test_signed_adjustment_and_deobligation_and_year_filter():
    s = statement(ledger(["deobligation", "adjustment", "next_year_payment"]))
    assert s["obligations_cents"] == 75_000_000 and s["outlays_cents"] == 52_000_000 - 125_025 + 6_000_000
    y = statement(ledger(["next_year_payment"]), 2031)
    assert y["outlays_cents"] == 6_000_000 and y["diagram"] is None and y["unpaid_cents"] is None


# ---------------------------------------------------------------- labs and calculators
def test_lab_fixtures():
    v = {k: run_model(k, {}, 1)["headline"]["value"] for k in MODELS}
    assert v["records-processing"] == 7 and v["preventive-maintenance"] == 3
    again = {k: run_model(k, {}, 1)["headline"]["value"] for k in MODELS}
    assert v == again and set(v) == {"records-processing", "service-backlog", "budget-execution", "accessible-channels", "learning-continuity", "preventive-maintenance", "service-network"}
    blob = {k: str(run_model(k, {}, 1)) for k in MODELS}
    assert "160" in blob["service-backlog"] and "470" in blob["learning-continuity"]


@pytest.mark.parametrize("slug", list(MODELS))
def test_labs_are_finite_labelled_and_have_sensitivity(slug):
    r = run_model(slug, {}, 7)
    assert r["synthetic"] and r["model_version"] and "nan" not in str(r).lower().replace("maintenance", "") and "inf'" not in str(r)
    assert sensitivity(slug, {}, 7)["rows"]


def test_calculators():
    out = {k: fn(cls()) for k, (_, cls, fn) in CALCULATORS.items()}
    assert out["fte-per-1000"]["value"] == 5.0
    assert out["cost-per-completion"]["value"] == 40
    assert out["backlog"]["value"] == 160
    assert out["combined-rate"]["value"] == pytest.approx(86.36, abs=.01)
    assert out["energy-use-intensity"]["value"] == pytest.approx(50.12, abs=.01)
    assert out["completion-times"]["value"] == 5.5


def test_zero_denominator_is_not_a_number_or_an_error():
    _, cls, fn = CALCULATORS["cost-per-completion"]
    zero = next(k for k in cls.model_fields if "complet" in k)
    assert fn(cls(**{zero: 0}))["value"] is None


def test_unsafe_comparisons_are_blocked_with_reasons():
    a = dict(metric="obligations", unit="USD", period="2024", period_type="fiscal_year", universe="u", level="state")
    assert comparison_guard(a, a) == []
    assert len(comparison_guard(a, a | {"unit": "jobs", "universe": "v", "level": "nation"})) == 3
    assert comparison_guard(a, a | {"period_type": "calendar_year"})


# ---------------------------------------------------------------- assessment
T = {"scale": [f"{i} :: L{i} :: d" for i in range(6)], "domains": [
    {"key": "a", "name": "A", "practices": [{"key": f"a{i}", "text": "t", "evidence": "e", "action": "x"} for i in range(4)]},
    {"key": "b", "name": "B", "practices": [{"key": "b0", "text": "t", "evidence": "e", "action": "x"}]}]}


def test_zero_unknown_and_not_applicable_are_different():
    r = score(T, {"a0": {"state": "scored", "level": 2}, "a1": {"state": "scored", "level": 4}, "a2": {"state": "unknown"}, "a3": {"state": "not_applicable"}}, date(2026, 1, 1))
    a, b = r["domains"]
    assert a["mean"] == 3 and (a["scored"], a["applicable"]) == (2, 3)
    assert b["mean"] is None and b["scored"] == 0
    assert score(T, {"b0": {"state": "scored", "level": 0}})["domains"][1]["mean"] == 0


def test_empty_assessment_has_no_score():
    r = score(T, {})
    assert r["overall"] is None and r["coverage"]["scored"] == 0


def test_plan_uses_three_horizons():
    r = score(T, {"a0": {"state": "scored", "level": 0}, "a1": {"state": "scored", "level": 1}, "a2": {"state": "scored", "level": 2}}, date(2026, 1, 1))
    assert set(map(str, r["plan"])) == {"30", "90", "365"} and all(r["plan"].values())
    assert date(2026, 1, 1) + timedelta(days=30) == date(2026, 1, 31)
