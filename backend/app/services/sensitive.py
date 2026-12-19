"""Warn before saving text that looks like patient data or a secret (14_SECURITY_PRIVACY.md).

A safety net, not a guarantee: false positives are fine, silent saving is not.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("email", "Email address", re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")),
    (
        "ph_mobile",
        "Philippine mobile number",
        re.compile(r"(?<!\d)(?:\+63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}(?!\d)"),
    ),
    ("health_id", "12-digit ID (PhilHealth-style)", re.compile(r"(?<!\d)\d{2}-?\d{9}-?\d(?!\d)")),
    (
        "birth_date",
        "Date of birth",
        re.compile(r"\b(?:dob|date of birth|birth\s?date|bday|birthday)\b\s*[:=]?\s*\S+", re.I),
    ),
    ("bearer", "Bearer token", re.compile(r"\bBearer\s+[A-Za-z0-9._~+/=-]{8,}")),
    ("jwt", "JWT token", re.compile(r"\beyJ[\w-]{5,}\.[\w-]{5,}\.[\w-]{5,}")),
    ("private_key", "Private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("password", "Password", re.compile(r"\b(?:password|passwd|pwd)\s*[:=]\s*\S+", re.I)),
    (
        "api_key",
        "API key or secret",
        re.compile(r"\b(?:api[_-]?key|secret|access[_-]?token)\s*[:=]\s*\S{6,}", re.I),
    ),
]


@dataclass
class Match:
    kind: str
    label: str
    excerpt: str
    field: str | None = None


def _mask(text: str) -> str:
    if len(text) <= 6:
        return text[0] + "…"
    return f"{text[:3]}…{text[-2:]}"


def scan_text(text: str, field: str | None = None) -> list[Match]:
    found: list[Match] = []
    for kind, label, pattern in _PATTERNS:
        for m in pattern.finditer(text or ""):
            found.append(Match(kind, label, _mask(m.group(0)), field))
    return found


def scan_fields(fields: dict[str, str]) -> list[Match]:
    out: list[Match] = []
    for key, value in fields.items():
        if isinstance(value, str):
            out.extend(scan_text(value, key))
    return out
