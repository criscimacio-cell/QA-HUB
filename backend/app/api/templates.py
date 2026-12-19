"""Ticket templates: built-ins are read-only; custom templates are copies you can edit."""

from __future__ import annotations

import json
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.api.common import get_template
from app.db import Conn
from app.errors import ApiError
from app.services.templates_builtin import TICKET_TYPES
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1/templates", tags=["templates"])
TicketType = Literal[TICKET_TYPES]  # type: ignore[valid-type]


class FieldDef(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_]{0,49}$")]
    label: Annotated[str, Field(min_length=1, max_length=80)]
    required: bool = False
    help: Annotated[str, Field(max_length=200)] = ""
    multiline: bool = True


class TemplateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, Field(min_length=1, max_length=100)]
    ticket_type: TicketType
    fields: Annotated[list[FieldDef], Field(min_length=1, max_length=30)]

    @field_validator("fields")
    @classmethod
    def unique_keys(cls, v: list[FieldDef]) -> list[FieldDef]:
        keys = [f.key for f in v]
        if len(keys) != len(set(keys)):
            raise ValueError("field keys must be unique")
        return v


@router.get("")
def list_templates(conn: Conn) -> dict:
    rows = conn.execute(
        "SELECT id FROM templates WHERE deleted_at IS NULL ORDER BY is_builtin DESC, name"
    ).fetchall()
    return {"items": [get_template(conn, r["id"]) for r in rows]}


@router.get("/{template_id}")
def read_template(template_id: str, conn: Conn) -> dict:
    return get_template(conn, template_id)


@router.post("", status_code=201)
def create_template(body: TemplateIn, conn: Conn) -> dict:
    tid, now = new_id(), now_iso()
    conn.execute(
        "INSERT INTO templates (id, name, ticket_type, fields_json, is_builtin, created_at,"
        " updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)",
        (
            tid,
            body.name,
            body.ticket_type,
            json.dumps([f.model_dump() for f in body.fields]),
            now,
            now,
        ),
    )
    return get_template(conn, tid)


@router.put("/{template_id}")
def update_template(template_id: str, body: TemplateIn, conn: Conn) -> dict:
    current = get_template(conn, template_id)
    if current["is_builtin"]:
        raise ApiError(409, "conflict", "Built-in templates cannot be changed. Copy it first.")
    conn.execute(
        "UPDATE templates SET name = ?, ticket_type = ?, fields_json = ?, updated_at = ? WHERE id = ?",
        (
            body.name,
            body.ticket_type,
            json.dumps([f.model_dump() for f in body.fields]),
            now_iso(),
            template_id,
        ),
    )
    return get_template(conn, template_id)


@router.delete("/{template_id}", status_code=204)
def delete_template(template_id: str, conn: Conn) -> None:
    if get_template(conn, template_id)["is_builtin"]:
        raise ApiError(409, "conflict", "Built-in templates cannot be deleted.")
    # Soft delete: tickets made from it keep working.
    conn.execute("UPDATE templates SET deleted_at = ? WHERE id = ?", (now_iso(), template_id))
