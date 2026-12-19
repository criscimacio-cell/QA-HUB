"""Checks on AI output: remove what the AI invented (threat T-03, AC03).

The prompt asks the model not to invent facts; these rules enforce it, because the
owner's benchmark showed the model inventing reproduction steps from one sentence.
"""

from __future__ import annotations

import re

NOT_PROVIDED = "Not provided"
_WORD = re.compile(r"[a-zA-Z\u00C0-\u024F]{4,}|\d+")
_NUMBERED_ITEM = re.compile(r"(?:^|\s)\d+[.)]\s")
_SEQUENCE_WORD = re.compile(r"\b(then|after that|afterwards|next|finally|pagkatapos|tapos|saka)\b", re.I)


def describes_steps(text: str) -> bool:
    """True only for an ordered sequence: two or more numbered items, or sequence words.

    One action ("I changed the date") is an observation, not steps to reproduce.
    """
    return len(_NUMBERED_ITEM.findall(text)) >= 2 or bool(_SEQUENCE_WORD.search(text))


# Fields whose value must come from the user, never from the model.
MUST_APPEAR_IN_INPUT = (
    "environment",
    "module",
    "ss_video",
    "evidence",
    "build_env",
    "counts",
    "defect_reference",
    "date",
    "release",
)
STEP_FIELDS = ("steps_to_reproduce",)


def _words(text: str) -> set[str]:
    return {w.lower() for w in _WORD.findall(text)}


def guard_fields(fields: dict[str, str], user_input: str) -> tuple[dict[str, str], list[str]]:
    """Returns (cleaned fields, notes explaining what was removed)."""
    notes: list[str] = []
    source = user_input.lower()
    source_words = _words(user_input)
    cleaned = dict(fields)

    for key in MUST_APPEAR_IN_INPUT:
        value = (cleaned.get(key) or "").strip()
        if value and value != NOT_PROVIDED and value.lower() not in source:
            cleaned[key] = NOT_PROVIDED
            notes.append(f"Removed the AI's '{key}' value: it was not in your input.")

    for key in STEP_FIELDS:
        value = (cleaned.get(key) or "").strip()
        if not value or value == NOT_PROVIDED:
            continue
        if not describes_steps(user_input):
            cleaned[key] = NOT_PROVIDED
            notes.append("Removed the AI's steps to reproduce: you did not describe any steps.")
            continue
        kept = []
        for line in [ln for ln in value.splitlines() if ln.strip()]:
            words = _words(re.sub(r"^\s*\d+[.)]\s*", "", line))
            if not words or len(words & source_words) / len(words) >= 0.6:
                kept.append(line)
        if len(kept) < len([ln for ln in value.splitlines() if ln.strip()]):
            notes.append("Removed AI steps that used words not in your input.")
        cleaned[key] = "\n".join(kept) if kept else NOT_PROVIDED
    return cleaned, notes
