"""Ticket self-check: plain rules, no AI, the same verdict every time.

Each rule turns one habit taught in the Academy into a check on a ticket draft, and names the
lesson that explains it. Rules only look at the text; they cannot judge whether an expected
result is right, so they say "check" and "tip", never "correct".
Levels: "fix" (likely to bounce back or leak data), "tip" (worth improving), "good" (done well).
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass

from app.services.sensitive import scan_fields
from app.services.ticket_engine import NOT_PROVIDED, PROPOSED

L_WRITING = "defects.writing-defect-tickets"
L_ROOT = "defects.root-cause-basics"
L_AC = "defects.acceptance-criteria"
L_DEVTOOLS = "web.devtools-console-network"
L_PRIVACY = "security.privacy-test-data"
L_GIT = "advanced.git-ci-for-testers"

_VAGUE_TITLE = re.compile(
    r"\b(not working|doesn'?t work|does not work|isn'?t working|broken|issue|problem|bug|error|"
    r"please check|pls check|asap|fix|wrong)\b",
    re.I,
)
_VAGUE_RESULT = re.compile(
    r"\b(not working|doesn'?t work|does not work|broken|error|failed|fails|wrong|nothing happens|"
    r"not ok|incorrect)\b",
    re.I,
)
_VAGUE_STEP = re.compile(
    r"\b(etc\.?|and so on|somehow|something|as usual|same as before|the usual way)\b", re.I
)
_OPINION = re.compile(
    r"(\b(obviously|stupid|terrible|useless|lazy|ridiculous|badly designed|horrible|again\?)\b|!!|\?\?)",
    re.I,
)
_GUESS = re.compile(
    r"\b(probably|maybe|i think|i guess|seems like the|must be because|might be because)\b", re.I
)
_MORE_THAN_ONE = re.compile(
    r"\b(also|another issue|second issue|additionally|plus another|and another)\b", re.I
)
_NUMBERED = re.compile(r"^\s*\d+[.)]\s+\S", re.M)
_HAS_DIGIT = re.compile(r"\d")


@dataclass
class Check:
    id: str
    level: str  # fix | tip | good
    message: str
    field: str | None = None
    lesson_key: str | None = None


def _val(body: dict[str, str], key: str) -> str:
    v = str(body.get(key) or "").strip()
    return "" if v == NOT_PROVIDED else v


def _norm(s: str) -> str:
    s = s.removeprefix(PROPOSED).strip().lower()
    return re.sub(r"[\s.!]+", " ", s).strip()


def check_ticket(ticket_type: str, fields_def: list[dict], body: dict[str, str]) -> list[Check]:
    keys = {fd["key"] for fd in fields_def}
    labels = {fd["key"]: fd["label"] for fd in fields_def}
    out: list[Check] = []

    # 1. Required fields left empty.
    missing = [fd["key"] for fd in fields_def if fd.get("required") and not _val(body, fd["key"])]
    if missing:
        names = ", ".join(labels[k] for k in missing)
        out.append(
            Check(
                "required_missing",
                "fix",
                f"Not provided yet: {names}. If you truly do not know, keep 'Not provided' and say in the "
                "notes how you will find out.",
                missing[0],
                L_WRITING,
            )
        )
    else:
        out.append(Check("required_missing", "good", "Every required field is filled in.", None, L_WRITING))

    # 2. Personal data or secrets.
    matches = scan_fields({k: v for k, v in body.items() if isinstance(v, str)})
    if matches:
        kinds = sorted({m.label for m in matches})
        out.append(
            Check(
                "sensitive",
                "fix",
                f"Looks like {', '.join(kinds)}. Replace with test data or mask it before sharing.",
                matches[0].field,
                L_PRIVACY,
            )
        )
    else:
        out.append(Check("sensitive", "good", "No personal data or secrets were detected.", None, L_PRIVACY))

    # 3-5. Title.
    title = _val(body, "title")
    if "title" in keys and title:
        bare = re.sub(r"^\s*\[[^\]]*\]\s*", "", title)
        words = re.findall(r"[\w'-]+", bare)
        if len(words) < 4 or (_VAGUE_TITLE.search(bare) and len(words) < 6):
            out.append(
                Check(
                    "title_vague",
                    "fix",
                    "The title is too general to search for. Say what is wrong and when, e.g. "
                    "'Medicine price not refreshed after service date change'.",
                    "title",
                    L_WRITING,
                )
            )
        if ticket_type == "defect" and not title.lstrip().startswith("[") and _val(body, "module"):
            out.append(
                Check(
                    "title_module",
                    "tip",
                    "Start the title with the module in brackets, e.g. '[Claims] …', so it sorts and "
                    "filters well.",
                    "title",
                    L_WRITING,
                )
            )
        if len(title) > 100:
            out.append(
                Check(
                    "title_long",
                    "tip",
                    "The title is over 100 characters. Keep it to one line; details go in Issue.",
                    "title",
                    L_WRITING,
                )
            )

    # 6. Environment with a build or version.
    env = _val(body, "environment")
    if "environment" in keys and env:
        if _HAS_DIGIT.search(env):
            out.append(
                Check(
                    "environment_build",
                    "good",
                    "Environment includes a build or version.",
                    None,
                    L_GIT,
                )
            )
        else:
            out.append(
                Check(
                    "environment_build",
                    "tip",
                    "Add the build or version (e.g. 'UAT, build 3.2.1'), so the fix can be matched to it.",
                    "environment",
                    L_GIT,
                )
            )

    # 7-8. Steps.
    steps = _val(body, "steps_to_reproduce")
    if "steps_to_reproduce" in keys and steps:
        if len(_NUMBERED.findall(steps)) >= 2:
            out.append(Check("steps_numbered", "good", "Steps are numbered, one per line.", None, L_WRITING))
        else:
            out.append(
                Check(
                    "steps_numbered",
                    "tip",
                    "Number the steps, one action per line, so someone else can follow them exactly.",
                    "steps_to_reproduce",
                    L_WRITING,
                )
            )
        if m := _VAGUE_STEP.search(steps):
            out.append(
                Check(
                    "steps_vague",
                    "tip",
                    f"'{m.group(0)}' hides a step. Write out what you actually did.",
                    "steps_to_reproduce",
                    L_WRITING,
                )
            )

    # 9. Actual result specific enough.
    actual = _val(body, "actual_result")
    if "actual_result" in keys and actual and _VAGUE_RESULT.search(actual) and len(actual) < 40:
        out.append(
            Check(
                "actual_vague",
                "fix",
                "Describe exactly what you saw: the message text, the value shown, or the status code.",
                "actual_result",
                L_DEVTOOLS,
            )
        )

    # 10-11. Expected result.
    expected = _val(body, "expected_result")
    if "expected_result" in keys and expected:
        if actual and _norm(expected) == _norm(actual):
            out.append(
                Check(
                    "expected_same_as_actual",
                    "fix",
                    "Expected and actual results say the same thing, so this does not show a defect.",
                    "expected_result",
                    L_WRITING,
                )
            )
        if expected.startswith(PROPOSED):
            out.append(
                Check(
                    "expected_proposed",
                    "tip",
                    "The expected result is your proposal. Confirm it against a requirement or rule, or keep "
                    "'Proposed' and raise a clarification.",
                    "expected_result",
                    L_AC,
                )
            )
        else:
            out.append(
                Check(
                    "expected_proposed",
                    "good",
                    "Expected result is marked as a confirmed rule.",
                    None,
                    L_AC,
                )
            )

    # 12. Evidence.
    if "ss_video" in keys:
        if _val(body, "ss_video"):
            out.append(Check("evidence", "good", "Evidence is attached or linked.", None, L_PRIVACY))
        else:
            out.append(
                Check(
                    "evidence",
                    "tip",
                    "Add a screenshot or recording, cropped and redacted to what proves the problem.",
                    "ss_video",
                    L_PRIVACY,
                )
            )

    # 13-15. Wording across the whole ticket.
    text_fields = [(k, _val(body, k)) for k in keys if _val(body, k)]
    if hit := next(((k, m) for k, v in text_fields if (m := _OPINION.search(v))), None):
        out.append(
            Check(
                "opinion",
                "tip",
                f"'{hit[1].group(0)}' reads as an opinion or frustration. Stick to what you observed.",
                hit[0],
                L_WRITING,
            )
        )
    if hit := next(
        (
            (k, m)
            for k, v in text_fields
            if k not in ("additional_notes", "notes") and (m := _GUESS.search(v))
        ),
        None,
    ):
        out.append(
            Check(
                "guess",
                "tip",
                f"'{hit[1].group(0)}' is a guess about the cause. Move it to Additional Notes as an "
                "assumption.",
                hit[0],
                L_ROOT,
            )
        )
    issue = _val(body, "issue") or _val(body, "description") or _val(body, "finding")
    if issue and (m := _MORE_THAN_ONE.search(issue)):
        out.append(
            Check(
                "more_than_one",
                "tip",
                f"'{m.group(0)}' may mean more than one problem. Use one ticket per problem and link them.",
                "issue" if "issue" in keys else None,
                L_WRITING,
            )
        )

    order = {"fix": 0, "tip": 1, "good": 2}
    return sorted(out, key=lambda c: order[c.level])


def as_dicts(checks: list[Check]) -> list[dict]:
    return [asdict(c) for c in checks]
