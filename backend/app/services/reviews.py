"""Spaced review of mastered lessons.

Mastery is never taken away (owner decision Q-09). A mastered lesson gets a review date; a quiz
attempt on or after that date counts as the review. Passing moves the next review further out
(3 → 10 → 30 → every 90 days); missing it brings the lesson back the next day. Attempts before
the due date are practice and change nothing.
"""

from __future__ import annotations

import sqlite3
from datetime import date, timedelta

from app.util import now_iso

FIRST_REVIEW_DAYS = 3
# Days until the next review after passing review number 1, 2, 3 (and every later one).
AFTER_PASS_DAYS = (10, 30, 90, 90)
AFTER_MISS_DAYS = 1
MAX_STAGE = 3


def today() -> date:
    """Local date on this computer (the app runs on the learner's own machine)."""
    return date.today()


def record_attempt(conn: sqlite3.Connection, lesson_key: str, passed: bool) -> dict | None:
    """Update the schedule after a quiz attempt. Returns what happened, or None if not scheduled."""
    t = today()
    row = conn.execute("SELECT * FROM lesson_reviews WHERE lesson_key = ?", (lesson_key,)).fetchone()
    if row is None:
        if not passed:
            return None
        due = t + timedelta(days=FIRST_REVIEW_DAYS)
        conn.execute(
            "INSERT INTO lesson_reviews (lesson_key, stage, due_on, updated_at) VALUES (?, 0, ?, ?)",
            (lesson_key, due.isoformat(), now_iso()),
        )
        return {
            "counted": False,
            "scheduled": True,
            "result": None,
            "stage": 0,
            "next_due_on": due.isoformat(),
        }
    due_on = date.fromisoformat(row["due_on"])
    if t < due_on:
        return {
            "counted": False,
            "scheduled": False,
            "result": None,
            "stage": row["stage"],
            "next_due_on": row["due_on"],
        }
    if passed:
        stage = min(row["stage"] + 1, MAX_STAGE)
        nxt = t + timedelta(days=AFTER_PASS_DAYS[row["stage"]])
        result = "passed"
    else:
        stage = 0
        nxt = t + timedelta(days=AFTER_MISS_DAYS)
        result = "missed"
    now = now_iso()
    conn.execute(
        "UPDATE lesson_reviews SET stage = ?, due_on = ?, last_reviewed_at = ?, last_result = ?,"
        " updated_at = ? WHERE lesson_key = ?",
        (stage, nxt.isoformat(), now, result, now, lesson_key),
    )
    return {
        "counted": True,
        "scheduled": False,
        "result": result,
        "stage": stage,
        "next_due_on": nxt.isoformat(),
    }


def schedule(conn: sqlite3.Connection) -> dict[str, dict]:
    """lesson_key -> review row as a dict, plus days_overdue (0 when due today, negative when not due)."""
    t = today()
    out = {}
    for r in conn.execute("SELECT * FROM lesson_reviews").fetchall():
        d = dict(r)
        d["days_overdue"] = (t - date.fromisoformat(r["due_on"])).days
        d["due"] = d["days_overdue"] >= 0
        out[r["lesson_key"]] = d
    return out
