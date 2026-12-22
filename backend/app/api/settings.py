"""GET/PATCH /api/v1/settings."""

from __future__ import annotations

import sqlite3
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt

from app.db import Conn, schema_version
from app.errors import ApiError

router = APIRouter(prefix="/api/v1/settings", tags=["settings"])

Theme = Literal["light", "dark", "system"]
Accent = Literal["crimson", "plum", "indigo", "petrol", "graphite", "green"]
# Ollama model names: letters, digits, and . _ : / - (e.g. qwen3:4b-instruct-2507-q4_K_M).
ModelName = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$")]


class Settings(BaseModel):
    theme: Theme
    accent: Accent
    ai_enabled: bool
    ai_model: str
    ai_timeout_s: int
    ai_vision_model: str
    schema_version: int
    updated_at: str


class SettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    theme: Theme | None = None
    accent: Accent | None = None
    ai_enabled: StrictBool | None = None
    ai_model: ModelName | None = None
    ai_timeout_s: Annotated[StrictInt, Field(ge=5, le=300)] | None = None
    ai_vision_model: ModelName | None = None


def read_settings(conn: sqlite3.Connection) -> Settings:
    row = conn.execute(
        "SELECT theme, accent, ai_enabled, ai_model, ai_timeout_s, ai_vision_model, updated_at FROM settings"
        " WHERE id = 'singleton'"
    ).fetchone()
    if row is None:
        raise ApiError(500, "internal_error", "Settings row is missing.")
    return Settings(
        theme=row["theme"],
        accent=row["accent"],
        ai_enabled=bool(row["ai_enabled"]),
        ai_model=row["ai_model"],
        ai_timeout_s=row["ai_timeout_s"],
        ai_vision_model=row["ai_vision_model"],
        schema_version=schema_version(conn),
        updated_at=row["updated_at"],
    )


@router.get("", response_model=Settings)
def get_settings(conn: Conn) -> Settings:
    return read_settings(conn)


@router.patch("", response_model=Settings)
def patch_settings(patch: SettingsPatch, conn: Conn) -> Settings:
    changes = {k: getattr(patch, k) for k in patch.model_fields_set}
    nulls = [k for k, v in changes.items() if v is None]
    if nulls:
        raise ApiError(
            422,
            "validation_error",
            "Settings cannot be set to null.",
            [{"field": k, "issue": "null not allowed"} for k in nulls],
        )
    if not changes:
        raise ApiError(422, "validation_error", "No settings to change.")
    if "ai_enabled" in changes:
        changes["ai_enabled"] = int(changes["ai_enabled"])
    # Column names come from the fixed SettingsPatch fields above, never from user input.
    assignments = ", ".join(f"{k} = ?" for k in changes)
    conn.execute(
        f"UPDATE settings SET {assignments},"  # noqa: S608
        " updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 'singleton'",
        list(changes.values()),
    )
    return read_settings(conn)
