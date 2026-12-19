"""Create and verify backups (docs/planning/12_DATA_MODEL.md, "Backup format").

A backup is a zip with:
  manifest.json      format, versions, creation time, SHA-256 of every file
  qa_companion.db    a consistent copy made with VACUUM INTO (safe while the app runs)
  attachments/<sha>  every stored attachment, named by its SHA-256 (Phase 5)

Verifying a backup reads it and changes nothing. Restoring always verifies first and keeps
a copy of the current database (qa_companion.db.pre-restore) so a restore can be undone.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import tempfile
import threading
import zipfile
import zlib
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath

from app.db import connect, schema_version

FORMAT = "qa-companion-backup"
FORMAT_VERSION = 1
DB_NAME = "qa_companion.db"
NAME_PATTERN = re.compile(r"^qa-companion-backup-\d{8}-\d{6}(-\d{1,3})?\.zip$")
MAX_UNCOMPRESSED_BYTES = 2 * 1024**3  # guard against zip bombs
MAX_ENTRIES = 10_000

_lock = threading.Lock()


class BackupError(RuntimeError):
    pass


class NotABackupError(ValueError):
    pass


@dataclass
class BackupInfo:
    name: str
    size_bytes: int
    created_at: str


@dataclass
class Check:
    name: str
    ok: bool
    detail: str


@dataclass
class VerifyResult:
    name: str
    valid: bool
    checks: list[Check] = field(default_factory=list)
    manifest: dict | None = None


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def integrity_check(db_file: Path) -> str:
    """Return 'ok' or SQLite's description of the problem. Opens read-only."""
    try:
        conn = sqlite3.connect(f"file:{db_file}?mode=ro", uri=True)
        try:
            rows = conn.execute("PRAGMA integrity_check").fetchall()
        finally:
            conn.close()
    except sqlite3.Error as exc:
        return f"cannot open database: {exc}"
    result = "; ".join(str(r[0]) for r in rows)
    return "ok" if result == "ok" else result


def _unique_name(backups_dir: Path, now: datetime) -> str:
    base = f"qa-companion-backup-{now:%Y%m%d-%H%M%S}"
    name = f"{base}.zip"
    n = 2
    while (backups_dir / name).exists():
        name = f"{base}-{n}.zip"
        n += 1
    return name


_SHA_NAME = re.compile(r"^[0-9a-f]{64}$")


def _attachment_blobs(attachments_dir: Path | None) -> list[Path]:
    if attachments_dir is None or not attachments_dir.is_dir():
        return []
    return sorted(p for p in attachments_dir.rglob("*") if p.is_file() and _SHA_NAME.match(p.name))


def create_backup(
    db_path: Path, backups_dir: Path, app_version: str, attachments_dir: Path | None = None
) -> BackupInfo:
    backups_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    with _lock, tempfile.TemporaryDirectory(dir=backups_dir, prefix=".tmp-") as tmp:
        tmp_dir = Path(tmp)
        copy = tmp_dir / DB_NAME
        conn = connect(db_path)
        try:
            version = schema_version(conn)
            conn.execute("VACUUM INTO ?", (str(copy),))
        except sqlite3.Error as exc:
            raise BackupError(f"Could not copy the database: {exc}") from exc
        finally:
            conn.close()

        result = integrity_check(copy)
        if result != "ok":
            raise BackupError(f"The database copy failed its integrity check: {result}")

        now = datetime.now(UTC)
        manifest = {
            "format": FORMAT,
            "format_version": FORMAT_VERSION,
            "app_version": app_version,
            "schema_version": version,
            "created_at": now.isoformat(timespec="seconds").replace("+00:00", "Z"),
            "files": [{"path": DB_NAME, "sha256": _sha256(copy), "size_bytes": copy.stat().st_size}],
        }
        blobs = _attachment_blobs(attachments_dir)
        for blob in blobs:
            manifest["files"].append(
                {"path": f"attachments/{blob.name}", "sha256": blob.name, "size_bytes": blob.stat().st_size}
            )
        name = _unique_name(backups_dir, now)
        tmp_zip = tmp_dir / name
        with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manifest.json", json.dumps(manifest, indent=2))
            zf.write(copy, DB_NAME)
            zf.writestr("attachments/", "")
            for blob in blobs:
                zf.write(blob, f"attachments/{blob.name}")
        # Atomic: the backup appears complete or not at all.
        os.replace(tmp_zip, backups_dir / name)

    final = backups_dir / name
    return BackupInfo(name=name, size_bytes=final.stat().st_size, created_at=manifest["created_at"])


def list_backups(backups_dir: Path) -> list[BackupInfo]:
    if not backups_dir.is_dir():
        return []
    items = []
    for path in backups_dir.iterdir():
        if path.is_file() and NAME_PATTERN.match(path.name):
            stat = path.stat()
            created = datetime.fromtimestamp(stat.st_mtime, UTC)
            items.append(
                BackupInfo(
                    name=path.name,
                    size_bytes=stat.st_size,
                    created_at=created.isoformat(timespec="seconds").replace("+00:00", "Z"),
                )
            )
    return sorted(items, key=lambda b: (b.created_at, b.name), reverse=True)


def resolve_backup(backups_dir: Path, name: str) -> Path:
    """Map a user-supplied name to a file in backups_dir; never a path elsewhere."""
    if not NAME_PATTERN.match(name):
        raise FileNotFoundError(name)
    path = backups_dir / name
    if not path.is_file():
        raise FileNotFoundError(name)
    return path


def _safe_member(name: str) -> bool:
    p = PurePosixPath(name)
    return not p.is_absolute() and ".." not in p.parts and "\\" not in name


def verify_backup(path: Path, current_schema_version: int) -> VerifyResult:
    result = VerifyResult(name=path.name, valid=False)
    checks = result.checks

    if not zipfile.is_zipfile(path):
        raise NotABackupError("The file is not a zip archive.")

    try:
        zf = zipfile.ZipFile(path)
    except zipfile.BadZipFile as exc:
        raise NotABackupError(f"The zip archive is damaged: {exc}") from exc

    with zf:
        infos = zf.infolist()
        names = [i.filename for i in infos]
        total = sum(i.file_size for i in infos)
        size_ok = len(infos) <= MAX_ENTRIES and total <= MAX_UNCOMPRESSED_BYTES
        checks.append(Check("size_limits", size_ok, f"{len(infos)} entries, {total} bytes uncompressed"))
        unsafe = [n for n in names if not _safe_member(n)]
        checks.append(Check("safe_paths", not unsafe, "ok" if not unsafe else f"unsafe paths: {unsafe}"))
        if not size_ok or unsafe:
            return result

        try:
            manifest = json.loads(zf.read("manifest.json"))
            if not isinstance(manifest, dict):
                raise ValueError("manifest is not an object")
        except KeyError:
            checks.append(Check("manifest", False, "manifest.json is missing"))
            return result
        except ValueError as exc:
            checks.append(Check("manifest", False, f"manifest.json is not valid JSON: {exc}"))
            return result
        result.manifest = manifest

        fmt_ok = manifest.get("format") == FORMAT and manifest.get("format_version") == FORMAT_VERSION
        checks.append(
            Check(
                "manifest",
                fmt_ok,
                "ok" if fmt_ok else "not a QA Companion backup or unknown format version",
            )
        )
        if not fmt_ok:
            return result

        backup_schema = manifest.get("schema_version")
        schema_ok = isinstance(backup_schema, int) and 0 < backup_schema <= current_schema_version
        checks.append(
            Check(
                "schema_version",
                schema_ok,
                f"backup {backup_schema}, app {current_schema_version}"
                + ("" if schema_ok else " (backup is newer than this app or invalid)"),
            )
        )

        files = manifest.get("files")
        listed = {f.get("path") for f in files} if isinstance(files, list) else set()
        if DB_NAME not in listed:
            checks.append(Check("files", False, f"{DB_NAME} is not listed in the manifest"))
            return result

        with tempfile.TemporaryDirectory(prefix="qa-verify-") as tmp:
            all_files_ok = True
            for entry in files:
                rel = entry.get("path")
                if not isinstance(rel, str) or rel not in names or not _safe_member(rel):
                    checks.append(Check(f"file:{rel}", False, "listed but missing from the zip"))
                    all_files_ok = False
                    continue
                target = Path(tmp) / PurePosixPath(rel).name
                try:
                    _copy_member(zf, rel, target)
                except (zipfile.BadZipFile, zlib.error, OSError, EOFError) as exc:
                    # A damaged compressed stream is a failed check, not a server error.
                    checks.append(Check(f"file:{rel}", False, f"cannot be read: {exc}"))
                    all_files_ok = False
                    continue
                sha_ok = _sha256(target) == entry.get("sha256")
                size_ok = target.stat().st_size == entry.get("size_bytes")
                ok = sha_ok and size_ok
                all_files_ok &= ok
                checks.append(
                    Check(
                        f"file:{rel}",
                        ok,
                        "hash and size match" if ok else ("hash mismatch" if not sha_ok else "size mismatch"),
                    )
                )
            db_file = Path(tmp) / DB_NAME
            db_result = integrity_check(db_file) if db_file.exists() else "database file could not be read"
            checks.append(Check("database_integrity", db_result == "ok", db_result))

    result.valid = schema_ok and all_files_ok and all(c.ok for c in checks)
    return result


def _copy_member(zf: zipfile.ZipFile, member: str, target: Path) -> None:
    with zf.open(member) as src, target.open("wb") as dst:
        for chunk in iter(lambda: src.read(1024 * 1024), b""):
            dst.write(chunk)


@dataclass
class RestoreResult:
    name: str
    schema_version_before: int
    schema_version_after: int
    attachments_restored: int
    pre_restore_copy: str


def restore_backup(path: Path, db_path: Path, attachments_dir: Path, migrate_fn) -> RestoreResult:
    """Replace the live database with the backup's copy.

    Order: verify → keep a pre-restore copy of the current database → copy attachments in
    (existing files are kept, so the pre-restore copy still has its files) → replace the
    database with SQLite's online backup API → apply migrations to bring an older backup up
    to date. Raises RestoreError when anything fails before the database is replaced.
    """
    with _lock:
        live = connect(db_path)
        try:
            current = schema_version(live)
            check = verify_backup(path, current)
            if not check.valid:
                failed = [f"{c.name}: {c.detail}" for c in check.checks if not c.ok]
                raise RestoreError(
                    "The backup failed verification: " + "; ".join(failed or ["unknown problem"])
                )
            pre = db_path.with_name(db_path.name + ".pre-restore")
            pre.unlink(missing_ok=True)
            live.execute("VACUUM INTO ?", (str(pre),))
            restored = 0
            with zipfile.ZipFile(path) as zf, tempfile.TemporaryDirectory(prefix="qa-restore-") as tmp:
                attachments_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
                for entry in check.manifest["files"]:
                    rel = entry["path"]
                    if rel == DB_NAME:
                        continue
                    name = PurePosixPath(rel).name
                    if not rel.startswith("attachments/") or not _SHA_NAME.match(name):
                        continue
                    target = attachments_dir / name
                    if target.exists():
                        continue
                    part = target.with_suffix(".part")
                    _copy_member(zf, rel, part)
                    os.replace(part, target)
                    restored += 1
                src_file = Path(tmp) / DB_NAME
                _copy_member(zf, DB_NAME, src_file)
                src = sqlite3.connect(src_file)
                try:
                    src.backup(live)
                finally:
                    src.close()
            after = migrate_fn(live)
        except sqlite3.Error as exc:
            raise RestoreError(f"The database could not be restored: {exc}") from exc
        finally:
            live.close()
    return RestoreResult(path.name, current, after, restored, pre.name)


class RestoreError(RuntimeError):
    pass


MAX_UPLOAD_BYTES = 1024**3


def save_upload(backups_dir: Path, chunks) -> BackupInfo:
    """Store an uploaded backup zip under a new backup name. The caller verifies it afterwards."""
    backups_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, tmp_name = tempfile.mkstemp(dir=backups_dir, prefix=".upload-")
    tmp = Path(tmp_name)
    try:
        size = 0
        with os.fdopen(fd, "wb") as fh:
            for chunk in chunks:
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise NotABackupError("The file is larger than 1 GB.")
                fh.write(chunk)
        if not zipfile.is_zipfile(tmp):
            raise NotABackupError("The file is not a zip archive.")
        with _lock:
            name = _unique_name(backups_dir, datetime.now(UTC))
            os.replace(tmp, backups_dir / name)
    finally:
        tmp.unlink(missing_ok=True)
    final = backups_dir / name
    created = datetime.fromtimestamp(final.stat().st_mtime, UTC)
    return BackupInfo(
        name, final.stat().st_size, created.isoformat(timespec="seconds").replace("+00:00", "Z")
    )
