"""GET /api/v1/health: database and local AI status. AI problems never fail this call."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app import APP_VERSION
from app.api.settings import read_settings
from app.db import connect, schema_version
from app.services.ollama_probe import AiHealth, probe

router = APIRouter(prefix="/api/v1", tags=["health"])


class DbHealth(BaseModel):
    status: Literal["ok", "error"]
    schema_version: int | None


class Health(BaseModel):
    status: Literal["ok", "error"]
    app_version: str
    db: DbHealth
    ai: AiHealth | None


@router.get("/health", response_model=Health)
async def health(request: Request):
    config = request.app.state.config
    try:
        conn = connect(config.db_path)
        try:
            conn.execute("SELECT 1").fetchone()
            settings = read_settings(conn)
            version = schema_version(conn)
        finally:
            conn.close()
    except Exception:  # health must answer whatever failed (missing file, corruption, ...)
        body = Health(
            status="error",
            app_version=APP_VERSION,
            db=DbHealth(status="error", schema_version=None),
            ai=None,
        )
        return JSONResponse(body.model_dump(), status_code=503)

    ai = await probe(
        config.ollama_url,
        settings.ai_model,
        settings.ai_enabled,
        transport=request.app.state.ollama_transport,
    )
    return Health(
        status="ok",
        app_version=APP_VERSION,
        db=DbHealth(status="ok", schema_version=version),
        ai=ai,
    )
