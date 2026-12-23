"""Scoring for the private self-assessment. Pure functions: nothing here stores or logs responses.

Zero is a real score (confirmed absence). Unknown, unanswered and not applicable are separate states and never
enter an average. Coverage = scored questions / applicable questions, where applicable excludes not applicable.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

STATES = ("scored", "unknown", "not_applicable")
TARGET = 3
REVIEW_DAYS = (30, 90, 365)


def level_names(template: dict[str, Any]) -> list[str]:
    return [row.split("::")[1].strip() for row in template.get("scale") or []]


def score(template: dict[str, Any], responses: dict[str, dict[str, Any]], today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    names = level_names(template)
    out, actions = [], []
    totals = dict.fromkeys(("questions", "scored", "unknown", "unanswered", "not_applicable", "evidence_confirmed"), 0)
    for d in template["domains"]:
        n = dict.fromkeys(("scored", "unknown", "unanswered", "not_applicable"), 0)
        levels: list[int] = []
        for p in d["practices"]:
            r = responses.get(p["key"])
            state = "unanswered" if not r else r.get("state", "scored")
            n[state] += 1
            if state == "scored" and r:
                lvl = int(r["level"])
                levels.append(lvl)
                totals["evidence_confirmed"] += bool(r.get("evidence_checked"))
                if lvl < TARGET:
                    horizon = 30 if lvl == 0 else 90 if lvl == 1 else 365
                    actions.append(_action(d, p, lvl, horizon, f"Rated {lvl} ({names[lvl]}).", today))
            elif state == "unknown":
                actions.append(_action(d, p, None, 30, "Marked unknown: find out before scoring.", today))
        applicable = len(d["practices"]) - n["not_applicable"]
        mean = round(sum(levels) / len(levels), 2) if levels else None
        out.append({"key": d["key"], "name": d["name"], "weight": d.get("weight", 1), "mean": mean, "level_name": names[round(mean)] if mean is not None else None,
                    "questions": len(d["practices"]), "applicable": applicable, "coverage": f"{len(levels)} of {applicable}", "read_more": d.get("read_more"), **n})
        totals["questions"] += len(d["practices"])
        for k, v in n.items():
            totals[k] += v
    usable = [d for d in out if d["mean"] is not None]
    weight = sum(d["weight"] for d in usable)
    applicable = totals["questions"] - totals["not_applicable"]
    actions.sort(key=lambda a: (a["horizon_days"], a["level"] if a["level"] is not None else -1, a["domain"]))
    return {
        "domains": out, "overall": round(sum(d["mean"] * d["weight"] for d in usable) / weight, 2) if weight else None,
        "coverage": {**totals, "applicable": applicable, "percent": round(100 * totals["scored"] / applicable) if applicable else None},
        "plan": {str(h): [a for a in actions if a["horizon_days"] == h] for h in REVIEW_DAYS},
        "target_level": TARGET, "levels": names,
        "method": "Each domain is the simple mean of its scored answers. The overall figure is the weighted mean of scored domains; every weight is shown. Unscored domains are left out, not counted as zero.",
        "disclaimer": template.get("disclaimer"),
    }


def _action(d: dict, p: dict, lvl: int | None, horizon: int, why: str, today: date) -> dict:
    return {"domain": d["name"], "domain_key": d["key"], "practice_key": p["key"], "practice": p["text"], "level": lvl, "why": why, "horizon_days": horizon,
            "role": p.get("role"), "success_measure": p.get("success_measure"), "evidence": p.get("evidence"),
            "review_date": (today + timedelta(days=horizon)).isoformat()}
