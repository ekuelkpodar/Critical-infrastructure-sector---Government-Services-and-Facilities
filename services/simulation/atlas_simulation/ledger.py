"""Synthetic fiscal ledger for a fictional grant program. Integer cents throughout; the log is append-only.

The simple identities here (unobligated = authority - obligations; unpaid = obligations - outlays) hold for this
single-period teaching ledger. Real multi-year accounts have opening balances, recoveries and expiring authority.
"""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

SCENARIO_ID = "synthetic:grant-ledger-v1"
NOTICE = "Fictional grant program. No real agency, award or recipient is described."

EntryType = Literal["authority", "obligation", "deobligation", "outlay", "refund", "adjustment", "subaward"]
ACCOUNTS = ("authority", "obligations", "outlays")


class LedgerError(ValueError):
    pass


class Entry(BaseModel):
    entry_id: str = Field(min_length=1, max_length=120)
    entry_type: EntryType
    amount_cents: int = Field(description="Exact cents. Signed only for adjustments.")
    fiscal_year: int = Field(2030, ge=2000, le=2100)
    day: int = Field(0, ge=0, le=3660)
    account: Literal["authority", "obligations", "outlays"] | None = None
    memo: str = Field("", max_length=200)
    corrects: str | None = None

    @model_validator(mode="after")
    def _sign(self) -> Entry:
        if self.entry_type == "adjustment":
            if self.account is None or self.amount_cents == 0:
                raise ValueError("an adjustment needs an account and a non-zero signed amount")
        elif self.amount_cents <= 0:
            raise ValueError("amount must be a positive number of cents; the entry type carries the direction")
        return self


def money(cents: int) -> str:
    sign = "-" if cents < 0 else ""
    return f"{sign}${abs(cents) // 100:,}.{abs(cents) % 100:02d}"


class Ledger:
    def __init__(self) -> None:
        self._entries: dict[str, Entry] = {}

    @staticmethod
    def _apply(b: dict[str, int], e: Entry) -> None:
        a = e.amount_cents
        if e.entry_type == "authority":
            b["authority"] += a
        elif e.entry_type == "obligation":
            b["obligations"] += a
        elif e.entry_type == "deobligation":
            b["obligations"] -= a
        elif e.entry_type == "outlay":
            b["outlays"] += a
        elif e.entry_type == "refund":
            b["outlays"] -= a
        elif e.entry_type == "adjustment":
            b[e.account or ""] += a
        elif e.entry_type == "subaward":
            b["subawards"] += a  # attribution inside the prime award: never new federal dollars

    def append(self, e: Entry) -> bool:
        old = self._entries.get(e.entry_id)
        if old is not None:
            if old == e:
                return False
            raise LedgerError(f"entry {e.entry_id} already exists with different content")
        b = self.balances()
        self._apply(b, e)
        if min(b.values()) < 0:
            raise LedgerError("this entry would make a balance negative")
        if b["obligations"] > b["authority"]:
            raise LedgerError("obligations cannot exceed budget authority in this teaching ledger")
        if b["outlays"] > b["obligations"]:
            raise LedgerError("outlays cannot exceed obligations in this teaching ledger")
        if b["subawards"] > b["obligations"]:
            raise LedgerError("subawards cannot exceed the prime obligation")
        self._entries[e.entry_id] = e
        return True

    def entries(self) -> list[Entry]:
        return list(self._entries.values())

    def balances(self, fiscal_year: int | None = None) -> dict[str, int]:
        b = dict.fromkeys((*ACCOUNTS, "subawards"), 0)
        for e in self._entries.values():
            if fiscal_year is None or e.fiscal_year == fiscal_year:
                self._apply(b, e)
        return b


def share(n: int, d: int) -> float | None:
    return None if d == 0 else round(100 * n / d, 2)


def statement(ledger: Ledger, fiscal_year: int | None = None) -> dict[str, Any]:
    b = ledger.balances(fiscal_year)
    A, O, P = b["authority"], b["obligations"], b["outlays"]
    full = fiscal_year is None or {e.fiscal_year for e in ledger.entries()} <= {fiscal_year}
    reconciles = full and (A - O) + (O - P) + P == A and A >= O >= P >= 0
    trail, run = [], dict.fromkeys((*ACCOUNTS, "subawards"), 0)
    for e in ledger.entries():
        if fiscal_year is not None and e.fiscal_year != fiscal_year:
            continue
        Ledger._apply(run, e)
        trail.append({**e.model_dump(mode="json"), "amount": money(e.amount_cents), "after": dict(run)})
    return {
        "scenario_id": SCENARIO_ID, "synthetic": True, "notice": NOTICE, "unit": "cents", "fiscal_year": fiscal_year,
        "fiscal_years": sorted({e.fiscal_year for e in ledger.entries()}),
        "authority_cents": A, "obligations_cents": O, "outlays_cents": P, "subawards_cents": b["subawards"],
        "unobligated_cents": A - O if full else None, "unpaid_cents": O - P if full else None,
        "percent_obligated": share(O, A), "percent_paid_of_authority": share(P, A), "percent_paid_of_obligations": share(P, O),
        "reconciles": reconciles,
        "diagram": [{"label": "Paid out", "cents": P}, {"label": "Obligated, not yet paid", "cents": O - P}, {"label": "Not obligated", "cents": A - O}] if reconciles else None,
        "views": {
            "grantor": f"The grantor has {money(A)} of authority, has committed {money(O)} and has paid {money(P)}.",
            "recipient": f"The recipient holds an award of {money(O)}. {money(b['subawards'])} of it is passed to a subrecipient, so the recipient keeps responsibility for {money(O)}.",
            "service": f"Payments of {money(P)} are money moved, not services completed. Service results need their own counts.",
        },
        "audit": trail,
        "warnings": ["Obligations and outlays describe the same dollars at two stages. Never add them together.",
                     "A delay or a missing field is not evidence of fraud.",
                     "Real outlays in one year can pay obligations made in an earlier year."]
        + ([] if full else ["This is one year's activity, not a closing balance, so no balance diagram is drawn."]),
    }


PRESET_STEPS: dict[str, Entry] = {
    "payment": Entry(entry_id="synthetic:gl-extra-payment", entry_type="outlay", amount_cents=80_000_00, day=200, memo="Additional payment"),
    "subaward": Entry(entry_id="synthetic:gl-subaward", entry_type="subaward", amount_cents=100_000_00, day=90, memo="Subaward inside the original award"),
    "deobligation": Entry(entry_id="synthetic:gl-deobligation", entry_type="deobligation", amount_cents=50_000_00, day=240, memo="Unneeded commitment released"),
    "adjustment": Entry(entry_id="synthetic:gl-adjustment", entry_type="adjustment", account="outlays", amount_cents=-1_250_25, day=250,
                        memo="Signed correction to a recorded payment", corrects="synthetic:gl-outlay-2"),
    "next_year_payment": Entry(entry_id="synthetic:gl-next-year", entry_type="outlay", amount_cents=60_000_00, day=400, fiscal_year=2031, memo="Payment in the next fiscal year against a prior-year obligation"),
}


def base_ledger() -> Ledger:
    led = Ledger()
    for e in (
        Entry(entry_id="synthetic:gl-authority", entry_type="authority", amount_cents=1_000_000_00, day=0, memo="Budget authority provided"),
        Entry(entry_id="synthetic:gl-obligation", entry_type="obligation", amount_cents=800_000_00, day=30, memo="Grant awarded"),
        Entry(entry_id="synthetic:gl-outlay-1", entry_type="outlay", amount_cents=300_000_00, day=60, memo="First payment"),
        Entry(entry_id="synthetic:gl-outlay-2", entry_type="outlay", amount_cents=220_000_00, day=150, memo="Second payment"),
    ):
        led.append(e)
    return led


def build(steps: list[str]) -> Ledger:
    led = base_ledger()
    for s in steps:
        if s not in PRESET_STEPS:
            raise LedgerError(f"unknown step {s!r}")
        led.append(PRESET_STEPS[s])
    return led
