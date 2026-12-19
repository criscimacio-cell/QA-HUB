"""Built-in ticket templates (docs/planning/17_TEMPLATES.md). Read-only; users copy them."""

from __future__ import annotations

import json
import sqlite3

from app.util import now_iso

TICKET_TYPES = (
    "defect",
    "task",
    "enhancement",
    "user_story",
    "security_finding",
    "qa_finding",
    "investigation",
    "comment",
    "release_announcement",
    "clarification",
    "test_summary",
    "hotfix_request",
)


def f(key: str, label: str, required: bool = False, help: str = "", multiline: bool = True):  # noqa: A002
    return {"key": key, "label": label, "required": required, "help": help, "multiline": multiline}


_STEPS_HELP = "Numbered steps you actually did. Leave empty if unknown: it is marked Not provided."
_EXPECTED_HELP = "Marked 'Proposed:' unless you tick that it is a confirmed rule."

BUILTIN: dict[str, tuple[str, list[dict]]] = {
    "defect": (
        "Defect",
        [
            f("title", "Title", True, "[Module] What is wrong — when/where", multiline=False),
            f("module", "Module", True, multiline=False),
            f("environment", "Environment", True, "e.g. SIT, UAT, Prod; build if known", False),
            f("issue", "Issue", True, "One or two sentences, facts only"),
            f("steps_to_reproduce", "Steps to Reproduce", True, _STEPS_HELP),
            f("actual_result", "Actual Result", True),
            f("ss_video", "SS/Video", False, "Attachment name or link. Never invented."),
            f("expected_result", "Expected Result", True, _EXPECTED_HELP),
            f("acceptance_criteria", "Acceptance Criteria", False, "Given / When / Then"),
            f("additional_notes", "Additional Notes", False, "Assumptions, open questions"),
        ],
    ),
    "task": (
        "Development task",
        [
            f("title", "Title", True, multiline=False),
            f("objective", "Objective", True),
            f("scope", "Scope"),
            f("requirements", "Requirements"),
            f("acceptance_criteria", "Acceptance Criteria", True),
            f("dependencies", "Dependencies"),
            f("open_questions", "Open Questions"),
        ],
    ),
    "enhancement": (
        "Enhancement",
        [
            f("title", "Title", True, multiline=False),
            f("module", "Module", True, multiline=False),
            f("current_behaviour", "Current Behaviour", True),
            f("proposed_change", "Proposed Change", True),
            f("benefit", "Benefit"),
            f("acceptance_criteria", "Acceptance Criteria"),
            f("open_questions", "Open Questions"),
        ],
    ),
    "user_story": (
        "User story",
        [
            f("title", "Title", True, multiline=False),
            f("story", "Story", True, "As a <role>, I want <goal>, so that <benefit>"),
            f("acceptance_criteria", "Acceptance Criteria", True, "Given / When / Then"),
            f("notes", "Notes"),
        ],
    ),
    "security_finding": (
        "Security finding",
        [
            f("title", "Title", True, multiline=False),
            f("affected_asset", "Affected Asset", True, "Test environment only", False),
            f("category", "Category", False, "e.g. OWASP A01 Broken Access Control", False),
            f("description", "Description", True),
            f("impact", "Impact", True),
            f("steps_to_reproduce", "Steps (authorised test only)", True, _STEPS_HELP),
            f("evidence", "Evidence"),
            f("recommendation", "Recommendation"),
        ],
    ),
    "qa_finding": (
        "QA finding",
        [
            f("title", "Title", True, multiline=False),
            f("module", "Module", True, multiline=False),
            f("finding", "Finding", True),
            f("risk", "Risk"),
            f("recommendation", "Recommendation"),
        ],
    ),
    "investigation": (
        "Investigation",
        [
            f("title", "Title", True, multiline=False),
            f("question", "Question to answer", True),
            f("what_is_known", "What is known", True),
            f("what_was_checked", "What was checked"),
            f("next_steps", "Next steps"),
        ],
    ),
    "comment": (
        "Comment",
        [
            f("context", "Context", True, "One line", False),
            f("finding", "Finding", True),
            f("next_step", "Next step / question"),
        ],
    ),
    "release_announcement": (
        "Release announcement",
        [
            f("release", "Release / version", True, multiline=False),
            f("date", "Date", True, multiline=False),
            f("included_items", "Included items", True),
            f("known_issues", "Known issues"),
            f("contact", "Contact", multiline=False),
        ],
    ),
    "clarification": (
        "Clarification",
        [
            f("question", "Question", True),
            f("why_it_matters", "Why it matters", True),
            f("options", "Options if known"),
            f("needed_by", "Needed by", multiline=False),
        ],
    ),
    "test_summary": (
        "Test summary",
        [
            f("scope", "Scope", True),
            f("build_env", "Build / environment", True, multiline=False),
            f(
                "counts",
                "Executed / Passed / Failed / Blocked / Not run",
                True,
                "Counts you entered. Never generated.",
            ),
            f("open_defects", "Open defects"),
            f("risks", "Risks"),
            f("recommendation", "Recommendation", True),
        ],
    ),
    "hotfix_request": (
        "Hotfix request",
        [
            f("title", "Title", True, multiline=False),
            f("module", "Module", True, multiline=False),
            f("environment", "Environment", True, multiline=False),
            f("impact", "Business impact", True),
            f("defect_reference", "Defect reference", multiline=False),
            f("proposed_fix", "Proposed fix"),
            f("rollback_plan", "Rollback plan"),
            f("approvals", "Approvals needed"),
        ],
    ),
}


def builtin_id(ticket_type: str) -> str:
    return f"builtin-{ticket_type}"


def seed_builtin_templates(conn: sqlite3.Connection) -> None:
    """Insert or refresh built-in templates. User templates are never touched."""
    now = now_iso()
    for ticket_type, (name, fields) in BUILTIN.items():
        conn.execute(
            "INSERT INTO templates (id, name, ticket_type, fields_json, is_builtin, created_at,"
            " updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)"
            " ON CONFLICT (id) DO UPDATE SET name = excluded.name,"
            " fields_json = excluded.fields_json, updated_at = excluded.updated_at"
            " WHERE templates.fields_json != excluded.fields_json OR templates.name != excluded.name",
            (builtin_id(ticket_type), name, ticket_type, json.dumps(fields), now, now),
        )
