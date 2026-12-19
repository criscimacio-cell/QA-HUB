"""Test Case Studio: requirement analysis, draft cases, review, export (FR-007–009)."""

from __future__ import annotations

import json
import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field

from app.ai.adapter import AiError, ai_settings_from, generate, untrusted_block
from app.db import Conn
from app.errors import ApiError, error_body
from app.services import exports
from app.services.requirements import analyze, generate_cases
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1", tags=["test cases"])
CaseType = Literal[
    "positive",
    "negative",
    "boundary",
    "business_rule",
    "security",
    "integration",
    "regression",
    "accessibility",
    "performance",
]
Priority = Literal["P1", "P2", "P3", "P4"]
Review = Literal["draft", "reviewed", "needs_clarification"]
Short = Annotated[str, Field(max_length=2_000)]


class AnalyzeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: Annotated[str, Field(min_length=1, max_length=50_000)]


class SuiteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, Field(min_length=1, max_length=200)]
    requirement_text: Annotated[str, Field(min_length=1, max_length=50_000)]
    requirement_ref: Annotated[str, Field(max_length=200)] | None = None
    module: Annotated[str, Field(max_length=200)] = ""
    generate: Literal["rules", "none"] = "rules"


class Step(BaseModel):
    action: Short
    expected: Short = ""


class CaseIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    requirement_ref: Short | None = None
    module: Short = ""
    scenario: Annotated[str, Field(min_length=1, max_length=2_000)]
    case_type: CaseType = "positive"
    priority: Priority = "P2"
    preconditions: Short = ""
    test_data: Short = ""
    steps: list[Step] = []
    expected_result: Annotated[str, Field(min_length=1, max_length=2_000)]
    clarification: Short | None = None
    review_status: Review = "draft"


class CasePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    requirement_ref: Short | None = None
    module: Short | None = None
    scenario: Annotated[str, Field(min_length=1, max_length=2_000)] | None = None
    case_type: CaseType | None = None
    priority: Priority | None = None
    preconditions: Short | None = None
    test_data: Short | None = None
    steps: list[Step] | None = None
    expected_result: Annotated[str, Field(min_length=1, max_length=2_000)] | None = None
    clarification: Short | None = None
    review_status: Review | None = None


class GapPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["open", "answered", "dropped"]
    answer: Short | None = None


def _analysis_out(a) -> dict:
    return {
        "testable_statements": [
            {
                "ref": s.ref,
                "text": s.text,
                "modal": s.modal,
                "ambiguous": s.ambiguous,
                "bounds": [{"kind": k, "a": x, "b": y} for k, x, y in s.bounds],
            }
            for s in a.statements
        ],
        "other_sentences": a.other_sentences,
        "ambiguous_terms": a.ambiguous_terms,
        "gaps": a.gaps,
    }


@router.post("/requirements/analyze")
def analyze_requirements(body: AnalyzeIn) -> dict:
    return _analysis_out(analyze(body.text))


def _suite(conn: sqlite3.Connection, suite_id: str) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM test_suites WHERE id = ? AND deleted_at IS NULL", (suite_id,)
    ).fetchone()
    if row is None:
        raise ApiError(404, "not_found", "Test suite not found.")
    return row


def _case_out(r: sqlite3.Row) -> dict:
    d = dict(r)
    d["steps"] = json.loads(d.pop("steps_json"))
    return d


def _suite_out(conn: sqlite3.Connection, suite_id: str) -> dict:
    s = _suite(conn, suite_id)
    cases = conn.execute(
        "SELECT * FROM test_cases WHERE suite_id = ? ORDER BY position", (suite_id,)
    ).fetchall()
    gaps = conn.execute(
        "SELECT id, requirement_ref, text, status, answer FROM requirement_gaps WHERE suite_id = ?"
        " ORDER BY created_at, id",
        (suite_id,),
    ).fetchall()
    return {
        "id": s["id"],
        "name": s["name"],
        "requirement_source": s["requirement_source"],
        "requirement_ref": s["requirement_ref"],
        "created_at": s["created_at"],
        "updated_at": s["updated_at"],
        "cases": [_case_out(c) for c in cases],
        "gaps": [dict(g) for g in gaps],
    }


def _next_key_and_pos(conn, suite_id) -> tuple[int, int]:
    row = conn.execute(
        "SELECT COUNT(*), COALESCE(MAX(position), 0) FROM test_cases WHERE suite_id = ?",
        (suite_id,),
    ).fetchone()
    keys = [r[0] for r in conn.execute("SELECT case_key FROM test_cases WHERE suite_id = ?", (suite_id,))]
    nums = [int(k[3:]) for k in keys if k.startswith("TC-") and k[3:].isdigit()]
    return (max(nums) + 1 if nums else 1), row[1] + 1


def _insert_case(conn, suite_id: str, case: dict, source: str) -> None:
    n, pos = _next_key_and_pos(conn, suite_id)
    now = now_iso()
    conn.execute(
        "INSERT INTO test_cases (id, suite_id, case_key, requirement_ref, module, scenario, case_type,"
        " priority, preconditions, test_data, steps_json, expected_result, clarification,"
        " review_status, source, position, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (
            new_id(),
            suite_id,
            f"TC-{n:03d}",
            case.get("requirement_ref"),
            case.get("module", ""),
            case["scenario"],
            case["case_type"],
            case.get("priority", "P2"),
            case.get("preconditions", ""),
            case.get("test_data", ""),
            json.dumps(case.get("steps", []), ensure_ascii=False),
            case["expected_result"],
            case.get("clarification"),
            case.get("review_status", "draft"),
            source,
            pos,
            now,
            now,
        ),
    )


@router.post("/test-suites", status_code=201)
def create_suite(body: SuiteIn, conn: Conn) -> dict:
    suite_id, now = new_id(), now_iso()
    analysis = analyze(body.requirement_text)
    conn.execute("BEGIN")
    try:
        conn.execute(
            "INSERT INTO test_suites (id, name, requirement_source, requirement_ref, created_at,"
            " updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (suite_id, body.name, body.requirement_text, body.requirement_ref, now, now),
        )
        if body.generate == "rules":
            for case in generate_cases(analysis, body.module):
                _insert_case(conn, suite_id, case, "rules")
        for gap in analysis.gaps:
            conn.execute(
                "INSERT INTO requirement_gaps (id, suite_id, requirement_ref, text, created_at,"
                " updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                (new_id(), suite_id, gap["requirement_ref"], gap["text"], now, now),
            )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return _suite_out(conn, suite_id)


@router.get("/test-suites")
def list_suites(conn: Conn) -> dict:
    rows = conn.execute(
        "SELECT s.id, s.name, s.updated_at, (SELECT COUNT(*) FROM test_cases c WHERE c.suite_id = s.id)"
        " AS case_count FROM test_suites s WHERE s.deleted_at IS NULL ORDER BY s.updated_at DESC"
    ).fetchall()
    return {"items": [dict(r) for r in rows]}


@router.get("/test-suites/{suite_id}")
def read_suite(suite_id: str, conn: Conn) -> dict:
    return _suite_out(conn, suite_id)


@router.delete("/test-suites/{suite_id}", status_code=204)
def delete_suite(suite_id: str, conn: Conn) -> None:
    _suite(conn, suite_id)
    conn.execute("UPDATE test_suites SET deleted_at = ? WHERE id = ?", (now_iso(), suite_id))


@router.post("/test-suites/{suite_id}/cases", status_code=201)
def add_case(suite_id: str, body: CaseIn, conn: Conn) -> dict:
    _suite(conn, suite_id)
    case = body.model_dump()
    case["steps"] = [s.model_dump() for s in body.steps]
    _insert_case(conn, suite_id, case, "manual")
    _touch(conn, suite_id)
    return _suite_out(conn, suite_id)


def _touch(conn, suite_id):
    conn.execute("UPDATE test_suites SET updated_at = ? WHERE id = ?", (now_iso(), suite_id))


@router.patch("/test-suites/{suite_id}/cases/{case_id}")
def patch_case(suite_id: str, case_id: str, body: CasePatch, conn: Conn) -> dict:
    _suite(conn, suite_id)
    changes = {k: getattr(body, k) for k in body.model_fields_set}
    if not changes:
        raise ApiError(422, "validation_error", "No changes given.")
    for k in ("scenario", "case_type", "priority", "expected_result", "review_status"):
        if k in changes and changes[k] is None:
            raise ApiError(422, "validation_error", f"{k} cannot be null.", [{"field": k, "issue": "null"}])
    if "steps" in changes:
        changes["steps_json"] = json.dumps([s.model_dump() for s in (body.steps or [])], ensure_ascii=False)
        del changes["steps"]
    # Column names come from the fixed CasePatch fields, never from user input.
    sets = ", ".join(f"{k} = ?" for k in changes)
    cur = conn.execute(
        f"UPDATE test_cases SET {sets}, updated_at = ? WHERE id = ? AND suite_id = ?",  # noqa: S608
        [*changes.values(), now_iso(), case_id, suite_id],
    )
    if cur.rowcount == 0:
        raise ApiError(404, "not_found", "Test case not found.")
    _touch(conn, suite_id)
    return _suite_out(conn, suite_id)


@router.delete("/test-suites/{suite_id}/cases/{case_id}", status_code=204)
def delete_case(suite_id: str, case_id: str, conn: Conn) -> None:
    cur = conn.execute("DELETE FROM test_cases WHERE id = ? AND suite_id = ?", (case_id, suite_id))
    if cur.rowcount == 0:
        raise ApiError(404, "not_found", "Test case not found.")


@router.patch("/test-suites/{suite_id}/gaps/{gap_id}")
def patch_gap(suite_id: str, gap_id: str, body: GapPatch, conn: Conn) -> dict:
    cur = conn.execute(
        "UPDATE requirement_gaps SET status = ?, answer = ?, updated_at = ? WHERE id = ? AND suite_id = ?",
        (body.status, body.answer, now_iso(), gap_id, suite_id),
    )
    if cur.rowcount == 0:
        raise ApiError(404, "not_found", "Question not found.")
    return _suite_out(conn, suite_id)


@router.post("/test-suites/{suite_id}/ai-cases")
async def ai_cases(suite_id: str, request: Request, conn: Conn):
    s = _suite(conn, suite_id)
    analysis = analyze(s["requirement_source"])
    refs = {st.ref for st in analysis.statements}
    if not refs:
        raise ApiError(422, "validation_error", "No testable statements to draft cases from.")

    class AiCase(BaseModel):
        requirement_ref: str
        scenario: str
        case_type: CaseType
        priority: Priority
        preconditions: str
        test_data: str
        steps: list[Step]
        expected_result: str
        clarification: str | None

    class Out(BaseModel):
        cases: list[AiCase]

    listing = "\n".join(f"{st.ref}: {st.text}" for st in analysis.statements)
    try:
        result = await generate(
            ai_settings_from(request, conn),
            "test_draft",
            untrusted_block("REQUIREMENTS", listing),
            Out,
        )
    except AiError as exc:
        return JSONResponse(error_body(exc.code, str(exc)), status_code=exc.status)

    existing = {
        r[0].lower() for r in conn.execute("SELECT scenario FROM test_cases WHERE suite_id = ?", (suite_id,))
    }
    added, skipped = 0, 0
    for c in result.value.cases[:100]:
        if c.requirement_ref not in refs or c.scenario.lower() in existing or not c.scenario.strip():
            skipped += 1  # unknown requirement or duplicate: not traceable, so not added
            continue
        case = c.model_dump()
        case["steps"] = [st.model_dump() for st in c.steps]
        expected = case["expected_result"].strip() or "Not provided"
        case["expected_result"] = expected
        unclear = expected.startswith("Not provided") or bool(case.get("clarification"))
        case["review_status"] = "needs_clarification" if unclear else "draft"
        _insert_case(conn, suite_id, case, "ai")
        existing.add(c.scenario.lower())
        added += 1
    _touch(conn, suite_id)
    out = _suite_out(conn, suite_id)
    out["ai"] = {"added": added, "skipped": skipped, "model": result.model}
    return out


@router.get("/test-suites/{suite_id}/export")
def export_suite(suite_id: str, conn: Conn, format: Literal["csv", "xlsx", "pdf"] = "xlsx"):  # noqa: A002
    suite = _suite_out(conn, suite_id)
    cases, gaps = suite["cases"], suite["gaps"]
    if format == "csv":
        data, media = exports.cases_csv(cases), "text/csv; charset=utf-8"
    elif format == "xlsx":
        data = exports.cases_xlsx(suite["name"], cases, gaps)
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        data, media = exports.cases_pdf(suite["name"], cases, gaps), "application/pdf"
    return Response(
        data,
        media_type=media,
        headers={"content-disposition": f'attachment; filename="test-cases-{suite_id[:8]}.{format}"'},
    )
