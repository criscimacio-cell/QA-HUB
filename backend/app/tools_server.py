"""A second local listener for page tools (My tools), on 127.0.0.1:<port + 1>.

Page tools are the user's own HTML/JS files. Serving them from a different origin than the app
keeps them apart from QA Companion: a different origin cannot call the app's API (the app refuses
other origins) or read its storage, yet the tool keeps its own browser storage (e.g. a saved
history in localStorage) and runs unchanged, inline scripts included.

Headers added to every response:
- connect-src 'self': a tool cannot send data to the internet (local-only rule).
- frame-ancestors: only QA Companion may show it in a frame.
"""

from __future__ import annotations

import logging
import mimetypes
import socket
import threading
from pathlib import Path

import uvicorn
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import FileResponse, PlainTextResponse, Response
from starlette.routing import Route

from app.services import my_tools as svc

log = logging.getLogger("qa_companion")


def build_tools_app(data_dir: Path, tools_port: int, app_port: int) -> Starlette:
    allowed_hosts = {f"127.0.0.1:{tools_port}", f"localhost:{tools_port}"}
    app_origins = f"http://127.0.0.1:{app_port} http://localhost:{app_port}"
    csp = (
        "connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; "
        f"frame-ancestors {app_origins}"
    )
    headers = {
        "content-security-policy": csp,
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "cache-control": "no-cache",
    }

    async def serve(request: Request) -> Response:
        if request.headers.get("host") not in allowed_hosts:
            return PlainTextResponse("Requests must be addressed to 127.0.0.1.", status_code=403)
        if request.method not in {"GET", "HEAD"}:
            return PlainTextResponse("Only GET is allowed here.", status_code=405)
        tool_id = request.path_params["tool_id"]
        rel = request.path_params.get("path") or ""
        tool = svc.get_tool(data_dir, tool_id)
        if tool is None or not tool.ok or tool.manifest is None or tool.manifest.kind != "page":
            return PlainTextResponse("No such page tool.", status_code=404, headers=headers)
        folder = tool.folder.resolve()
        target = (folder / (rel or tool.manifest.entry)).resolve()
        if folder not in target.parents or not target.is_file() or target.name == svc.MANIFEST:
            return PlainTextResponse("Not found.", status_code=404, headers=headers)
        media = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        return FileResponse(target, media_type=media, headers=headers)

    return Starlette(
        routes=[
            Route("/{tool_id}/{path:path}", serve, methods=["GET", "HEAD", "POST", "PUT", "DELETE"]),
            Route("/{tool_id}", serve, methods=["GET", "HEAD"]),
        ]
    )


def port_free(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, port))
        except OSError:
            return False
        return True


def start_tools_server(data_dir: Path, tools_port: int, app_port: int) -> bool:
    """Serve page tools in a background thread. Returns False if the port is taken."""
    if not port_free(tools_port):
        log.warning("Tools port %s is in use: page tools (My tools) are unavailable.", tools_port)
        return False
    config = uvicorn.Config(
        build_tools_app(data_dir, tools_port, app_port),
        host="127.0.0.1",
        port=tools_port,
        access_log=False,
        log_level="warning",
    )
    server = uvicorn.Server(config)
    threading.Thread(target=server.run, name="tools-server", daemon=True).start()
    return True
