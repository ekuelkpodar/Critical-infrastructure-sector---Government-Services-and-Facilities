"""Synthetic public records journey for the fictional Cedar County.

An append-only, typed event log is the single source for every view. Days are elapsed simulation days and are
deliberately separate from any statutory response time, which varies by jurisdiction.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

SCENARIO_ID = "synthetic:cedar-county-records-v1"
REQUEST_ID = "synthetic:cedar-request-001"
EPOCH = datetime(2030, 1, 7, tzinfo=UTC)  # an arbitrary fictional Monday
EVIDENCE_VERSION = "cedar-fixture-1"
NOTICE = "Cedar County is fictional. This is a teaching example, not a request form, and its day counts are not legal deadlines."

EventType = Literal["received", "acknowledged", "scope_clarified", "assigned", "search_started", "search_completed", "review_started",
                    "review_completed", "response_prepared", "delivered", "closed", "correction_opened", "correction_delivered", "correction_closed"]

# Request status after each event, and the statuses from which the event is allowed.
TRANSITIONS: dict[str, tuple[tuple[str | None, ...], str]] = {
    "received": ((None,), "received"),
    "acknowledged": (("received",), "acknowledged"),
    "scope_clarified": (("acknowledged",), "scoped"),
    "assigned": (("acknowledged", "scoped"), "assigned"),
    "search_started": (("assigned", "searching"), "searching"),
    "search_completed": (("searching",), "searching"),
    "review_started": (("searching",), "in_review"),
    "review_completed": (("in_review",), "reviewed"),
    "response_prepared": (("reviewed",), "prepared"),
    "delivered": (("prepared",), "delivered"),
    "closed": (("delivered",), "closed"),
    "correction_opened": (("closed",), "correcting"),
    "correction_delivered": (("correcting",), "corrected"),
    "correction_closed": (("corrected",), "closed"),
}


class Event(BaseModel):
    scenario_id: str
    event_id: str = Field(min_length=1, max_length=120)
    request_id: str
    sequence: int = Field(ge=0)
    parent_task: str | None = None
    event_type: EventType
    effective_time: datetime
    recorded_time: datetime
    timezone: str = "UTC"
    role_category: str
    status: str
    evidence_version: str = EVIDENCE_VERSION
    correction_of: str | None = None
    document_refs: list[str] = Field(default_factory=list)
    unique_documents: int | None = None

    @model_validator(mode="after")
    def _times(self) -> Event:
        if self.effective_time.tzinfo is None or self.recorded_time.tzinfo is None:
            raise ValueError("event times must carry a timezone")
        if self.recorded_time < self.effective_time:
            raise ValueError("an event cannot be recorded before it takes effect")
        if self.event_type.startswith("search_") and not self.parent_task:
            raise ValueError("search events must name their task")
        if self.event_type.startswith("correction_") and not self.correction_of:
            raise ValueError("a correction must reference the event it corrects")
        return self


class ConflictingEvent(ValueError):
    pass


class InvalidTransition(ValueError):
    pass


class EventLog:
    """Append-only log. Identical repeats are ignored; the same id with a different payload is rejected."""

    def __init__(self) -> None:
        self._events: dict[str, Event] = {}

    def append(self, event: Event) -> bool:
        old = self._events.get(event.event_id)
        if old is not None:
            if old == event:
                return False
            raise ConflictingEvent(f"event {event.event_id} already exists with a different payload")
        self._events[event.event_id] = event
        return True

    def ordered(self) -> list[Event]:
        # Effective time first, then the declared sequence, then the id: the order never depends on arrival.
        return sorted(self._events.values(), key=lambda e: (e.effective_time, e.sequence, e.event_id))

    def replay(self) -> dict[str, Any]:
        status: str | None = None
        open_tasks: set[str] = set()
        done: set[str] = set()
        refs: list[str] = []
        c = {"requests": 0, "tasks_opened": 0, "tasks_completed": 0, "references_returned": 0, "unique_documents": 0, "responses": 0,
             "closed_cases": 0, "corrections": 0}
        history = []
        for e in self.ordered():
            allowed, after = TRANSITIONS[e.event_type]
            if status not in allowed:
                raise InvalidTransition(f"{e.event_type} is not allowed while the request is {status or 'not received'}")
            if e.event_type == "received":
                c["requests"] += 1
            elif e.event_type == "search_started":
                if e.parent_task in open_tasks | done:
                    raise InvalidTransition(f"task {e.parent_task} was already started")
                open_tasks.add(e.parent_task or "")
                c["tasks_opened"] += 1
            elif e.event_type == "search_completed":
                if e.parent_task not in open_tasks:
                    raise InvalidTransition(f"task {e.parent_task} is not open")
                open_tasks.discard(e.parent_task or "")
                done.add(e.parent_task or "")
                refs.extend(e.document_refs)
                c["tasks_completed"] += 1
                c["references_returned"] = len(refs)
                c["unique_documents"] = len(set(refs))
            elif e.event_type == "review_started" and open_tasks:
                raise InvalidTransition("review cannot start while a search is open")
            elif e.event_type == "delivered":
                c["responses"] += 1
            elif e.event_type == "closed":
                c["closed_cases"] = 1
            elif e.event_type == "correction_opened":
                c["corrections"] += 1
            status = after
            history.append({"event_id": e.event_id, "status": status, "counters": dict(c)})
        return {"status": status, "counters": c, "history": history}


class JourneyParams(BaseModel):
    search_days: tuple[int, int, int] = (2, 4, 3)
    review_days: int = Field(2, ge=0, le=60)
    assignment_day: int = Field(1, ge=0, le=30)
    correction: bool = False

    @model_validator(mode="after")
    def _bounds(self) -> JourneyParams:
        if any(d < 1 or d > 60 for d in self.search_days):
            raise ValueError("each search must take between 1 and 60 simulated days")
        return self


TASKS = [
    {"id": "synthetic:task-finance", "office": "Finance office", "refs": ["doc-1", "doc-2", "doc-3", "doc-4"]},
    {"id": "synthetic:task-clerk", "office": "Clerk's office", "refs": ["doc-4", "doc-5", "doc-6"]},
    {"id": "synthetic:task-archive", "office": "Records center", "refs": ["doc-6", "doc-7"]},
]

TEXT: dict[str, dict[str, Any]] = {
    "received": dict(title="Request received", role="Resident and records officer", resident="Your request for the published annual budget summary has arrived.",
                     administrator="Log the request once, with a reference number. The log is itself a record.", records=["Request log entry"], check="Is this a new request or a duplicate?"),
    "acknowledged": dict(title="Receipt acknowledged", role="Records officer", resident="You get a reference number and a plain-language note on what happens next.",
                         administrator="Send the acknowledgment in the channel the resident chose.", records=["Acknowledgment"], check="Was an accessible format offered?"),
    "scope_clarified": dict(title="Scope clarified", role="Records officer", resident="The office confirms that you want the adopted summary, not every draft.",
                            administrator="Record the agreed scope. A clear scope prevents unnecessary searches.", records=["Scope note"], check="Does the scope match what the resident asked for?"),
    "assigned": dict(title="Work assigned", role="Records officer", resident="Three offices may hold part of the answer, so your one request becomes three internal tasks.",
                     administrator="Open one task per office. Tasks are internal work, not new requests.", records=["Assignment record"], check="Does every task point back to the same request?"),
    "search_started": dict(title="Search started", role="Office records staff", resident="An office starts looking. The three searches run at the same time.",
                           administrator="Searches run in parallel, so elapsed time follows the longest one.", records=["Search task"], check="Is the search limited to the agreed scope?"),
    "search_completed": dict(title="Search completed", role="Office records staff", resident="This office has finished looking and returned what it found.",
                             administrator="Record the references returned. Keep duplicates visible until they are reconciled.", records=["Search result"], check="Were references compared with those already found?"),
    "review_started": dict(title="Review started", role="Review staff", resident="Staff check the documents together before anything is released.",
                           administrator="Review waits for every search. Remove duplicate references and apply the jurisdiction's own rules.", records=["Review worksheet"], check="Are all searches closed?"),
    "review_completed": dict(title="Review completed", role="Review staff", resident="The check is finished.", administrator="Record the decision and the reason for it.",
                             records=["Review decision"], check="Did someone other than the searcher check the result?"),
    "response_prepared": dict(title="Accessible response prepared", role="Accessibility coordinator", resident="The documents are put into a format you can use.",
                              administrator="Check headings, tables, reading order and text alternatives before delivery.", records=["Accessible copy"], check="Does the copy work with a screen reader?"),
    "delivered": dict(title="Response delivered", role="Records officer", resident="You receive one response that contains seven documents.",
                      administrator="One response answers one request, however many tasks or documents were involved.", records=["Response letter"], check="Did it reach the resident in the chosen format?"),
    "closed": dict(title="Request closed", role="Records officer", resident="The request is closed, with a note on how to ask for a correction.",
                   administrator="Close the request once. Keep the log under the records schedule.", records=["Closure note"], check="Do counts of requests, responses and closures agree?"),
    "correction_opened": dict(title="Correction opened", role="Records officer", resident="One page was hard to read, so a correction starts.",
                              administrator="Append a correction that points to the original delivery. Never overwrite history.", records=["Correction notice"], check="Is the original event still visible?"),
    "correction_delivered": dict(title="Corrected copy delivered", role="Accessibility coordinator", resident="You receive a readable replacement.",
                                 administrator="The replacement changes the response, not the number of requests.", records=["Corrected accessible copy"], check="Was the corrected page tested?"),
    "correction_closed": dict(title="Correction closed", role="Records officer", resident="The correction is complete.",
                              administrator="The request returns to closed. It is still one request.", records=["Correction closure"], check="Was the lesson shared with the office?"),
}


def build(params: JourneyParams | None = None) -> EventLog:
    p = params or JourneyParams()
    log = EventLog()
    seq = 0

    def add(kind: str, day: int, *, task: str | None = None, refs: list[str] | None = None, suffix: str = "", correction_of: str | None = None) -> None:
        nonlocal seq
        t = EPOCH + timedelta(days=day)
        log.append(Event(scenario_id=SCENARIO_ID, event_id=f"{REQUEST_ID}:{kind}{suffix}", request_id=REQUEST_ID, sequence=seq, parent_task=task,
                         event_type=kind, effective_time=t, recorded_time=t, role_category=TEXT[kind]["role"], status=TRANSITIONS[kind][1],
                         document_refs=refs or [], correction_of=correction_of))
        seq += 1

    for k in ("received", "acknowledged", "scope_clarified"):
        add(k, 0)
    a = p.assignment_day
    add("assigned", a)
    for i, t in enumerate(TASKS):
        add("search_started", a, task=t["id"], suffix=f":{i + 1}")
    for i, t in enumerate(TASKS):
        add("search_completed", a + p.search_days[i], task=t["id"], refs=t["refs"], suffix=f":{i + 1}")
    start = a + max(p.search_days)
    add("review_started", start)
    end = start + p.review_days
    for k in ("review_completed", "response_prepared", "delivered", "closed"):
        add(k, end)
    if p.correction:
        delivered = f"{REQUEST_ID}:delivered"
        add("correction_opened", end + 2, correction_of=delivered)
        add("correction_delivered", end + 3, correction_of=delivered)
        add("correction_closed", end + 3, correction_of=delivered)
    return log


def journey(params: JourneyParams | None = None) -> dict[str, Any]:
    p = params or JourneyParams()
    log = build(p)
    state = log.replay()
    counters = {h["event_id"]: h for h in state["history"]}
    office = {t["id"]: t["office"] for t in TASKS}
    events, prev = [], None
    for e in log.ordered():
        txt = TEXT[e.event_type]
        after = counters[e.event_id]["counters"]
        changed = {k: v for k, v in after.items() if prev is None and v or prev is not None and v != prev[k]}
        prev = after
        events.append({**e.model_dump(mode="json"), "day": (e.effective_time - EPOCH).days, "title": txt["title"] + (f": {office[e.parent_task]}" if e.parent_task else ""),
                       "resident_text": txt["resident"], "administrator_text": txt["administrator"], "records_created": txt["records"], "quality_check": txt["check"],
                       "flow": "parallel" if e.parent_task else "sequential", "counters": after, "changed": changed})
    a, longest = p.assignment_day, max(p.search_days)
    delivery = a + longest + p.review_days
    crit = [i for i, d in enumerate(p.search_days) if d == longest]
    lanes = [{"id": t["id"], "office": t["office"], "start": a, "end": a + p.search_days[i], "days": p.search_days[i], "references": len(t["refs"]),
              "slack": longest - p.search_days[i], "critical": i in crit} for i, t in enumerate(TASKS)]
    names = " and ".join(TASKS[i]["office"] for i in crit)
    all_refs = [r for t in TASKS for r in t["refs"]]
    dupes = sorted({r for r in all_refs if all_refs.count(r) > 1})
    return {
        "scenario_id": SCENARIO_ID, "synthetic": True, "notice": NOTICE, "evidence_version": EVIDENCE_VERSION, "params": p.model_dump(mode="json"),
        "events": events, "lanes": lanes, "summary": {
            "delivery_day": delivery, "elapsed_search_days": longest, "search_task_days": sum(p.search_days), "review_days": p.review_days,
            "references_returned": len(all_refs), "duplicate_references": len(all_refs) - len(set(all_refs)), "unique_documents": len(set(all_refs)),
            "duplicated": dupes, "final_status": state["status"], **{k: state["counters"][k] for k in ("requests", "responses", "closed_cases", "corrections")}},
        "explanation": [
            f"Delivery day = assignment day {a} + longest search {longest} + review {p.review_days} = day {delivery}.",
            f"The {names} search is the longest, so it sets the pace. Shortening a search that already has slack does not change delivery.",
            f"The searches overlap, so {sum(p.search_days)} task-days of effort fit inside {longest} elapsed days.",
            f"The offices returned {len(all_refs)} references. {len(all_refs) - len(set(all_refs))} repeat a document already counted, leaving {len(set(all_refs))} unique documents.",
        ],
    }
