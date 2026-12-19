"""Eligibility API lab: a simulated REST API. No network: requests are handled in Python."""

from __future__ import annotations

import re
from datetime import date, timedelta

from app.labs.base import Defect, Lab, LabError, Task, name_for

TODAY = date(2026, 1, 15)  # fixed "today" so results never depend on the real date
TOKENS = {"demo-token-clinic-a": "A", "demo-token-clinic-b": "B"}
_PATH = re.compile(r"^/members/([A-Za-z0-9-]{1,20})/eligibility$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _members(seed: int) -> dict:
    return {
        "M-0001": {"name": name_for(seed, 0), "clinic": "A", "start": "2025-01-01", "end": "2026-12-31"},
        "M-0002": {"name": name_for(seed, 1), "clinic": "A", "start": "2025-01-01", "end": "2026-01-14"},
        "M-0003": {"name": name_for(seed, 2), "clinic": "B", "start": "2025-06-01", "end": "2026-12-31"},
    }


def _initial(seed: int) -> dict:
    return {"seed": seed, "members": _members(seed), "log": []}


def _respond(state: dict, method: str, path: str, query: dict, token: str) -> tuple[int, dict]:
    if token not in TOKENS:
        return 401, {"error": "unauthorized", "message": "Missing or invalid token."}
    m = _PATH.match(path)
    if not m:
        return 404, {"error": "not_found", "message": "No such endpoint."}
    if method != "GET":
        return 405, {"error": "method_not_allowed", "message": "Only GET is allowed."}
    member = state["members"].get(m.group(1))
    if member is None:
        # DEFECT A2: unknown member crashes (500) and leaks an internal error name; contract says 404.
        return 500, {"error": "NullReferenceException at EligibilityService.Lookup(line 88)"}
    if member["clinic"] != TOKENS[token]:
        pass  # DEFECT A4: no clinic check (IDOR); contract says 403.
    raw = (query.get("date") or "").strip()
    if not raw:
        raw = TODAY.isoformat()  # DEFECT A3: missing date silently uses today; contract says 400.
    if not _DATE.match(raw):
        return 400, {"error": "bad_request", "message": "date must be YYYY-MM-DD."}
    try:
        when = date.fromisoformat(raw)
    except ValueError:
        return 400, {"error": "bad_request", "message": "date is not a real date."}
    start, end = date.fromisoformat(member["start"]), date.fromisoformat(member["end"])
    # DEFECT A1: off-by-one, coverage treated as lasting one day past its end date.
    eligible = start <= when <= end + timedelta(days=1)
    return 200, {
        "member_id": m.group(1),
        "name": member["name"],
        "date": raw,
        "eligible": eligible,
        "coverage_end": member["end"],
    }


def _act(state: dict, action: str, params: dict) -> dict:
    if action != "request":
        raise LabError("This lab only has the action 'request'.")
    method = str(params.get("method", "GET")).upper()[:10]
    path = str(params.get("path", ""))[:200]
    query = params.get("query") or {}
    if not isinstance(query, dict):
        raise LabError("query must be an object of name → value.")
    query = {str(k)[:50]: str(v)[:100] for k, v in list(query.items())[:10]}
    token = str(params.get("token", ""))[:100]
    status, body = _respond(state, method, path, query, token)
    entry = {
        "method": method,
        "path": path,
        "query": query,
        "token_used": bool(token),
        "status": status,
        "body": body,
    }
    state["log"] = (state["log"] + [entry])[-50:]
    return {"status": status, "body": body}


def _view(state: dict) -> dict:
    return {
        "tokens": [
            {"token": "demo-token-clinic-a", "who": "Clerk at clinic A"},
            {"token": "demo-token-clinic-b", "who": "Clerk at clinic B"},
        ],
        "members": [
            {"id": k, "clinic": v["clinic"], "coverage": f"{v['start']} to {v['end']}"}
            for k, v in state["members"].items()
        ],
        "today": TODAY.isoformat(),
        "request_log": state["log"],
    }


API_LAB = Lab(
    key="eligibility-api",
    title="Eligibility API",
    summary="A simulated member eligibility API. Send requests and compare responses with the contract.",
    objective="Find every response that differs from the API contract. Note the exact request for each.",
    lesson_keys=("api.what-is-an-api", "manual.boundary-values"),
    contract=(
        "C1: GET /members/{id}/eligibility?date=YYYY-MM-DD returns 200 with eligible = true only if "
        "coverage start ≤ date ≤ coverage end (both days included).",
        "C2: Missing or badly formatted date → 400.",
        "C3: Missing or unknown token → 401.",
        "C4: A clerk may only read members of their own clinic; other clinics → 403.",
        "C5: Unknown member → 404. Errors never show internal details.",
        "C6: Methods other than GET → 405.",
    ),
    tasks=(
        Task(
            "Ask for M-0001 on 2026-01-15 with the clinic A token.",
            "This is the happy path: note status and body.",
        ),
        Task(
            "Ask for M-0002 on its coverage end date, then on the day after.",
            "C1: is the day after still covered?",
        ),
        Task("Ask for M-9999.", "Compare the status code with C5, and read the body."),
        Task("Leave out the date.", "C2 says what a missing date should give."),
        Task("Ask for M-0003 with the clinic A token.", "M-0003 belongs to clinic B. Check C4."),
        Task(
            "Send the request with no token, and with POST.", "Not every error is a defect: check C3 and C6."
        ),
    ),
    defects=(
        Defect(
            "A1",
            "Coverage counted one day past the end date",
            "S1",
            "C1",
            "GET /members/M-0002/eligibility?date=2026-01-15 (coverage ended 2026-01-14).",
            "The API returns eligible: true the day after coverage ended. Claims could be paid for an "
            "ineligible member: wrong money decision, S1 suggested.",
        ),
        Defect(
            "A2",
            "Unknown member returns 500 with internal error details",
            "S2",
            "C5",
            "GET /members/M-9999/eligibility?date=2026-01-15.",
            "The contract says 404. The 500 body also leaks a class name and line number, "
            "which helps attackers.",
        ),
        Defect(
            "A3",
            "Missing date returns 200 instead of 400",
            "S3",
            "C2",
            "GET /members/M-0001/eligibility with no date.",
            "The API silently uses today's date. Callers that forget the date get an answer for the wrong day.",
        ),
        Defect(
            "A4",
            "Clerk can read another clinic's member (IDOR)",
            "S1",
            "C4",
            "GET /members/M-0003/eligibility?date=2026-01-15 with demo-token-clinic-a.",
            "Changing the ID in the URL exposes another clinic's member: broken access control, S1 suggested.",
        ),
    ),
    initial_state=_initial,
    act=_act,
    view=_view,
    actions=("request",),
)
