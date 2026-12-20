"""Academy: lessons, quizzes graded on the server, progress, dictionary, notes, mentor (Phase 3)."""

from __future__ import annotations

import json
import re
import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app.ai.adapter import AiError, ai_settings_from, generate, untrusted_block
from app.db import Conn
from app.errors import ApiError, error_body
from app.services import reviews
from app.services.content import Content, Lesson, grade, public_question, terms_in
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1", tags=["academy"])


def _content(request: Request) -> Content:
    return request.app.state.content


def _lesson(c: Content, key: str) -> Lesson:
    lesson = c.lessons.get(key)
    if lesson is None:
        raise ApiError(404, "not_found", "Lesson not found.")
    return lesson


def _mastery(conn: sqlite3.Connection) -> dict[str, dict]:
    rows = conn.execute(
        "SELECT lesson_key, MAX(score_pct) AS best, MAX(passed) AS passed, COUNT(*) AS n,"
        " MAX(created_at) AS last FROM attempts GROUP BY lesson_key"
    ).fetchall()
    return {
        r["lesson_key"]: {
            "mastered": bool(r["passed"]),
            "best_score_pct": r["best"],
            "attempts": r["n"],
            "last_attempt_at": r["last"],
        }
        for r in rows
    }


def _summary(lesson: Lesson, m: dict | None, review: dict | None = None) -> dict:
    m = m or {}
    return {
        "key": lesson.key,
        "title": lesson.title,
        "level": lesson.level,
        "minutes": lesson.minutes,
        "reviewed": lesson.reviewed,
        "prerequisites": lesson.prerequisites,
        "mastered": m.get("mastered", False),
        "best_score_pct": m.get("best_score_pct"),
        "attempts": m.get("attempts", 0),
        "last_attempt_at": m.get("last_attempt_at"),
        "review_due_on": review["due_on"] if review else None,
        "review_due": bool(review and review["due"]),
    }


@router.get("/academy/tracks")
def tracks(request: Request, conn: Conn) -> dict:
    c = _content(request)
    mastery = _mastery(conn)
    sched = reviews.schedule(conn)
    out = []
    for t in sorted(c.tracks, key=lambda t: t.get("number", 99)):
        lessons = c.lessons_in(t["key"])
        if not lessons:
            continue
        out.append(
            {
                "key": t["key"],
                "number": t.get("number"),
                "title": t.get("title", t["key"]),
                "description": t.get("description", ""),
                "lessons": [_summary(x, mastery.get(x.key), sched.get(x.key)) for x in lessons],
            }
        )
    return {"tracks": out, "content_problems": c.problems}


@router.get("/academy/lessons/{key}")
def lesson(key: str, request: Request, conn: Conn) -> dict:
    c = _content(request)
    x = _lesson(c, key)
    ordered = [
        lz.key for t in sorted(c.tracks, key=lambda t: t.get("number", 99)) for lz in c.lessons_in(t["key"])
    ]
    i = ordered.index(key) if key in ordered else -1
    mastery = _mastery(conn)
    return {
        **_summary(x, mastery.get(key), reviews.schedule(conn).get(key)),
        "track": x.track,
        "reviewed_by": x.reviewed_by,
        "reviewed_on": x.reviewed_on,
        "body": x.body,
        "prerequisite_titles": [
            {
                "key": p,
                "title": c.lessons[p].title,
                "mastered": mastery.get(p, {}).get("mastered", False),
            }
            for p in x.prerequisites
            if p in c.lessons
        ],
        "terms": [{k: t.get(k) for k in ("term", "slug", "plain", "taglish")} for t in terms_in(c, x)],
        "has_quiz": key in c.quizzes,
        "previous": ordered[i - 1] if i > 0 else None,
        "next": ordered[i + 1] if 0 <= i < len(ordered) - 1 else None,
    }


@router.get("/academy/lessons/{key}/quiz")
def quiz(key: str, request: Request) -> dict:
    c = _content(request)
    _lesson(c, key)
    q = c.quizzes.get(key)
    if q is None:
        raise ApiError(404, "not_found", "This lesson has no quiz yet.")
    return {
        "lesson": key,
        "pass_pct": q.pass_pct,
        "version": q.version_hash,
        "questions": [public_question(x) for x in q.questions],
    }


class AttemptIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    answers: dict[Annotated[str, Field(max_length=50)], list[str | bool]] = Field(max_length=100)


@router.post("/academy/lessons/{key}/attempts", status_code=201)
def attempt(key: str, body: AttemptIn, request: Request, conn: Conn) -> dict:
    c = _content(request)
    _lesson(c, key)
    q = c.quizzes.get(key)
    if q is None:
        raise ApiError(404, "not_found", "This lesson has no quiz yet.")
    unknown = set(body.answers) - {str(x["id"]) for x in q.questions}
    if unknown:
        raise ApiError(
            422,
            "validation_error",
            "Answers refer to questions this quiz does not have.",
            [{"field": f"answers.{k}", "issue": "unknown question"} for k in sorted(unknown)],
        )
    # Order questions arrive pre-filled in the shown order, so they do not show the learner did
    # anything. An attempt with no other answer is refused rather than saved as a 0% attempt.
    choice_ids = [str(x["id"]) for x in q.questions if x.get("type") != "order"]
    if choice_ids and not any(body.answers.get(i) for i in choice_ids):
        raise ApiError(422, "no_answers", "Answer at least one question before checking.")
    result = grade(q, body.answers)
    conn.execute(
        "INSERT INTO attempts (id, lesson_key, quiz_version_hash, answers_json, score_pct, passed,"
        " created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            new_id(),
            key,
            q.version_hash,
            json.dumps(body.answers),
            result["score_pct"],
            int(result["passed"]),
            now_iso(),
        ),
    )
    result["mastered"] = _mastery(conn)[key]["mastered"]
    result["review"] = reviews.record_attempt(conn, key, bool(result["passed"]))
    return result


@router.get("/reviews")
def review_list(request: Request, conn: Conn) -> dict:
    """Mastered lessons due for review (oldest first) and the next ones coming up."""
    c = _content(request)
    rows = [
        {
            "lesson_key": k,
            "title": c.lessons[k].title,
            "track": c.lessons[k].track,
            "minutes": c.lessons[k].minutes,
            "stage": r["stage"],
            "due_on": r["due_on"],
            "days_overdue": r["days_overdue"],
            "last_result": r["last_result"],
        }
        for k, r in reviews.schedule(conn).items()
        if k in c.lessons
    ]
    due = sorted((r for r in rows if r["days_overdue"] >= 0), key=lambda r: (r["due_on"], r["lesson_key"]))
    upcoming = sorted(
        (r for r in rows if r["days_overdue"] < 0), key=lambda r: (r["due_on"], r["lesson_key"])
    )
    return {
        "rule": "A mastered lesson comes back for a short quiz 3 days after you master it, then 10, 30 and "
        "every 90 days while you keep passing. A missed review brings it back the next day. Mastery is kept.",
        "due": due,
        "upcoming": upcoming[:5],
        "scheduled_total": len(rows),
    }


@router.get("/progress")
def progress(request: Request, conn: Conn) -> dict:
    data = tracks(request, conn)
    total = sum(len(t["lessons"]) for t in data["tracks"])
    mastered = sum(lz["mastered"] for t in data["tracks"] for lz in t["lessons"])
    recent = conn.execute(
        "SELECT lesson_key, score_pct, passed, created_at FROM attempts ORDER BY created_at DESC LIMIT 10"
    ).fetchall()
    c = _content(request)
    return {
        "rule": "A lesson is mastered when you pass its quiz with 80% or more at least once.",
        "lessons_total": total,
        "lessons_mastered": mastered,
        "tracks": [
            {
                "key": t["key"],
                "title": t["title"],
                "total": len(t["lessons"]),
                "mastered": sum(lz["mastered"] for lz in t["lessons"]),
                "lessons": t["lessons"],
            }
            for t in data["tracks"]
        ],
        "recent_attempts": [
            {
                **dict(r),
                "passed": bool(r["passed"]),
                "title": c.lessons[r["lesson_key"]].title
                if r["lesson_key"] in c.lessons
                else r["lesson_key"],
            }
            for r in recent
        ],
    }


# ---- dictionary ----------------------------------------------------------------------


@router.get("/dictionary")
def dictionary(request: Request, q: Annotated[str, Query(max_length=100)] = "") -> dict:
    c = _content(request)
    needle = q.strip().lower()
    items = []
    for t in c.terms:
        hay = " ".join(
            str(t.get(k, "")) for k in ("term", "plain", "technical", "taglish", "analogy")
        ).lower()
        if not needle or needle in hay:
            score = 0 if needle and needle in str(t["term"]).lower() else 1
            items.append((score, str(t["term"]).lower(), t))
    items.sort(key=lambda x: (x[0], x[1]))
    lesson_titles = {k: v.title for k, v in c.lessons.items()}
    return {
        "reviewed": c.dictionary_reviewed,
        "items": [{**t, "lesson_title": lesson_titles.get(t.get("lesson", ""), None)} for _, _, t in items],
    }


# ---- notes ---------------------------------------------------------------------------


class NoteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lesson_key: Annotated[str, Field(max_length=200)] | None = None
    title: Annotated[str, Field(max_length=200)] = ""
    body: Annotated[str, Field(min_length=1, max_length=50_000)]


def _note(conn, note_id: str) -> dict:
    row = conn.execute("SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL", (note_id,)).fetchone()
    if row is None:
        raise ApiError(404, "not_found", "Note not found.")
    return {k: row[k] for k in ("id", "lesson_key", "title", "body", "created_at", "updated_at")}


@router.get("/notes")
def list_notes(conn: Conn, lesson_key: Annotated[str | None, Query(max_length=200)] = None) -> dict:
    sql = "SELECT id FROM notes WHERE deleted_at IS NULL"
    args: list = []
    if lesson_key:
        sql += " AND lesson_key = ?"
        args.append(lesson_key)
    rows = conn.execute(sql + " ORDER BY updated_at DESC", args).fetchall()
    return {"items": [_note(conn, r["id"]) for r in rows]}


@router.post("/notes", status_code=201)
def create_note(body: NoteIn, request: Request, conn: Conn) -> dict:
    if body.lesson_key and body.lesson_key not in _content(request).lessons:
        raise ApiError(
            422,
            "validation_error",
            "Unknown lesson.",
            [{"field": "lesson_key", "issue": "unknown"}],
        )
    nid, now = new_id(), now_iso()
    conn.execute(
        "INSERT INTO notes (id, lesson_key, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        (nid, body.lesson_key, body.title.strip(), body.body, now, now),
    )
    return _note(conn, nid)


@router.put("/notes/{note_id}")
def update_note(note_id: str, body: NoteIn, conn: Conn) -> dict:
    _note(conn, note_id)
    conn.execute(
        "UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?",
        (body.title.strip(), body.body, now_iso(), note_id),
    )
    return _note(conn, note_id)


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: str, conn: Conn) -> None:
    _note(conn, note_id)
    conn.execute("UPDATE notes SET deleted_at = ? WHERE id = ?", (now_iso(), note_id))


# ---- mentor --------------------------------------------------------------------------


class MentorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: Annotated[str, Field(min_length=1, max_length=2_000)]
    lesson_key: Annotated[str, Field(max_length=200)] | None = None
    style: Literal["beginner", "professional"] = "beginner"


_WORD = re.compile(r"[a-z0-9]{3,}")
_STOP = set(
    "the and for are you what how why when does with this that from have not can was but who which "
    "into your about there their them they will would should must than then also only just".split()
)


def _keywords(text: str) -> set[str]:
    return {w for w in _WORD.findall(text.lower()) if w not in _STOP}


def search_content(c: Content, question: str, lesson_key: str | None, limit: int = 4) -> list[dict]:
    """No-AI fallback: lesson sections and dictionary entries sharing the most words with the question."""
    words = _keywords(question)
    if not words:
        return []
    hits: list[tuple[float, dict]] = []
    for lesson in c.lessons.values():
        for heading, text in lesson.sections.items():
            overlap = len(words & _keywords(text + " " + heading + " " + lesson.title))
            if overlap:
                boost = 1.5 if lesson.key == lesson_key else 1.0
                hits.append(
                    (
                        overlap * boost,
                        {
                            "kind": "lesson",
                            "lesson_key": lesson.key,
                            "lesson_title": lesson.title,
                            "section": heading,
                            "text": text,
                        },
                    )
                )
    for t in c.terms:
        overlap = len(words & _keywords(f"{t['term']} {t['plain']} {t['technical']}"))
        if overlap:
            hits.append(
                (
                    overlap * 1.2,
                    {
                        "kind": "dictionary",
                        "lesson_key": t.get("lesson"),
                        "lesson_title": t["term"],
                        "section": "Dictionary",
                        "text": f"{t['plain']}\n\nTechnical: {t['technical']}",
                    },
                )
            )
    hits.sort(key=lambda h: -h[0])
    return [h for _, h in hits[:limit]]


@router.post("/mentor/ask")
async def mentor(body: MentorIn, request: Request, conn: Conn):
    c = _content(request)
    lesson = _lesson(c, body.lesson_key) if body.lesson_key else None
    matches = search_content(c, body.question, body.lesson_key)
    fallback = {
        "source": "lessons",
        "answer": None,
        "matches": matches,
        "message": "These parts of the reviewed lessons and dictionary match your question."
        if matches
        else "No lesson or dictionary entry matches your question. Try other words.",
    }
    grounding = (
        lesson.body
        if lesson
        else "\n\n".join(f"## {m['lesson_title']} — {m['section']}\n{m['text']}" for m in matches)
    )
    terms = terms_in(c, lesson) if lesson else []
    dictionary = "\n".join(f"{t['term']}: {t['plain']}" for t in terms)

    class Out(BaseModel):
        answer: str
        sections: list[str]
        unsure: bool

    user_content = (
        f"Style: {body.style}\n\n"
        + untrusted_block("LESSON", grounding or "No lesson text matched.")
        + "\n\n"
        + untrusted_block("DICTIONARY", dictionary or "None")
        + "\n\n"
        + untrusted_block("QUESTION", body.question)
    )
    try:
        result = await generate(ai_settings_from(request, conn), "mentor", user_content, Out, temperature=0.3)
    except AiError as exc:
        return JSONResponse({**error_body(exc.code, str(exc)), "fallback": fallback}, status_code=exc.status)
    return {
        "source": "ai",
        "answer": result.value.answer,
        "unsure": result.value.unsure,
        "sections": result.value.sections,
        "model": result.model,
        "duration_ms": result.duration_ms,
        "matches": matches,
        "message": "AI explanation — not reviewed. Check it against the lesson.",
    }
