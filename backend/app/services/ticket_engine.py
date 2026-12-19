"""Deterministic ticket drafting and rendering (17_TEMPLATES.md, "Template-only fallback").

Same input, same output: no AI here. The AI path reuses `finalize` so its output follows
the same rules.
"""

from __future__ import annotations

import re

NOT_PROVIDED = "Not provided"
PROPOSED = "Proposed: "
_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


def _clean(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""


def suggest_title(module: str, issue: str) -> str:
    first = _SENTENCE_END.split(issue.strip(), maxsplit=1)[0].rstrip(".")
    if len(first) > 80:
        first = first[:79].rstrip() + "…"
    if not first:
        return ""
    return f"[{module}] {first}" if module else first


def to_sentence_case(title: str) -> str:
    """'Medicine Price Remains Constant' -> 'Medicine price remains constant'.

    Only changes titles where most words are capitalised; keeps acronyms (UAT, API) and a
    leading [Module] prefix as they are.
    """
    prefix = ""
    m = re.match(r"^(\[[^\]]*\]\s*)", title)
    if m:
        prefix, title = m.group(1), title[m.end() :]
    words = title.split()
    if len(words) < 3:
        return prefix + title
    capitalised = sum(1 for w in words if w[:1].isupper())
    if capitalised / len(words) < 0.6:
        return prefix + title
    out = []
    for i, w in enumerate(words):
        if w.isupper() and len(w) > 1:
            out.append(w)  # acronym
        elif i == 0:
            out.append(w[:1].upper() + w[1:])
        else:
            out.append(w[:1].lower() + w[1:])
    return prefix + " ".join(out)


def finalize(
    fields_def: list[dict], values: dict[str, object], confirmed: set[str] | None = None
) -> tuple[dict[str, str], list[str]]:
    """Apply the fallback rules. Returns (body, missing_field_keys)."""
    confirmed = confirmed or set()
    body: dict[str, str] = {}
    missing: list[str] = []
    keys = {fd["key"] for fd in fields_def}

    if "title" in keys and not _clean(values.get("title")):
        source = _clean(values.get("issue")) or next(
            (
                _clean(values.get(fd["key"]))
                for fd in fields_def
                if fd["key"] not in ("title", "module", "environment") and _clean(values.get(fd["key"]))
            ),
            "",
        )
        suggestion = suggest_title(_clean(values.get("module")), source)
        if suggestion:
            values = {**values, "title": suggestion}

    for fd in fields_def:
        key = fd["key"]
        value = _clean(values.get(key))
        if not value or value == NOT_PROVIDED:
            body[key] = NOT_PROVIDED
            if fd.get("required"):
                missing.append(key)
            continue
        if key == "expected_result" and key not in confirmed and not value.startswith(PROPOSED):
            value = PROPOSED + value
        body[key] = value
    return body, missing


def _lines(value: str) -> list[str]:
    return [ln.rstrip() for ln in value.splitlines()]


_NUMBERED = re.compile(r"^\s*(\d+)[.)]\s+(.*)$")


def render(fields_def: list[dict], body: dict[str, str], fmt: str = "plain", detail: str = "detailed") -> str:
    """fmt: plain | markdown (Jira Cloud) | wiki (Jira Server/Data Center)."""
    parts: list[str] = []
    for fd in fields_def:
        key, label = fd["key"], fd["label"]
        value = body.get(key, NOT_PROVIDED) or NOT_PROVIDED
        if detail == "concise" and value == NOT_PROVIDED and not fd.get("required"):
            continue
        lines = _lines(value)
        if fmt == "markdown":
            if len(lines) == 1:
                parts.append(f"**{label}:** {lines[0]}")
            else:
                parts.append(f"**{label}:**\n" + "\n".join(lines))
        elif fmt == "wiki":
            converted = []
            for ln in lines:
                m = _NUMBERED.match(ln)
                converted.append(f"# {m.group(2)}" if m else ln)
            parts.append(f"h3. {label}\n" + "\n".join(converted))
        else:
            if len(lines) == 1:
                parts.append(f"{label}: {lines[0]}")
            else:
                parts.append(f"{label}:\n" + "\n".join(f"  {ln}" for ln in lines))
    return "\n\n".join(parts) if fmt != "plain" else "\n".join(parts)
