"""Application factory."""

from __future__ import annotations

import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse, Response
from fastapi.staticfiles import StaticFiles

from app import APP_VERSION
from app.api import academy as academy_api
from app.api import backups as backups_api
from app.api import files as files_api
from app.api import health as health_api
from app.api import labs as labs_api
from app.api import my_tools as my_tools_api
from app.api import settings as settings_api
from app.api import templates as templates_api
from app.api import testsuites as testsuites_api
from app.api import tickets as tickets_api
from app.api import tools as tools_api
from app.config import Config, load_config
from app.db import connect, init_database
from app.errors import ApiError, install_error_handlers
from app.logging_setup import setup_logging
from app.security import LocalOnlyMiddleware
from app.services.content import load_content
from app.services.my_tools import ServerManager, clean_old_runs
from app.services.runner import Runner, RunnerConfig
from app.services.templates_builtin import seed_builtin_templates

log = logging.getLogger("qa_companion")


def create_app(
    config: Config | None = None,
    ollama_transport: httpx.AsyncBaseTransport | None = None,
    runner: Runner | None = None,
) -> FastAPI:
    """Build the app. `ollama_transport` lets tests replace the real Ollama."""
    config = config or load_config()
    config.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    setup_logging(config.logs_dir)
    # Fail at startup, not on the first request, if the database cannot be migrated.
    init_database(config.db_path)
    conn = connect(config.db_path)
    try:
        seed_builtin_templates(conn)
    finally:
        conn.close()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        log.info("QA Companion %s starting on http://%s:%s", APP_VERSION, config.host, config.port)
        clean_old_runs(config.data_dir)
        yield
        app.state.my_tool_servers.stop_all()  # never leave a tool's server running after the app
        log.info("QA Companion stopping")

    # docs_url/redoc_url are off: their pages load scripts from a public CDN (AC13).
    app = FastAPI(
        title="QA Companion",
        version=APP_VERSION,
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/v1/openapi.json",
        lifespan=lifespan,
        # FastAPI has built-in OpenTelemetry that environment variables can switch on to
        # export data. Off explicitly: no telemetry (AC13).
        telemetry={
            "tracing": False,
            "metrics": False,
            "logs": False,
            "operation_spans": False,
            "auto_configure": False,
        },
    )
    app.state.config = config
    app.state.ollama_transport = ollama_transport
    app.state.my_tool_servers = ServerManager(config.data_dir)
    app.state.tools_port = None  # set by __main__ when the page-tools listener is running
    app.state.runner = runner or Runner(RunnerConfig.from_env(os.environ), config.data_dir / "runner")
    app.state.content = load_content(config.content_dir)
    for problem in app.state.content.problems:
        log.warning("Content problem: %s", problem)
    install_error_handlers(app)
    app.include_router(health_api.router)
    app.include_router(settings_api.router)
    app.include_router(backups_api.router)
    app.include_router(templates_api.router)
    app.include_router(tickets_api.router)
    app.include_router(testsuites_api.router)
    app.include_router(academy_api.router)
    app.include_router(labs_api.router)
    app.include_router(files_api.router)
    app.include_router(tools_api.router)
    app.include_router(my_tools_api.router)
    _serve_frontend(app, config)
    app.add_middleware(
        LocalOnlyMiddleware,
        allowed_hosts=config.allowed_hosts,
        allowed_origins=config.allowed_origins,
    )
    return app


def _serve_frontend(app: FastAPI, config: Config) -> None:
    """Serve the built React app. Unknown non-API paths get index.html (client routing)."""
    dist = config.frontend_dist.resolve()
    index = dist / "index.html"
    if (dist / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> Response:
        if path == "api" or path.startswith("api/"):
            raise ApiError(404, "not_found", "No such API endpoint.")
        if not index.is_file():
            return PlainTextResponse(
                "The frontend is not built yet. Run scripts/start.sh from the repository.",
                status_code=503,
            )
        if path:
            candidate = (dist / path).resolve()
            if dist in candidate.parents and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(index, headers={"cache-control": "no-cache"})
