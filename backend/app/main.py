"""Application factory."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI

from app import APP_VERSION
from app.api import backups as backups_api
from app.api import health as health_api
from app.api import settings as settings_api
from app.config import Config, load_config
from app.db import init_database
from app.errors import install_error_handlers
from app.logging_setup import setup_logging
from app.security import LocalOnlyMiddleware

log = logging.getLogger("qa_companion")


def create_app(
    config: Config | None = None, ollama_transport: httpx.AsyncBaseTransport | None = None
) -> FastAPI:
    """Build the app. `ollama_transport` lets tests replace the real Ollama."""
    config = config or load_config()
    config.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    setup_logging(config.logs_dir)
    # Fail at startup, not on the first request, if the database cannot be migrated.
    init_database(config.db_path)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        log.info("QA Companion %s starting on http://%s:%s", APP_VERSION, config.host, config.port)
        yield
        log.info("QA Companion stopping")

    # docs_url/redoc_url are off: their pages load scripts from a public CDN (AC13).
    app = FastAPI(
        title="QA Companion",
        version=APP_VERSION,
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/v1/openapi.json",
        lifespan=lifespan,
    )
    app.state.config = config
    app.state.ollama_transport = ollama_transport
    install_error_handlers(app)
    app.include_router(health_api.router)
    app.include_router(settings_api.router)
    app.include_router(backups_api.router)
    app.add_middleware(
        LocalOnlyMiddleware,
        allowed_hosts=config.allowed_hosts,
        allowed_origins=config.allowed_origins,
    )
    return app
