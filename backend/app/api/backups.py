"""Backups: create, list, download, verify, upload and restore."""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field

from app import APP_VERSION
from app.db import Conn, migrate, schema_version
from app.errors import ApiError
from app.services import backup as svc

router = APIRouter(prefix="/api/v1/backups", tags=["backups"])


class BackupOut(BaseModel):
    name: str
    size_bytes: int
    created_at: str


class BackupList(BaseModel):
    items: list[BackupOut]


class VerifyIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)


class CheckOut(BaseModel):
    name: str
    ok: bool
    detail: str


class VerifyOut(BaseModel):
    name: str
    valid: bool
    checks: list[CheckOut]
    manifest: dict | None


def _path_or_404(request: Request, name: str):
    try:
        return svc.resolve_backup(request.app.state.config.backups_dir, name)
    except FileNotFoundError:
        raise ApiError(404, "not_found", "No backup with that name.") from None


@router.post("", response_model=BackupOut, status_code=201)
async def create_backup(request: Request) -> BackupOut:
    config = request.app.state.config
    try:
        info = await run_in_threadpool(
            svc.create_backup, config.db_path, config.backups_dir, APP_VERSION, config.attachments_dir
        )
    except svc.BackupError as exc:
        raise ApiError(500, "backup_failed", str(exc)) from exc
    return BackupOut(**asdict(info))


@router.get("", response_model=BackupList)
def list_backups(request: Request) -> BackupList:
    items = svc.list_backups(request.app.state.config.backups_dir)
    return BackupList(items=[BackupOut(**asdict(i)) for i in items])


@router.get("/{name}/download")
def download_backup(request: Request, name: str) -> FileResponse:
    path = _path_or_404(request, name)
    return FileResponse(path, media_type="application/zip", filename=path.name)


@router.post("/verify", response_model=VerifyOut)
async def verify_backup(request: Request, body: VerifyIn, conn: Conn) -> VerifyOut:
    path = _path_or_404(request, body.name)
    current = schema_version(conn)
    try:
        result = await run_in_threadpool(svc.verify_backup, path, current)
    except svc.NotABackupError as exc:
        raise ApiError(422, "invalid_backup", str(exc)) from exc
    return VerifyOut(
        name=result.name,
        valid=result.valid,
        checks=[CheckOut(**asdict(c)) for c in result.checks],
        manifest=result.manifest,
    )


@router.post("/upload", response_model=BackupOut, status_code=201)
async def upload_backup(request: Request, conn: Conn) -> BackupOut:
    """Raw zip body (application/zip). Checked at once: a file that fails verification is deleted
    and refused, so the backup list never holds a damaged file that only fails at restore time."""
    chunks = [chunk async for chunk in request.stream()]
    backups_dir = request.app.state.config.backups_dir
    try:
        info = await run_in_threadpool(svc.save_upload, backups_dir, chunks)
    except svc.NotABackupError as exc:
        raise ApiError(422, "invalid_backup", str(exc)) from exc
    path = backups_dir / info.name
    try:
        result = await run_in_threadpool(svc.verify_backup, path, schema_version(conn))
    except svc.NotABackupError as exc:
        path.unlink(missing_ok=True)
        raise ApiError(422, "invalid_backup", str(exc)) from exc
    if not result.valid:
        path.unlink(missing_ok=True)
        failed = [c for c in result.checks if not c.ok]
        raise ApiError(
            422,
            "invalid_backup",
            "The file is not a usable QA Companion backup, so it was not kept.",
            [{"field": c.name, "issue": c.detail} for c in failed],
        )
    return BackupOut(**asdict(info))


class RestoreIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    confirm: bool = Field(description="Must be true: restoring replaces all current data.")


@router.post("/restore")
async def restore_backup(request: Request, body: RestoreIn) -> dict:
    if not body.confirm:
        raise ApiError(
            422, "confirmation_required", "Set confirm to true. Restoring replaces all current data."
        )
    config = request.app.state.config
    path = _path_or_404(request, body.name)
    try:
        result = await run_in_threadpool(
            svc.restore_backup, path, config.db_path, config.attachments_dir, migrate
        )
    except svc.NotABackupError as exc:
        raise ApiError(422, "invalid_backup", str(exc)) from exc
    except svc.RestoreError as exc:
        raise ApiError(422, "restore_failed", str(exc)) from exc
    return {
        **asdict(result),
        "message": "Restored. Your previous data was kept as " + result.pre_restore_copy + ".",
    }
