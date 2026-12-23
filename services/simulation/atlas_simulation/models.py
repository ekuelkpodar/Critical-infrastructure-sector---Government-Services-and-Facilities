"""Seven synthetic teaching labs.

Every lab uses fictional, bounded parameters. Setting `variability` to 0 gives the deterministic teaching case;
anything above 0 runs seeded, repeatable trials. Percentiles describe simulated trials, not real-world confidence.
No lab accepts a real network and none searches for a "best" disruption: levers are service and recovery choices.
"""
from __future__ import annotations

from collections.abc import Callable
from typing import Any

import networkx as nx
import numpy as np
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .journey import TASKS, JourneyParams, journey
from .ledger import build, statement

MODEL_VERSION = "1.0.0"
MAX_TRIALS = 1000
NOTICE = "Simulated result for a fictional setting. It does not predict or describe any real jurisdiction, agency or facility."


class LabParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    variability: float = Field(0.0, ge=0, le=0.5, title="Random variation (0 = exact teaching case)")
    trials: int = Field(200, ge=1, le=MAX_TRIALS, title="Repeatable trials (used only with variation)")

    @property
    def n(self) -> int:
        return self.trials if self.variability > 0 else 1


def _band(a: np.ndarray) -> dict[str, list[float]]:
    out = {"mean": np.round(a.mean(axis=0), 2).tolist()}
    if a.shape[0] > 1:
        for q in (5, 50, 95):
            out[f"p{q}"] = np.round(np.percentile(a, q, axis=0), 2).tolist()
    return out


def _stat(a: np.ndarray) -> Any:
    a = np.asarray(a, dtype=float)
    if a.size == 1:
        return round(float(a.flat[0]), 2)
    return {"mean": round(float(a.mean()), 2), "p5": round(float(np.percentile(a, 5)), 2), "p95": round(float(np.percentile(a, 95)), 2)}


def _noise(rng: np.random.Generator, base: float, cv: float, size: Any) -> np.ndarray:
    """Whole, non-negative counts around `base`; exact when cv is 0."""
    if cv == 0:
        return np.full(size, base)
    return np.maximum(0, np.rint(rng.normal(base, base * cv, size=size)))


# ---------------------------------------------------------------- 1. records processing
class RecordsParams(LabParams):
    search_a_days: int = Field(2, ge=1, le=30, title="Finance office search (days)")
    search_b_days: int = Field(4, ge=1, le=30, title="Clerk's office search (days)")
    search_c_days: int = Field(3, ge=1, le=30, title="Records center search (days)")
    review_days: int = Field(2, ge=0, le=30, title="Final review (days)")


def records_processing(p: RecordsParams, rng: np.random.Generator) -> dict:
    base = np.array([p.search_a_days, p.search_b_days, p.search_c_days])
    s = np.maximum(1, np.stack([_noise(rng, float(b), p.variability, p.n) for b in base], axis=1))
    delivery = 1 + s.max(axis=1) + p.review_days
    exact = journey(JourneyParams(search_days=tuple(int(x) for x in base), review_days=p.review_days))["summary"]
    T = int(delivery.max()) + 1
    done = np.array([[(1 + row <= t).sum() for t in range(T)] for row in s])
    return {"time": list(range(T)), "time_label": "Simulation day", "series": {"searches_completed": _band(done)},
            "headline": {"label": "Delivery day", "value": _stat(delivery) if p.n == 1 else round(float(delivery.mean()), 2), "unit": "day"},
            "summary": {"delivery_day": _stat(delivery), "elapsed_search_days": _stat(s.max(axis=1)), "summed_search_task_days": _stat(s.sum(axis=1)),
                        "references_returned": exact["references_returned"], "unique_documents": exact["unique_documents"]},
            "units": "searches", "formula": "delivery day = 1 + max(search days) + review days",
            "explain": [f"{len(TASKS)} searches overlap, so the longest one sets the pace.", "Task-days add up effort. Elapsed days measure waiting."]}


# ---------------------------------------------------------------- 2. service backlog
class BacklogParams(LabParams):
    starting_cases: int = Field(120, ge=0, le=5000, title="Cases waiting at the start")
    daily_arrivals: int = Field(35, ge=0, le=1000, title="Accepted cases per day")
    daily_capacity: int = Field(25, ge=0, le=1000, title="Cases staff can close per day")
    days_before_change: int = Field(4, ge=0, le=60, title="Days before capacity changes")
    new_capacity: int = Field(55, ge=0, le=1000, title="Capacity after the change")
    horizon_days: int = Field(20, ge=1, le=180, title="Days to simulate")


def service_backlog(p: BacklogParams, rng: np.random.Generator) -> dict:
    n, T = p.n, max(p.horizon_days, p.days_before_change)
    pend = np.empty((n, T + 1))
    pend[:, 0] = p.starting_cases
    arr = _noise(rng, p.daily_arrivals, p.variability, (n, T))
    closed = np.zeros(n)
    for t in range(T):
        cap = p.daily_capacity if t < p.days_before_change else p.new_capacity
        work = pend[:, t] + arr[:, t]             # arrivals first, then service
        c = np.minimum(cap, work)                 # closures cannot exceed the work available
        pend[:, t + 1] = work - c
        closed += c
    before = p.starting_cases
    for _ in range(p.days_before_change):
        before = max(0, before + p.daily_arrivals - p.daily_capacity)
    net = p.new_capacity - p.daily_arrivals
    clear = 0 if before == 0 else None if net <= 0 else -(-before // net)
    return {"time": list(range(T + 1)), "time_label": "End of day", "series": {"pending_cases": _band(pend)},
            "headline": {"label": f"Pending after day {p.days_before_change}", "value": before if n == 1 else round(float(pend[:, p.days_before_change].mean()), 1), "unit": "cases"},
            "summary": {"pending_at_change": _stat(pend[:, p.days_before_change]), "additional_days_to_clear": clear if clear is not None else "Never drains",
                        "never_drains": clear is None, "pending_at_end": _stat(pend[:, -1]), "closed_total": _stat(closed)},
            "units": "cases", "formula": "pending = previous pending + arrivals - min(capacity, previous pending + arrivals)",
            "explain": ["Arrivals are counted before work starts each day.",
                        f"After the change, capacity exceeds arrivals by {net} a day." if net > 0 else "Capacity does not exceed arrivals, so a waiting queue never clears."]}


# ---------------------------------------------------------------- 3. budget execution
class BudgetParams(LabParams):
    first_payment_month: int = Field(2, ge=0, le=24, title="Month of the first payment")
    payment_delay_months: int = Field(0, ge=0, le=12, title="Payment delay (months)")
    payments: int = Field(4, ge=1, le=12, title="Number of equal payments")
    extra_payment: int = Field(0, ge=0, le=1, title="Add the $80,000 payment (0 or 1)")


def budget_execution(p: BudgetParams, rng: np.random.Generator) -> dict:
    st = statement(build(["payment"] if p.extra_payment else []))
    total, T = st["outlays_cents"], 37
    each, rem = divmod(total, p.payments)
    lag = np.rint(np.abs(rng.normal(0, 6 * p.variability, size=(p.n, p.payments)))).astype(int) if p.variability else np.zeros((p.n, p.payments), dtype=int)
    cum = np.zeros((p.n, T))
    for r in range(p.n):
        for k in range(p.payments):
            month = min(T - 1, p.first_payment_month + 2 * k + p.payment_delay_months + int(lag[r, k]))
            cum[r, month:] += each + (rem if k == p.payments - 1 else 0)
    last = (cum < total).sum(axis=1)
    return {"time": list(range(T)), "time_label": "Month", "series": {"cumulative_outlays_usd": _band(cum / 100), "obligations_usd": _band(np.full((1, T), st["obligations_cents"] / 100))},
            "headline": {"label": "Obligated, not yet paid at close", "value": st["unpaid_cents"] / 100, "unit": "USD"},
            "summary": {"authority_usd": st["authority_cents"] / 100, "obligations_usd": st["obligations_cents"] / 100, "outlays_usd": total / 100,
                        "unobligated_usd": st["unobligated_cents"] / 100, "unpaid_usd": st["unpaid_cents"] / 100, "opening_unpaid_usd": 0,
                        "month_of_last_payment": _stat(last), "reconciles": st["reconciles"]},
            "units": "USD", "formula": "closing unpaid = opening unpaid + obligations - outlays",
            "explain": ["A delay moves cash later. It does not change the total obligated.", "Obligations and outlays are two stages of the same dollars, so the lines are never added."]}


# ---------------------------------------------------------------- 4. accessible channels
class ChannelParams(LabParams):
    digital: int = Field(600, ge=0, le=100_000, title="Digital requests")
    telephone: int = Field(250, ge=0, le=100_000, title="Telephone requests")
    in_person: int = Field(150, ge=0, le=100_000, title="In-person requests")
    delayed_digital: int = Field(200, ge=0, le=100_000, title="Digital requests delayed by the interruption")
    phone_spare: int = Field(80, ge=0, le=100_000, title="Unused telephone capacity")
    in_person_spare: int = Field(70, ge=0, le=100_000, title="Unused in-person capacity")
    consent_share: float = Field(1.0, ge=0, le=1, title="Share who agree to another channel")
    accessible_share: float = Field(1.0, ge=0, le=1, title="Share for whom the other channel is accessible")

    @model_validator(mode="after")
    def _delay(self) -> ChannelParams:
        if self.delayed_digital > self.digital:
            raise ValueError("delayed requests cannot exceed digital requests")
        return self


def accessible_channels(p: ChannelParams, rng: np.random.Generator) -> dict:
    share = p.consent_share * p.accessible_share
    if p.variability:
        willing = rng.binomial(p.delayed_digital, share, size=p.n).astype(float)
    else:
        willing = np.array([float(int(p.delayed_digital * share + 1e-9))])
    phone = np.minimum(willing, p.phone_spare)
    counter = np.minimum(willing - phone, p.in_person_spare)
    pending = p.delayed_digital - phone - counter
    total = p.digital + p.telephone + p.in_person
    return {"time": [0, 1, 2], "time_label": "Before, during, after transfers",
            "series": {"requests_pending": _band(np.stack([np.zeros(p.n), np.full(p.n, float(p.delayed_digital)), pending], axis=1))},
            "headline": {"label": "Requests still pending", "value": _stat(pending) if p.n == 1 else round(float(pending.mean()), 1), "unit": "requests"},
            "summary": {"total_requests": total, "moved_to_telephone": _stat(phone), "moved_to_in_person": _stat(counter), "still_pending": _stat(pending),
                        "served": _stat(total - pending), "not_willing_or_able_to_switch": _stat(p.delayed_digital - willing)},
            "units": "requests", "formula": "pending = delayed - telephone transfers - in-person transfers",
            "explain": ["Each request is counted once, in the channel that finally serves it.",
                        "Channels are not interchangeable. A transfer needs the person's agreement and an accessible alternative."]}


# ---------------------------------------------------------------- 5. learning continuity
class LearningParams(LabParams):
    cohort: int = Field(500, ge=1, le=100_000, title="Students in the fictional cohort")
    online: int = Field(350, ge=0, le=100_000, title="Can use the online channel")
    printed: int = Field(220, ge=0, le=100_000, title="Can use printed materials")
    both: int = Field(100, ge=0, le=100_000, title="Can use both")
    overlap_known: int = Field(1, ge=0, le=1, title="Is the overlap known? (1 yes, 0 no)")

    @model_validator(mode="after")
    def _sets(self) -> LearningParams:
        if max(self.online, self.printed) > self.cohort:
            raise ValueError("a channel cannot reach more students than the cohort")
        if self.overlap_known and (self.both > min(self.online, self.printed) or self.online + self.printed - self.both > self.cohort):
            raise ValueError("these counts are inconsistent: check the number who can use both")
        return self


def reach_bounds(cohort: int, a: int, b: int) -> tuple[int, int]:
    return max(a, b), min(cohort, a + b)


def learning_continuity(p: LearningParams, rng: np.random.Generator) -> dict:
    lo, hi = reach_bounds(p.cohort, p.online, p.printed)
    if p.overlap_known:
        reached: int | None = p.online + p.printed - p.both
        s = {"reached": reached, "unreached": p.cohort - reached}
        value: Any = reached
        x = np.array([[p.online, reached]], dtype=float)
    else:
        s = {"reached_at_least": lo, "reached_at_most": hi, "unreached_at_most": p.cohort - lo, "unreached_at_least": p.cohort - hi}
        value = None
        x = np.array([[lo, hi]], dtype=float)
    return {"time": [0, 1], "time_label": "Online only, then with printed materials" if p.overlap_known else "Lower bound, upper bound", "series": {"students_reached": _band(x)},
            "headline": {"label": "Students reached" if p.overlap_known else f"Students reached: between {lo} and {hi}", "value": value, "unit": "students"},
            "summary": {"cohort": p.cohort, **s}, "units": "students", "formula": "reached = online + printed - both",
            "explain": ["Students who can use both channels are counted once.", "If the overlap is unknown, only a range can be given. The model uses counts only and has no student records."]}


# ---------------------------------------------------------------- 6. preventive maintenance
class MaintenanceParams(LabParams):
    work_orders: int = Field(10, ge=0, le=1000, title="Planned work orders")
    hours_each: float = Field(2, ge=0.25, le=80, title="Labor-hours per planned order")
    hours_per_day: float = Field(8, ge=0.5, le=500, title="Staff hours available per day")
    reactive_multiplier: float = Field(2.5, ge=1, le=10, title="Labor multiplier when repair is reactive")


def _calendar(total: float, per_day: float) -> int:
    return int(np.ceil(total / per_day - 1e-9)) if total > 0 else 0


def preventive_maintenance(p: MaintenanceParams, rng: np.random.Generator) -> dict:
    per = np.full((p.n, p.work_orders), p.hours_each)
    if p.variability and p.work_orders:
        per = np.maximum(0.1, rng.normal(p.hours_each, p.hours_each * p.variability, size=per.shape))
    planned = per.sum(axis=1)
    reactive = planned * p.reactive_multiplier
    days = np.array([_calendar(x, p.hours_per_day) for x in planned])
    rdays = np.array([_calendar(x, p.hours_per_day) for x in reactive])
    T = int(rdays.max(initial=0)) + 1
    t = np.arange(T)
    return {"time": t.tolist(), "time_label": "End of day", "series": {"planned_hours_left": _band(np.maximum(0, planned[:, None] - t * p.hours_per_day)),
                                                                     "reactive_hours_left": _band(np.maximum(0, reactive[:, None] - t * p.hours_per_day))},
            "headline": {"label": "Planned work finishes during day", "value": int(days[0]) if p.n == 1 else round(float(days.mean()), 1), "unit": "day"},
            "summary": {"planned_labor_hours": _stat(planned), "planned_completion_day": _stat(days), "reactive_labor_hours": _stat(reactive), "reactive_completion_day": _stat(rdays)},
            "units": "labor-hours", "formula": "completion day = labor-hours / hours per day, rounded up",
            "explain": ["Labor-hours measure effort. Days measure calendar time.", "The reactive multiplier is a teaching assumption, not a measured value. Work is treated as divisible."]}


# ---------------------------------------------------------------- 7. synthetic service network
class NetworkParams(LabParams):
    days: int = Field(3, ge=1, le=60, title="Days")
    daily_demand: int = Field(100, ge=1, le=10_000, title="Units requested per day")
    first_day_served: int = Field(80, ge=0, le=10_000, title="Units served on day one")
    recovery_per_day: int = Field(10, ge=0, le=10_000, title="Units of service restored per day")
    redundancy: int = Field(1, ge=1, le=4, title="Interchangeable providers per abstract category (random mode)")


def service_network(p: NetworkParams, rng: np.random.Generator) -> dict:
    g = nx.DiGraph()
    layers = ["Intake", "Review", "Records", "Delivery"]
    for i, layer in enumerate(layers):
        for k in range(p.redundancy):
            g.add_node(f"{layer} {k + 1}", layer=i, label=f"{layer} {k + 1}")
    for i in range(len(layers) - 1):
        g.add_edges_from((f"{layers[i]} {a + 1}", f"{layers[i + 1]} {b + 1}") for a in range(p.redundancy) for b in range(p.redundancy))
    t = np.arange(p.days)
    served = np.minimum(p.daily_demand, p.first_day_served + p.recovery_per_day * t).astype(float)
    curve = np.tile(served, (p.n, 1))
    if p.variability:
        # Each abstract category is independently unavailable for a day; a category fails only if every provider in it does.
        down = rng.random((p.n, p.days, len(layers), p.redundancy)) < p.variability
        curve = np.where(down.all(axis=3).any(axis=2), 0.0, curve)
    share = 100 * curve.sum(axis=1) / (p.daily_demand * p.days)
    return {"time": (t + 1).tolist(), "time_label": "Day", "series": {"units_served": _band(curve), "units_requested": _band(np.full((1, p.days), float(p.daily_demand)))},
            "headline": {"label": "Demand fulfilled", "value": round(float(share.mean()), 2), "unit": "%"},
            "summary": {"units_requested": p.daily_demand * p.days, "units_served": _stat(curve.sum(axis=1)), "fulfillment_percent": _stat(share)},
            "network": {"nodes": [{"id": k, "label": d["label"], "layer": d["layer"]} for k, d in g.nodes(data=True)],
                        "edges": [{"source": a, "target": b, "added": False} for a, b in g.edges]},
            "units": "service units", "formula": "fulfillment = total served / total requested",
            "explain": ["The network is abstract. It has categories, not systems or agencies.", "Outages are random. The lab does not rank or search for disruptions."]}


Lab = tuple[type[LabParams], Callable[[Any, np.random.Generator], dict], tuple[str, ...], dict[str, Any]]
# slug: (parameters, model, levers varied by sensitivity, example intervention)
MODELS: dict[str, Lab] = {
    "records-processing": (RecordsParams, records_processing, ("search_a_days", "search_b_days", "search_c_days", "review_days"), {"search_b_days": 3}),
    "service-backlog": (BacklogParams, service_backlog, ("daily_capacity", "daily_arrivals", "starting_cases"), {"daily_capacity": 40}),
    "budget-execution": (BudgetParams, budget_execution, ("payment_delay_months", "extra_payment"), {"payment_delay_months": 6}),
    "accessible-channels": (ChannelParams, accessible_channels, ("phone_spare", "in_person_spare", "consent_share", "accessible_share"), {"consent_share": 0.6}),
    "learning-continuity": (LearningParams, learning_continuity, ("online", "printed"), {"printed": 250}),
    "preventive-maintenance": (MaintenanceParams, preventive_maintenance, ("hours_per_day", "work_orders", "hours_each"), {"hours_per_day": 12}),
    "service-network": (NetworkParams, service_network, ("first_day_served", "recovery_per_day", "redundancy"), {"first_day_served": 90}),
}


def parameter_schema(slug: str) -> list[dict[str, Any]]:
    cls, _, levers, _ = MODELS[slug]
    out = []
    for name, f in cls.model_fields.items():
        lo = next((x.ge for x in f.metadata if hasattr(x, "ge")), None)
        hi = next((x.le for x in f.metadata if hasattr(x, "le")), None)
        is_int = f.annotation in (int, "int")
        out.append({"name": name, "title": f.title or name, "type": "integer" if is_int else "number", "default": f.default, "min": lo, "max": hi,
                    "step": 1 if is_int else (0.05 if hi is not None and hi <= 1 else 0.25), "lever": name in levers})
    out.sort(key=lambda x: x["name"] in ("variability", "trials"))
    return out


def run_model(slug: str, params: dict[str, Any], seed: int) -> dict[str, Any]:
    cls, fn, *_ = MODELS[slug]
    p = cls(**params)
    res = fn(p, np.random.default_rng(int(seed)))
    return res | {"model": slug, "model_version": MODEL_VERSION, "seed": int(seed), "mode": "seeded trials" if p.variability else "deterministic", "trials": p.n,
                  "params": p.model_dump(), "synthetic": True, "notice": NOTICE,
                  "percentile_note": "Bands show the 5th to 95th percentile of simulated trials. They are not confidence intervals for real services." if p.n > 1 else None}


def sensitivity(slug: str, params: dict[str, Any], seed: int) -> dict[str, Any]:
    """One lever at a time, a quarter of the current value down and up (at least one step), all else unchanged."""
    cls, *_ = MODELS[slug]
    base = cls(**params).model_dump()
    base["trials"] = min(base["trials"], 100)

    def run(over: dict[str, Any]) -> float | None:
        try:
            v = run_model(slug, base | over, seed)["headline"]["value"]
        except ValueError:
            return None
        return v
    rows = []
    for f in parameter_schema(slug):
        if not f["lever"]:
            continue
        cur = base[f["name"]]
        step = max(f["step"], abs(cur) * 0.25)
        lo, hi = max(f["min"], cur - step), min(f["max"], cur + step)
        if f["type"] == "integer":
            lo, hi = round(lo), round(hi)
        rows.append({"parameter": f["name"], "title": f["title"], "low_setting": round(lo, 3), "high_setting": round(hi, 3), "low_result": run({f["name"]: lo}), "high_result": run({f["name"]: hi})})
    rows.sort(key=lambda r: -abs((r["high_result"] or 0) - (r["low_result"] or 0)))
    return {"model": slug, "seed": seed, "base_result": run({}), "rows": rows, "synthetic": True, "method": "One lever at a time, a quarter of its current value down and up."}


