"""Ticket Studio: draft (template or AI), save with history, render, export (FR-004–006)."""

from __future__ import annotations

import json
import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field

from app.ai.adapter import AiError, ai_settings_from, generate, untrusted_block
from app.ai.guards import guard_fields
from app.api.common import get_template, sensitive_conflict
from app.db import Conn
from app.errors import ApiError, error_body
from app.services import exports
from app.services.sensitive import scan_fields
from app.services.ticket_check import as_dicts, check_ticket
from app.services.ticket_engine import NOT_PROVIDED, PROPOSED, finalize, render, to_sentence_case
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1", tags=["tickets"])
Text = Annotated[str, Field(max_length=20_000)]
Severity = Literal["S1", "S2", "S3", "S4"]


class DraftIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template_id: str
    fields: dict[str, Text] = {}
    confirmed_fields: list[str] = []


class AiDraftIn(DraftIn):
    observation: Annotated[str, Field(min_length=1, max_length=20_000)]


class SaveIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template_id: str
    body: dict[str, Text]
    source: Literal["manual", "template", "ai"] = "manual"
    severity_suggested: Severity | None = None
    ai_model: str | None = None
    ai_prompt_hash: str | None = None
    acknowledge_sensitive: bool = False


class VersionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    body: dict[str, Text]
    source: Literal["manual", "template", "ai"] = "manual"
    ai_model: str | None = None
    ai_prompt_hash: str | None = None
    acknowledge_sensitive: bool = False


class StatusIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["draft", "final", "archived"]


class ScanIn(BaseModel):
    fields: dict[str, Text]


def _template_draft(conn: sqlite3.Connection, body: DraftIn) -> dict:
    tpl = get_template(conn, body.template_id)
    result, missing = finalize(tpl["fields"], dict(body.fields), set(body.confirmed_fields))
    return {
        "body": result,
        "missing_fields": missing,
        "source": "template",
        "assumptions": [],
        "questions": [],
        "severity_suggested": None,
        "notes": [],
    }


def _with_notes_as_issue(body: AiDraftIn, tpl: dict) -> DraftIn:
    """Without AI, the user's own notes fill an empty 'issue' field word for word (nothing invented)."""
    fields = dict(body.fields)
    if any(f["key"] == "issue" for f in tpl["fields"]) and not fields.get("issue", "").strip():
        fields["issue"] = body.observation.strip()
    return DraftIn(template_id=body.template_id, fields=fields, confirmed_fields=body.confirmed_fields)


@router.post("/sensitive/scan")
def scan(body: ScanIn) -> dict:
    return {"matches": [m.__dict__ for m in scan_fields(body.fields)]}


class CheckIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template_id: str
    body: dict[str, Text]
    # Given for unsaved drafts (as in /tickets/draft): an expected result not listed here is a
    # proposal. Omitted for saved tickets, whose body already says "Proposed:" where it applies.
    confirmed_fields: list[str] | None = None


@router.post("/tickets/check")
def check(body: CheckIn, request: Request, conn: Conn) -> dict:
    """Self-check a draft or saved ticket against the Academy's ticket-writing rules. No AI."""
    tpl = get_template(conn, body.template_id, include_deleted=True)
    lessons = request.app.state.content.lessons
    values = dict(body.body)
    exp = values.get("expected_result", "").strip()
    if (
        body.confirmed_fields is not None
        and exp
        and exp != NOT_PROVIDED
        and "expected_result" not in body.confirmed_fields
        and not exp.startswith(PROPOSED)
    ):
        values["expected_result"] = PROPOSED + exp
    checks = as_dicts(check_ticket(tpl["ticket_type"], tpl["fields"], values))
    for c in checks:
        lesson = lessons.get(c["lesson_key"]) if c["lesson_key"] else None
        c["lesson_title"] = lesson.title if lesson else None
        if lesson is None:
            c["lesson_key"] = None
    return {
        "checks": checks,
        "counts": {lvl: sum(c["level"] == lvl for c in checks) for lvl in ("fix", "tip", "good")},
        "note": "Rule-based checks of the wording only. They cannot tell whether the facts are right.",
    }


@router.post("/tickets/draft")
def template_draft(body: DraftIn, conn: Conn) -> dict:
    return _template_draft(conn, body)


@router.post("/ai/ticket-draft")
async def ai_draft(body: AiDraftIn, request: Request, conn: Conn):
    tpl = get_template(conn, body.template_id)
    fallback = _template_draft(conn, _with_notes_as_issue(body, tpl))
    keys = [f["key"] for f in tpl["fields"]]

    class Out(BaseModel):
        title: str
        fields: dict[str, str]
        assumptions: list[str]
        questions: list[str]
        severity_suggested: Severity | None

    known = {k: v for k, v in body.fields.items() if v.strip()}
    user_content = (
        f"Ticket type: {tpl['ticket_type']}\nField keys: {', '.join(keys)}\n"
        f"Fields already filled by the user: {json.dumps(known, ensure_ascii=False)}\n\n"
        + untrusted_block("OBSERVATION", body.observation)
    )
    try:
        result = await generate(ai_settings_from(request, conn), "ticket_draft", user_content, Out)
    except AiError as exc:
        return JSONResponse({**error_body(exc.code, str(exc)), "fallback": fallback}, status_code=exc.status)

    out = result.value
    proposed = {k: v for k, v in out.fields.items() if k in keys and isinstance(v, str)}
    proposed["title"] = to_sentence_case(out.title or proposed.get("title", ""))
    guarded, notes = guard_fields(proposed, body.observation + "\n" + json.dumps(known))
    merged = {**guarded, **known}  # the user's own values always win
    final, missing = finalize(tpl["fields"], merged, set(body.confirmed_fields))
    return {
        "body": final,
        "missing_fields": missing,
        "source": "ai",
        "model": result.model,
        "prompt_hash": result.prompt_hash,
        "assumptions": out.assumptions,
        "questions": out.questions,
        "severity_suggested": out.severity_suggested,
        "notes": notes,
        "duration_ms": result.duration_ms,
    }


def _ticket(conn: sqlite3.Connection, ticket_id: str) -> sqlite3.Row:
    row = conn.execute("SELECT * FROM tickets WHERE id = ? AND deleted_at IS NULL", (ticket_id,)).fetchone()
    if row is None:
        raise ApiError(404, "not_found", "Ticket not found.")
    return row


def _version(conn: sqlite3.Connection, ticket_id: str, version_no: int) -> dict:
    row = conn.execute(
        "SELECT * FROM ticket_versions WHERE ticket_id = ? AND version_no = ?",
        (ticket_id, version_no),
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found", "Version not found.")
    return {
        "version_no": row["version_no"],
        "body": json.loads(row["body_json"]),
        "missing_fields": json.loads(row["missing_fields_json"]),
        "source": row["source"],
        "ai_model": row["ai_model"],
        "created_at": row["created_at"],
    }


def _ticket_out(conn: sqlite3.Connection, ticket_id: str) -> dict:
    t = _ticket(conn, ticket_id)
    versions = conn.execute(
        "SELECT version_no, source, ai_model, created_at FROM ticket_versions WHERE ticket_id = ?"
        " ORDER BY version_no DESC",
        (ticket_id,),
    ).fetchall()
    return {
        "id": t["id"],
        "template_id": t["template_id"],
        "ticket_type": t["ticket_type"],
        "title": t["title"],
        "module": t["module"],
        "environment": t["environment"],
        "status": t["status"],
        "severity_suggested": t["severity_suggested"],
        "created_at": t["created_at"],
        "updated_at": t["updated_at"],
        "current": _version(conn, ticket_id, t["current_version_no"]),
        "versions": [dict(v) for v in versions],
    }


def _insert_version(conn, ticket_id, version_no, fields_def, body, source, ai_model, prompt_hash):
    final, missing = finalize(
        fields_def,
        body,
        confirmed=set(k for k, v in body.items() if k == "expected_result" and not v.startswith("Proposed:")),
    )
    conn.execute(
        "INSERT INTO ticket_versions (id, ticket_id, version_no, body_json, missing_fields_json,"
        " source, ai_model, ai_prompt_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            new_id(),
            ticket_id,
            version_no,
            json.dumps(final, ensure_ascii=False),
            json.dumps(missing),
            source,
            ai_model,
            prompt_hash,
            now_iso(),
        ),
    )
    return final


@router.post("/tickets", status_code=201)
def save_ticket(body: SaveIn, conn: Conn) -> dict:
    tpl = get_template(conn, body.template_id)
    if not body.acknowledge_sensitive and (matches := scan_fields(body.body)):
        raise sensitive_conflict(matches)
    ticket_id, now = new_id(), now_iso()
    conn.execute("BEGIN")
    try:
        conn.execute(
            "INSERT INTO tickets (id, template_id, ticket_type, title, module, environment, source,"
            " severity_suggested, current_version_no, created_at, updated_at)"
            " VALUES (?, ?, ?, '', NULL, NULL, ?, ?, 1, ?, ?)",
            (
                ticket_id,
                tpl["id"],
                tpl["ticket_type"],
                body.source,
                body.severity_suggested,
                now,
                now,
            ),
        )
        final = _insert_version(
            conn,
            ticket_id,
            1,
            tpl["fields"],
            body.body,
            body.source,
            body.ai_model,
            body.ai_prompt_hash,
        )
        _sync_summary(conn, ticket_id, final)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return _ticket_out(conn, ticket_id)


def _sync_summary(conn, ticket_id, final: dict[str, str]) -> None:
    def val(k):
        v = final.get(k)
        return None if not v or v == "Not provided" else v

    title = val("title") or val("question") or val("context") or val("release") or "Untitled"
    conn.execute(
        "UPDATE tickets SET title = ?, module = ?, environment = ?, updated_at = ? WHERE id = ?",
        (title[:200], val("module"), val("environment"), now_iso(), ticket_id),
    )


@router.get("/tickets")
def list_tickets(
    conn: Conn,
    q: Annotated[str | None, Query(max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> dict:
    sql = (
        "SELECT id, ticket_type, title, module, status, current_version_no, updated_at"
        " FROM tickets WHERE deleted_at IS NULL"
    )
    args: list = []
    if q:
        sql += " AND (title LIKE ? ESCAPE '\\' OR module LIKE ? ESCAPE '\\')"
        like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        args += [like, like]
    sql += " ORDER BY updated_at DESC LIMIT ?"
    args.append(limit)
    return {"items": [dict(r) for r in conn.execute(sql, args).fetchall()]}


@router.get("/tickets/{ticket_id}")
def read_ticket(ticket_id: str, conn: Conn) -> dict:
    return _ticket_out(conn, ticket_id)


@router.get("/tickets/{ticket_id}/versions/{version_no}")
def read_version(ticket_id: str, version_no: int, conn: Conn) -> dict:
    _ticket(conn, ticket_id)
    return _version(conn, ticket_id, version_no)


@router.post("/tickets/{ticket_id}/versions", status_code=201)
def add_version(ticket_id: str, body: VersionIn, conn: Conn) -> dict:
    t = _ticket(conn, ticket_id)
    tpl = get_template(conn, t["template_id"], include_deleted=True)
    if not body.acknowledge_sensitive and (matches := scan_fields(body.body)):
        raise sensitive_conflict(matches)
    n = t["current_version_no"] + 1
    conn.execute("BEGIN")
    try:
        final = _insert_version(
            conn,
            ticket_id,
            n,
            tpl["fields"],
            body.body,
            body.source,
            body.ai_model,
            body.ai_prompt_hash,
        )
        conn.execute("UPDATE tickets SET current_version_no = ? WHERE id = ?", (n, ticket_id))
        _sync_summary(conn, ticket_id, final)
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return _ticket_out(conn, ticket_id)


@router.patch("/tickets/{ticket_id}")
def set_status(ticket_id: str, body: StatusIn, conn: Conn) -> dict:
    _ticket(conn, ticket_id)
    conn.execute(
        "UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?",
        (body.status, now_iso(), ticket_id),
    )
    return _ticket_out(conn, ticket_id)


@router.delete("/tickets/{ticket_id}", status_code=204)
def delete_ticket(ticket_id: str, conn: Conn) -> None:
    _ticket(conn, ticket_id)
    conn.execute("UPDATE tickets SET deleted_at = ? WHERE id = ?", (now_iso(), ticket_id))


@router.get("/tickets/{ticket_id}/render")
def render_ticket(
    ticket_id: str,
    conn: Conn,
    format: Literal["plain", "markdown", "wiki"] = "plain",  # noqa: A002
    detail: Literal["concise", "detailed"] = "detailed",
    version_no: int | None = None,
) -> dict:
    t = _ticket(conn, ticket_id)
    tpl = get_template(conn, t["template_id"], include_deleted=True)
    v = _version(conn, ticket_id, version_no or t["current_version_no"])
    return {"text": render(tpl["fields"], v["body"], format, detail)}


@router.get("/tickets/{ticket_id}/export")
def export_ticket(ticket_id: str, conn: Conn, format: Literal["pdf", "md", "txt"] = "pdf"):  # noqa: A002
    t = _ticket(conn, ticket_id)
    tpl = get_template(conn, t["template_id"], include_deleted=True)
    v = _version(conn, ticket_id, t["current_version_no"])
    name = f"ticket-{ticket_id[:8]}"
    if format == "pdf":
        data, media = exports.ticket_pdf(t["title"], tpl["fields"], v["body"]), "application/pdf"
    elif format == "md":
        data, media = render(tpl["fields"], v["body"], "markdown").encode(), "text/markdown"
    else:
        data, media = render(tpl["fields"], v["body"], "plain").encode(), "text/plain"
    return Response(
        data,
        media_type=media,
        headers={"content-disposition": f'attachment; filename="{name}.{format}"'},
    )
