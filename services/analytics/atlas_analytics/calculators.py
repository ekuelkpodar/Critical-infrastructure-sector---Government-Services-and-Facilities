"""Public-value calculators. Pure functions with explicit units; an undefined result is None, never zero."""
from __future__ import annotations

import math
from collections.abc import Callable
from typing import Any

from pydantic import BaseModel, Field, model_validator


class FtePerThousand(BaseModel):
    fte: float = Field(250, ge=0, le=1e9, title="Full-time equivalents (FTE)")
    residents: float = Field(50_000, ge=0, le=1e10, title="Residents served")
    measure: str = Field("fte", pattern="^(fte|headcount)$", title="Workforce measure")


class CostPerCompletion(BaseModel):
    cost: float = Field(48_000, ge=0, le=1e12, title="Cost in the period (USD)")
    completions: int = Field(1_200, ge=0, le=10**9, title="Completed requests in the same period")


class Backlog(BaseModel):
    beginning: int = Field(120, ge=0, le=10**9, title="Beginning backlog")
    accepted: int = Field(140, ge=0, le=10**9, title="Accepted requests")
    reopened: int = Field(0, ge=0, le=10**9, title="Reopened cases")
    closures: int = Field(100, ge=0, le=10**9, title="Closures")
    removals: int = Field(0, ge=0, le=10**9, title="Valid removals")


class CombinedRate(BaseModel):
    completed_a: int = Field(90, ge=0, title="Office A completed")
    total_a: int = Field(100, ge=0, title="Office A total")
    completed_b: int = Field(5, ge=0, title="Office B completed")
    total_b: int = Field(10, ge=0, title="Office B total")

    @model_validator(mode="after")
    def _within(self) -> CombinedRate:
        if self.completed_a > self.total_a or self.completed_b > self.total_b:
            raise ValueError("completed cannot exceed total")
        return self


class EnergyUse(BaseModel):
    electricity_kwh: float = Field(500_000, ge=0, title="Electricity (kWh per year)")
    gas_therms: float = Field(8_000, ge=0, title="Natural gas (therms per year)")
    floor_area_sqft: float = Field(50_000, ge=0, title="Floor area covered by the same meters (sq ft)")
    months_covered: int = Field(12, ge=1, le=12, title="Months covered")


class CompletionTimes(BaseModel):
    days: list[float] = Field(default=[2, 3, 3, 4, 5, 6, 8, 9, 14, 30], max_length=5000, title="Closed-case durations (days)")
    still_open: int = Field(5, ge=0, le=10**9, title="Cases still open")

    @model_validator(mode="after")
    def _finite(self) -> CompletionTimes:
        if any(not math.isfinite(d) or d < 0 for d in self.days):
            raise ValueError("durations must be finite and not negative")
        return self


def _r(value: float | None, unit: str, equation: str, note: str, **extra: Any) -> dict:
    return {"value": value, "unit": unit, "equation": equation, "note": note, "undefined": value is None, **extra}


def fte_per_thousand(p: FtePerThousand) -> dict:
    if p.measure != "fte":
        return _r(None, "FTE per 1,000 residents", "FTE / residents x 1,000", "Blocked: headcount counts people, FTE counts hours worked. Use FTE.")
    if p.residents == 0:
        return _r(None, "FTE per 1,000 residents", "FTE / residents x 1,000", "Undefined: there is no population to divide by.")
    return _r(round(p.fte / p.residents * 1000, 4), "FTE per 1,000 residents", f"{p.fte:g} / {p.residents:g} x 1,000", "The staff and the residents must cover the same area and date.")


def cost_per_completion(p: CostPerCompletion) -> dict:
    if p.completions == 0:
        return _r(None, "USD per completion", "cost / completions", "Undefined: nothing was completed in the period.")
    return _r(round(p.cost / p.completions, 2), "USD per completion", f"${p.cost:,.2f} / {p.completions:,}", "State which overhead is included. A lower cost is not proof of a better service.")


def backlog(p: Backlog) -> dict:
    end = p.beginning + p.accepted + p.reopened - p.closures - p.removals
    eq = f"{p.beginning} + {p.accepted} + {p.reopened} - {p.closures} - {p.removals}"
    if end < 0:
        return _r(None, "cases", eq, "Inconsistent: more cases left than were available. Check for double-counted closures.")
    return _r(end, "cases", eq, "Transfers inside one reporting entity cancel out and are not accepted requests or closures.")


def combined_rate(p: CombinedRate) -> dict:
    n, d = p.completed_a + p.completed_b, p.total_a + p.total_b
    if d == 0:
        return _r(None, "percent", "sum of completed / sum of totals", "Undefined: there are no cases.")
    rates = [c / t for c, t in ((p.completed_a, p.total_a), (p.completed_b, p.total_b)) if t]
    return _r(round(100 * n / d, 2), "percent", f"({p.completed_a} + {p.completed_b}) / ({p.total_a} + {p.total_b}) = {n} / {d}",
              "Combine counts, not percentages.", unweighted_mean=round(100 * sum(rates) / len(rates), 2), numerator=n, denominator=d)


KBTU_PER_KWH, KBTU_PER_THERM = 3.412, 100.0


def energy_use_intensity(p: EnergyUse) -> dict:
    eq = "(kWh x 3.412 + therms x 100) / floor area"
    if p.floor_area_sqft == 0:
        return _r(None, "kBtu per sq ft per year", eq, "Undefined: enter the floor area served by the meters. A count of buildings is not a floor area.")
    if p.months_covered != 12:
        return _r(None, "kBtu per sq ft per year", eq, "Blocked: a full 12 months is needed because energy use is seasonal.")
    return _r(round((p.electricity_kwh * KBTU_PER_KWH + p.gas_therms * KBTU_PER_THERM) / p.floor_area_sqft, 2), "kBtu per sq ft per year", eq,
              "Site energy. Meters and floor area must describe the same space and period.")


def quantile(values: list[float], q: float) -> float | None:
    """Linear interpolation between order statistics (Hyndman-Fan type 7)."""
    if not values:
        return None
    v = sorted(values)
    h = (len(v) - 1) * q
    lo, hi = math.floor(h), math.ceil(h)
    return v[lo] + (v[hi] - v[lo]) * (h - lo)


def completion_times(p: CompletionTimes) -> dict:
    n = len(p.days)
    total = n + p.still_open
    med, p90 = quantile(p.days, 0.5), quantile(p.days, 0.9)
    return _r(None if med is None else round(med, 2), "days (median)", "median and 90th percentile of closed cases",
              "Closed cases only. Cases still open are not included and may take longer.", p90=None if p90 is None else round(p90, 2), sample_size=n,
              method="Linear interpolation (type 7)", share_open=None if total == 0 else round(100 * p.still_open / total, 2))


CALCULATORS: dict[str, tuple[str, type[BaseModel], Callable[[Any], dict]]] = {
    "fte-per-1000": ("FTE per 1,000 residents", FtePerThousand, fte_per_thousand),
    "cost-per-completion": ("Cost per completed request", CostPerCompletion, cost_per_completion),
    "backlog": ("Ending backlog", Backlog, backlog),
    "combined-rate": ("Combined completion rate", CombinedRate, combined_rate),
    "energy-use-intensity": ("Building energy use intensity", EnergyUse, energy_use_intensity),
    "completion-times": ("Median and 90th-percentile completion time", CompletionTimes, completion_times),
}


def comparison_guard(a: dict, b: dict) -> list[str]:
    """Reasons two observation groups must not be compared. An empty list means the comparison is allowed."""
    reasons = []
    if a["unit"] != b["unit"]:
        reasons.append(f"Different units: {a['unit']} and {b['unit']}.")
    if a["period_type"] != b["period_type"]:
        reasons.append(f"Different kinds of year: {a['period_type'].replace('_', ' ')} and {b['period_type'].replace('_', ' ')}.")
    elif a["period"] != b["period"] and a["metric"] != b["metric"]:
        reasons.append(f"Different measures from different periods: {a['period']} and {b['period']}.")
    if a.get("universe") and b.get("universe") and a["universe"] != b["universe"]:
        reasons.append("Different reporting universes: the two measures do not count the same things.")
    if a.get("level") and b.get("level") and a["level"] != b["level"]:
        reasons.append(f"Different geographic levels: {a['level']} and {b['level']}.")
    return reasons
