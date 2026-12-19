"""Helpers shared by API modules."""

from __future__ import annotations

import json
import sqlite3

from app.errors import ApiError
from app.services.sensitive import Match


def sensitive_conflict(matches: list[Match]) -> ApiError:
    return ApiError(
        409,
        "sensitive_data_detected",
        "This text looks like it contains patient data or a secret. Remove it, or confirm "
        "that it is safe and save again.",
        [{"field": m.field, "issue": f"{m.label}: {m.excerpt}"} for m in matches],
    )


def get_template(conn: sqlite3.Connection, template_id: str, include_deleted: bool = False) -> dict:
    row = conn.execute("SELECT * FROM templates WHERE id = ?", (template_id,)).fetchone()
    if row is None or (row["deleted_at"] and not include_deleted):
        raise ApiError(404, "not_found", "Template not found.")
    return {
        "id": row["id"],
        "name": row["name"],
        "ticket_type": row["ticket_type"],
        "fields": json.loads(row["fields_json"]),
        "is_builtin": bool(row["is_builtin"]),
        "updated_at": row["updated_at"],
    }
