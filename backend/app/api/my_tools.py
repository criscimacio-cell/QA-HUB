"""My tools API: list the user's own tools, run script tools, start and stop server tools.

See app/services/my_tools.py. File inputs are uploaded one at a time as raw bodies (like
attachments), then the run is started with the other form values.
"""

from __future__ import annotations

import io
import json
import zipfile
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict

from app.errors import ApiError
from app.services import my_tools as svc
from app.util import new_id, now_iso

router = APIRouter(prefix="/api/v1/my-tools", tags=["my-tools"])

MAX_INPUT_BYTES = 500 * 1024 * 1024


def _data_dir(request: Request) -> Path:
    return request.app.state.config.data_dir


def _tools_origin(request: Request) -> str | None:
    port = getattr(request.app.state, "tools_port", None)
    return f"http://127.0.0.1:{port}" if port else None


def _tool_out(request: Request, t: svc.Tool) -> dict[str, Any]:
    m = t.manifest
    out: dict[str, Any] = {
        "id": t.id,
        "name": m.name if m else t.id,
        "description": m.description if m else "",
        "notes": m.notes if m else "",
        "kind": m.kind if m else None,
        "problems": t.problems,
        "inputs": [i.model_dump(exclude={"save_as"}) for i in m.inputs] if m else [],
        "page_url": None,
        "port": m.port if m else None,
    }
    if m and m.kind == "page":
        origin = _tools_origin(request)
        out["page_url"] = f"{origin}/{t.id}/{m.entry}" if origin else None
        if origin is None:
            out["problems"] = [*t.problems, "Page tools are unavailable: the tools port could not be opened."]
    return out


def _tool(request: Request, tool_id: str, kind: str | None = None) -> svc.Tool:
    t = svc.get_tool(_data_dir(request), tool_id)
    if t is None:
        raise ApiError(404, "not_found", "No tool with that id.")
    if not t.ok:
        raise ApiError(409, "tool_not_ready", "This tool cannot run yet: " + " ".join(t.problems))
    if kind and t.manifest and t.manifest.kind != kind:
        raise ApiError(409, "wrong_kind", f"This is a {t.manifest.kind} tool.")
    return t


@router.get("")
def list_tools(request: Request) -> dict:
    data_dir = _data_dir(request)
    return {
        "folder": str(svc.tools_dir(data_dir)),
        "items": [_tool_out(request, t) for t in svc.load_tools(data_dir)],
    }


# ---- Script runs -------------------------------------------------------------------------------


def _run_dir(request: Request, run_id: str) -> Path:
    if not run_id.replace("-", "").isalnum():
        raise ApiError(404, "not_found", "No such run.")
    d = svc.runs_dir(_data_dir(request)) / run_id
    if not (d / "run.json").is_file():
        raise ApiError(404, "not_found", "No such run.")
    return d


def _read_meta(d: Path) -> dict:
    return json.loads((d / "run.json").read_text(encoding="utf-8"))


def _write_meta(d: Path, meta: dict) -> None:
    (d / "run.json").write_text(json.dumps(meta), encoding="utf-8")


@router.post("/{tool_id}/runs", status_code=201)
def create_run(request: Request, tool_id: str) -> dict:
    t = _tool(request, tool_id, "script")
    run_id = new_id()
    d = svc.runs_dir(_data_dir(request)) / run_id
    (d / "work").mkdir(parents=True, mode=0o700)
    _write_meta(d, {"tool_id": t.id, "created_at": now_iso(), "uploaded": {}, "started": False})
    return {"run_id": run_id}


@router.put("/runs/{run_id}/inputs/{input_id}")
async def upload_input(
    request: Request, run_id: str, input_id: str, name: Annotated[str, Query(min_length=1, max_length=255)]
) -> dict:
    d = _run_dir(request, run_id)
    meta = _read_meta(d)
    if meta["started"]:
        raise ApiError(409, "already_started", "This run has already started.")
    t = _tool(request, meta["tool_id"], "script")
    spec = next((i for i in t.manifest.inputs if i.id == input_id and i.type == "file"), None)  # type: ignore[union-attr]
    if spec is None:
        raise ApiError(404, "not_found", "No file input with that id.")
    # The program gets the file under its own name (or the exact name its manifest asks for),
    # in the run's work folder. Only the last path part is kept: no folders, no "..".
    filename = spec.save_as or Path(name.replace("\\", "/")).name
    if not filename or filename in {".", ".."} or filename.startswith("."):
        raise ApiError(422, "validation_error", "That file name cannot be used.")
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_INPUT_BYTES:
        raise ApiError(413, "file_too_large", "The file is larger than 500 MB.")
    target = d / "work" / filename
    size = 0
    with target.open("wb") as f:
        async for chunk in request.stream():
            size += len(chunk)
            if size > MAX_INPUT_BYTES:
                f.close()
                target.unlink(missing_ok=True)
                raise ApiError(413, "file_too_large", "The file is larger than 500 MB.")
            f.write(chunk)
    meta["uploaded"][input_id] = filename
    _write_meta(d, meta)
    return {"input_id": input_id, "file": filename, "size_bytes": size}


class StartIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    values: dict[str, str] = {}


@router.post("/runs/{run_id}/start")
async def start_run(request: Request, run_id: str, body: StartIn) -> dict:
    d = _run_dir(request, run_id)
    meta = _read_meta(d)
    if meta["started"]:
        raise ApiError(409, "already_started", "This run has already started.")
    t = _tool(request, meta["tool_id"], "script")
    work = d / "work"
    uploaded = {k: str(work / v) for k, v in meta["uploaded"].items()}
    try:
        values = svc.check_values(t, body.values, uploaded)
    except svc.InputError as exc:
        raise ApiError(422, "validation_error", str(exc)) from exc
    argv = svc.build_argv(t, values, work, None)
    meta["started"] = True
    _write_meta(d, meta)
    try:
        result = await run_in_threadpool(svc.run_script, t, argv, work)
    except OSError as exc:
        raise ApiError(409, "tool_failed_to_start", f"The program could not be started: {exc}") from exc
    out = {
        "run_id": run_id,
        "exit_code": result.exit_code,
        "timed_out": result.timed_out,
        "duration_ms": result.duration_ms,
        "stdout": result.stdout,
        "stderr": result.stderr,
        "outputs": svc.list_outputs(work, set(meta["uploaded"].values())),
    }
    meta["result"] = {k: out[k] for k in ("exit_code", "timed_out", "duration_ms")}
    _write_meta(d, meta)
    return out


@router.get("/runs/{run_id}/file")
def download_output(
    request: Request, run_id: str, path: Annotated[str, Query(min_length=1, max_length=1000)]
):
    work = _run_dir(request, run_id) / "work"
    p = svc.safe_output_path(work, path)
    if p is None:
        raise ApiError(404, "not_found", "No such output file.")
    return FileResponse(p, media_type="application/octet-stream", filename=p.name)


@router.get("/runs/{run_id}/zip")
def download_all(request: Request, run_id: str) -> Response:
    d = _run_dir(request, run_id)
    meta = _read_meta(d)
    work = d / "work"
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in svc.list_outputs(work, set(meta["uploaded"].values())):
            z.write(work / f["path"], f["path"])
    return Response(
        buf.getvalue(),
        media_type="application/zip",
        headers={"content-disposition": f'attachment; filename="{meta["tool_id"]}-output.zip"'},
    )


@router.delete("/runs/{run_id}", status_code=204)
def delete_run(request: Request, run_id: str) -> Response:
    import shutil

    shutil.rmtree(_run_dir(request, run_id), ignore_errors=True)
    return Response(status_code=204)


# ---- Server tools ------------------------------------------------------------------------------


def _servers(request: Request) -> svc.ServerManager:
    return request.app.state.my_tool_servers


@router.get("/{tool_id}/server")
def server_status(request: Request, tool_id: str) -> dict:
    t = _tool(request, tool_id, "server")
    return _servers(request).status(t)


@router.post("/{tool_id}/server/start")
async def server_start(request: Request, tool_id: str) -> dict:
    t = _tool(request, tool_id, "server")
    try:
        return await run_in_threadpool(_servers(request).start, t)
    except svc.ServerError as exc:
        raise ApiError(409, "server_failed", str(exc)) from exc


@router.post("/{tool_id}/server/stop")
async def server_stop(request: Request, tool_id: str) -> dict:
    t = _tool(request, tool_id, "server")
    return await run_in_threadpool(_servers(request).stop, t)
