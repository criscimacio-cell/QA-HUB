"""Ticket self-check (rule-based, no AI) and spaced review of mastered lessons (app 0.7.0)."""

import shutil
from datetime import date, timedelta

import pytest

from app.config import DEFAULT_CONTENT_DIR
from app.db import MIGRATIONS_DIR, connect, migrate
from app.services import reviews
from app.services.content import load_content
from app.services.templates_builtin import BUILTIN
from app.services.ticket_check import check_ticket

DEFECT_FIELDS = BUILTIN["defect"][1]

STRONG = {
    "title": "[Claims] Medicine price not refreshed after service date change",
    "module": "Claims",
    "environment": "UAT, build 3.2.1",
    "issue": "After changing a claim's service date, the medicine line keeps the old price.",
    "steps_to_reproduce": "1. Open claim CLM-0007.\n2. Change service date to 2026-02-10.\n3. Save.",
    "actual_result": "Sample Paracetamol 500mg stays at 2.50 per unit.",
    "ss_video": "price-after-date-change.png (redacted)",
    "expected_result": "Price valid on 2026-02-10 (2.75 in the February price list, rule PR-3).",
    "additional_notes": "Probably the price is cached; not confirmed.",
}


def _by_id(checks):
    return {c.id: c for c in checks}


def test_strong_defect_has_no_fixes_and_shows_what_is_good():
    checks = check_ticket("defect", DEFECT_FIELDS, STRONG)
    assert [c.id for c in checks if c.level == "fix"] == []
    good = {c.id for c in checks if c.level == "good"}
    assert {"required_missing", "sensitive", "environment_build", "steps_numbered", "evidence"} <= good
    # A guess in Additional Notes is fine: that is where assumptions belong.
    assert "guess" not in _by_id(checks)


def test_weak_defect_gets_specific_fixes_and_tips():
    weak = {
        "title": "Price not working",
        "module": "Claims",
        "environment": "UAT",
        "issue": "Price is wrong. Also the history page is slow.",
        "steps_to_reproduce": "open a claim, change the date etc",
        "actual_result": "error",
        "expected_result": "Proposed: correct price",
        "additional_notes": "",
    }
    checks = _by_id(check_ticket("defect", DEFECT_FIELDS, weak))
    assert checks["title_vague"].level == "fix"
    assert checks["actual_vague"].level == "fix"
    assert checks["environment_build"].level == "tip"
    assert checks["steps_numbered"].level == "tip"
    assert checks["steps_vague"].level == "tip" and "etc" in checks["steps_vague"].message
    assert checks["expected_proposed"].level == "tip"
    assert checks["evidence"].level == "tip"
    assert checks["more_than_one"].level == "tip"
    assert checks["title_module"].level == "tip"
    # Fixes come first.
    levels = [c.level for c in check_ticket("defect", DEFECT_FIELDS, weak)]
    assert levels == sorted(levels, key=["fix", "tip", "good"].index)


def test_missing_required_fields_and_not_provided_count_as_missing():
    body = {**STRONG, "steps_to_reproduce": "Not provided", "actual_result": ""}
    c = _by_id(check_ticket("defect", DEFECT_FIELDS, body))["required_missing"]
    assert c.level == "fix" and "Steps to Reproduce" in c.message and "Actual Result" in c.message


def test_personal_data_expected_equals_actual_opinion_and_guess():
    body = {
        **STRONG,
        "issue": "Member juan@example.com sees the obviously wrong price, probably a cache problem.",
        "expected_result": "Sample Paracetamol 500mg stays at 2.50 per unit.",
    }
    checks = _by_id(check_ticket("defect", DEFECT_FIELDS, body))
    assert checks["sensitive"].level == "fix" and checks["sensitive"].field == "issue"
    assert checks["expected_same_as_actual"].level == "fix"
    assert checks["opinion"].level == "tip" and "obviously" in checks["opinion"].message
    assert checks["guess"].level == "tip" and checks["guess"].lesson_key == "defects.root-cause-basics"


def test_every_check_links_to_an_existing_lesson():
    lessons = load_content(DEFAULT_CONTENT_DIR).lessons
    bodies = [STRONG, {"title": "bug", "actual_result": "broken", "steps_to_reproduce": "x etc"}]
    for body in bodies:
        for c in check_ticket("defect", DEFECT_FIELDS, body):
            assert c.lesson_key in lessons, c


def test_check_endpoint_is_deterministic_and_works_for_other_types(client):
    payload = {"template_id": "builtin-defect", "body": STRONG}
    a = client.post("/api/v1/tickets/check", json=payload).json()
    b = client.post("/api/v1/tickets/check", json=payload).json()
    assert a == b
    assert a["counts"]["fix"] == 0 and a["counts"]["good"] >= 5
    assert all(c["lesson_title"] for c in a["checks"])
    story = client.post(
        "/api/v1/tickets/check",
        json={"template_id": "builtin-user_story", "body": {"title": "Clerk can filter claims by date"}},
    ).json()
    assert {c["id"] for c in story["checks"]} >= {"required_missing", "sensitive"}
    assert client.post("/api/v1/tickets/check", json={"template_id": "nope", "body": {}}).status_code == 404


def test_unsaved_draft_expected_result_counts_as_proposed_unless_confirmed(client):
    body = {**STRONG, "expected_result": "Price valid on 2026-02-10."}

    def level(confirmed):
        r = client.post(
            "/api/v1/tickets/check",
            json={"template_id": "builtin-defect", "body": body, "confirmed_fields": confirmed},
        ).json()
        return next(c["level"] for c in r["checks"] if c["id"] == "expected_proposed")

    assert level([]) == "tip"
    assert level(["expected_result"]) == "good"


# ---- spaced review ----------------------------------------------------------------------

KEY = "manual.boundary-values"


@pytest.fixture
def clock(monkeypatch):
    state = {"today": date(2026, 3, 1)}
    monkeypatch.setattr(reviews, "today", lambda: state["today"])
    return state


def _answers(right: bool) -> dict:
    q = load_content(DEFAULT_CONTENT_DIR).quizzes[KEY]
    return {x["id"]: x["answer"] for x in q.questions} if right else {"q1": ["a"]}


def _attempt(client, right: bool) -> dict:
    r = client.post(f"/api/v1/academy/lessons/{KEY}/attempts", json={"answers": _answers(right)})
    assert r.status_code == 201, r.text
    return r.json()


def test_review_schedule_pass_miss_and_mastery_is_kept(client, clock):
    assert _attempt(client, False)["review"] is None  # failing an unmastered lesson schedules nothing
    first = _attempt(client, True)["review"]
    assert first == {
        "counted": False,
        "scheduled": True,
        "result": None,
        "stage": 0,
        "next_due_on": "2026-03-04",
    }
    # Practice before the due date changes nothing.
    clock["today"] = date(2026, 3, 2)
    early = _attempt(client, False)["review"]
    assert early["counted"] is False and early["next_due_on"] == "2026-03-04"
    assert client.get("/api/v1/reviews").json()["due"] == []
    up = client.get("/api/v1/reviews").json()["upcoming"]
    assert up[0]["lesson_key"] == KEY and up[0]["days_overdue"] == -2

    # Due (and overdue): it shows up, and passing moves it out 10 days.
    clock["today"] = date(2026, 3, 6)
    due = client.get("/api/v1/reviews").json()["due"]
    assert [(d["lesson_key"], d["days_overdue"]) for d in due] == [(KEY, 2)]
    lesson = client.get(f"/api/v1/academy/lessons/{KEY}").json()
    assert lesson["review_due"] is True and lesson["review_due_on"] == "2026-03-04"
    r1 = _attempt(client, True)["review"]
    assert (r1["counted"], r1["result"], r1["stage"], r1["next_due_on"]) == (True, "passed", 1, "2026-03-16")

    # Missing a due review brings it back tomorrow, at stage 0; mastery is kept (Q-09).
    clock["today"] = date(2026, 3, 16)
    miss = _attempt(client, False)
    assert miss["mastered"] is True
    assert (miss["review"]["result"], miss["review"]["stage"], miss["review"]["next_due_on"]) == (
        "missed",
        0,
        "2026-03-17",
    )
    assert client.get("/api/v1/progress").json()["lessons_mastered"] == 1


def test_review_intervals_grow_then_repeat_every_90_days(client, clock):
    _attempt(client, True)
    due = date(2026, 3, 4)
    seen = []
    for _ in range(5):
        clock["today"] = due
        r = _attempt(client, True)["review"]
        seen.append((r["stage"], (date.fromisoformat(r["next_due_on"]) - due).days))
        due = date.fromisoformat(r["next_due_on"])
    assert seen == [(1, 10), (2, 30), (3, 90), (3, 90), (3, 90)]
    progress_row = next(
        x
        for t in client.get("/api/v1/academy/tracks").json()["tracks"]
        for x in t["lessons"]
        if x["key"] == KEY
    )
    assert progress_row["review_due_on"] == due.isoformat() and progress_row["review_due"] is False


def test_migration_007_schedules_lessons_mastered_before_it(tmp_path):
    old = tmp_path / "mig6"
    old.mkdir()
    for f in sorted(MIGRATIONS_DIR.glob("00[1-6]_*.sql")):
        shutil.copy(f, old / f.name)
    conn = connect(tmp_path / "db.sqlite")
    assert migrate(conn, old) == 6
    rows = [
        ("a1", KEY, 0, "2026-02-01T09:00:00.000Z"),
        ("a2", KEY, 1, "2026-02-03T09:00:00.000Z"),
        ("a3", KEY, 1, "2026-02-09T09:00:00.000Z"),
        ("a4", "manual.decision-tables", 0, "2026-02-05T09:00:00.000Z"),
    ]
    for id_, key, passed, at in rows:
        conn.execute(
            "INSERT INTO attempts VALUES (?, ?, 'h', '{}', ?, ?, ?)",
            (id_, key, 100 if passed else 0, passed, at),
        )
    assert migrate(conn) == 9
    got = [dict(r) for r in conn.execute("SELECT lesson_key, stage, due_on FROM lesson_reviews")]
    assert got == [{"lesson_key": KEY, "stage": 0, "due_on": "2026-02-06"}]


def test_reviews_skip_lessons_that_no_longer_exist(client, clock, config):
    conn = connect(config.data_dir / "qa_companion.db")
    conn.execute(
        "INSERT INTO lesson_reviews (lesson_key, stage, due_on, updated_at)"
        " VALUES ('gone.lesson', 0, ?, 'x')",
        ((clock["today"] - timedelta(days=1)).isoformat(),),
    )
    conn.close()
    assert client.get("/api/v1/reviews").json()["due"] == []
