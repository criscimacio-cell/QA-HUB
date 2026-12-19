"""Practice labs API (Phase 4) and the automation lab, which runs code only through rootless Docker (Q-10)."""

from __future__ import annotations

import json
import sqlite3
import threading
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from app.db import Conn
from app.errors import ApiError
from app.labs import LABS, Lab, LabError, automation
from app.services.runner import Runner, RunnerUnavailable
from app.services.sensitive import scan_text
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1/labs", tags=["labs"])

_run_lock = threading.Lock()  # one container at a time


def _runner(request: Request) -> Runner:
    return request.app.state.runner


def _lab(key: str) -> Lab:
    lab = LABS.get(key)
    if lab is None:
        raise ApiError(404, "not_found", "Lab not found.")
    return lab


def _lab_out(lab: Lab, conn: sqlite3.Connection, full: bool = False) -> dict:
    best = conn.execute(
        "SELECT MAX(score_pct) AS best, COUNT(finished_at) AS done FROM lab_sessions WHERE lab_key = ?",
        (lab.key,),
    ).fetchone()
    out = {
        "key": lab.key,
        "title": lab.title,
        "summary": lab.summary,
        "defect_count": len(lab.defects),
        "best_score_pct": best["best"],
        "completed": best["done"],
        "lesson_keys": list(lab.lesson_keys),
    }
    if full:
        out |= {"objective": lab.objective, "contract": list(lab.contract), "actions": list(lab.actions)}
    return out


@router.get("")
def list_labs(conn: Conn, request: Request) -> dict:
    return {"items": [_lab_out(lab, conn) for lab in LABS.values()], "runner": _runner(request).status()}


@router.get("/runner")
def runner_status(request: Request, fresh: bool = False) -> dict:
    return _runner(request).status(fresh=fresh)


class RunIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: Annotated[str, Field(min_length=1, max_length=20_000)]


@router.get("/automation")
def automation_lab(request: Request) -> dict:
    return {
        "key": "automation",
        "title": "Automation: unit tests for a pricing rule",
        "summary": "Write Python unittest tests. They run against the correct code and four versions with one planted defect each.",
        "spec": automation.SPEC,
        "starter": automation.STARTER,
        "runner": _runner(request).status(),
    }


@router.get("/automation/defects")
def automation_defects() -> dict:
    return {"items": list(automation.DEFECTS)}


@router.post("/automation/run")
async def automation_run(body: RunIn, request: Request) -> dict:
    runner = _runner(request)

    def go() -> dict:
        if not _run_lock.acquire(timeout=1):
            raise ApiError(429, "runner_busy", "Another run is still going. Wait for it to finish.")
        try:
            return runner.run_tests(body.code)
        finally:
            _run_lock.release()

    try:
        return await run_in_threadpool(go)
    except RunnerUnavailable as exc:
        raise ApiError(409, "runner_unavailable", str(exc)) from exc
    except ValueError as exc:
        raise ApiError(422, "code_too_large", str(exc)) from exc


@router.post("/runner/run")
def runner_run() -> None:
    raise ApiError(410, "gone", "Use POST /api/v1/labs/automation/run.")


class StartIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["guided", "independent"] = "guided"
    seed: Annotated[int, Field(ge=1, le=1_000_000)] = 1


def _session_row(conn: sqlite3.Connection, sid: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM lab_sessions WHERE id = ?", (sid,)).fetchone()
    if row is None:
        raise ApiError(404, "not_found", "Lab session not found.")
    return row


def _session_out(conn: sqlite3.Connection, sid: str) -> dict:
    row = _session_row(conn, sid)
    lab = _lab(row["lab_key"])
    state = json.loads(row["state_json"])
    revealed = row["revealed_at"] is not None
    out: dict[str, Any] = {
        "id": row["id"],
        "lab": _lab_out(lab, conn, full=True),
        "mode": row["mode"],
        "seed": row["seed"],
        "started_at": row["started_at"],
        "finished_at": row["finished_at"],
        "view": lab.view(state),
        "findings": json.loads(row["findings_json"]),
        "revealed": revealed,
        "score_pct": row["score_pct"],
        "found_defects": json.loads(row["found_defects_json"]) if row["found_defects_json"] else None,
        # Guided mode shows tasks and hints; the answers (defects) only after the reveal.
        "tasks": [{"text": t.text, "hint": t.hint} for t in lab.tasks] if row["mode"] == "guided" else [],
    }
    if revealed:
        out["defects"] = [d.__dict__ for d in lab.defects]
    return out


@router.get("/{key}")
def read_lab(key: str, conn: Conn) -> dict:
    lab = _lab(key)
    sessions = conn.execute(
        "SELECT id, mode, seed, started_at, finished_at, score_pct FROM lab_sessions WHERE lab_key = ?"
        " ORDER BY started_at DESC LIMIT 20",
        (key,),
    ).fetchall()
    return {**_lab_out(lab, conn, full=True), "sessions": [dict(s) for s in sessions]}


@router.post("/{key}/sessions", status_code=201)
def start(key: str, body: StartIn, conn: Conn) -> dict:
    lab = _lab(key)
    sid = new_id()
    conn.execute(
        "INSERT INTO lab_sessions (id, lab_key, mode, seed, state_json, started_at)"
        " VALUES (?, ?, ?, ?, ?, ?)",
        (sid, key, body.mode, body.seed, json.dumps(lab.initial_state(body.seed)), now_iso()),
    )
    return _session_out(conn, sid)


@router.get("/sessions/{sid}")
def read_session(sid: str, conn: Conn) -> dict:
    return _session_out(conn, sid)


class ActIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Annotated[str, Field(max_length=50)]
    params: dict[str, Any] = Field(default_factory=dict, max_length=20)


@router.post("/sessions/{sid}/act")
def act(sid: str, body: ActIn, conn: Conn) -> dict:
    row = _session_row(conn, sid)
    lab = _lab(row["lab_key"])
    state = json.loads(row["state_json"])
    try:
        result = lab.act(state, body.action, body.params)
    except LabError as exc:
        result = {"error": str(exc)}  # shown to the learner like the simulated system's own message
    conn.execute("UPDATE lab_sessions SET state_json = ? WHERE id = ?", (json.dumps(state), sid))
    return {"result": result, "session": _session_out(conn, sid)}


@router.post("/sessions/{sid}/reset")
def reset(sid: str, conn: Conn) -> dict:
    row = _session_row(conn, sid)
    lab = _lab(row["lab_key"])
    conn.execute(
        "UPDATE lab_sessions SET state_json = ? WHERE id = ?",
        (json.dumps(lab.initial_state(row["seed"])), sid),
    )
    return _session_out(conn, sid)


class FindingIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Annotated[str, Field(min_length=1, max_length=2_000)]


@router.post("/sessions/{sid}/findings", status_code=201)
def add_finding(sid: str, body: FindingIn, conn: Conn) -> dict:
    row = _session_row(conn, sid)
    if scan_text(body.text):
        raise ApiError(
            422,
            "validation_error",
            "Lab findings use fictional data only; this looks like personal data or a secret.",
        )
    findings = json.loads(row["findings_json"])
    if len(findings) >= 50:
        raise ApiError(422, "validation_error", "At most 50 findings per session.")
    findings.append({"id": new_id(), "text": body.text.strip(), "created_at": now_iso()})
    conn.execute("UPDATE lab_sessions SET findings_json = ? WHERE id = ?", (json.dumps(findings), sid))
    return _session_out(conn, sid)


@router.delete("/sessions/{sid}/findings/{fid}")
def delete_finding(sid: str, fid: str, conn: Conn) -> dict:
    row = _session_row(conn, sid)
    findings = [f for f in json.loads(row["findings_json"]) if f["id"] != fid]
    conn.execute("UPDATE lab_sessions SET findings_json = ? WHERE id = ?", (json.dumps(findings), sid))
    return _session_out(conn, sid)


@router.post("/sessions/{sid}/reveal")
def reveal(sid: str, conn: Conn) -> dict:
    _session_row(conn, sid)
    conn.execute(
        "UPDATE lab_sessions SET revealed_at = COALESCE(revealed_at, ?) WHERE id = ?", (now_iso(), sid)
    )
    return _session_out(conn, sid)


class ScoreIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    found: list[Annotated[str, Field(max_length=10)]] = Field(max_length=50)


@router.post("/sessions/{sid}/score")
def score(sid: str, body: ScoreIn, conn: Conn) -> dict:
    """The learner marks which known defects they found. Recorded only after the reveal (AC21)."""
    row = _session_row(conn, sid)
    if row["revealed_at"] is None:
        raise ApiError(409, "not_revealed", "Check your findings against the known defects first.")
    lab = _lab(row["lab_key"])
    ids = {d.id for d in lab.defects}
    found = sorted(set(body.found))
    if not set(found) <= ids:
        raise ApiError(
            422, "validation_error", "Unknown defect id.", [{"field": "found", "issue": "unknown id"}]
        )
    pct = len(found) * 100 // len(ids)
    conn.execute(
        "UPDATE lab_sessions SET found_defects_json = ?, score_pct = ?, finished_at = ? WHERE id = ?",
        (json.dumps(found), pct, now_iso(), sid),
    )
    return _session_out(conn, sid)
