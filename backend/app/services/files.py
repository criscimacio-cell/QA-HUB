"""Uploaded files: type checked by content (not by name), size-capped, stored by SHA-256 (AC09).

Stored files are named by their hash inside data_dir/attachments, so a user-supplied
name can never choose a path. Text formats such as XML are stored as text and never
parsed here, so XML external entities cannot be resolved.
"""

from __future__ import annotations

import hashlib
import io
import os
import re
import sqlite3
import tempfile
from dataclasses import dataclass
from pathlib import Path

MAX_BYTES = 10 * 1024 * 1024
MAX_PDF_PAGES = 200
MAX_TEXT_CHARS = 1_000_000
TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".json", ".xml", ".log", ".yaml", ".yml"}
_SHA = re.compile(r"^[0-9a-f]{64}$")


class FileRejected(ValueError):
    pass


@dataclass
class Sniffed:
    mime: str
    kind: str  # image | pdf | text


def safe_display_name(name: str) -> str:
    """For showing and for download headers only; never used as a path."""
    base = name.replace("\\", "/").rsplit("/", 1)[-1]
    base = re.sub(r"[\x00-\x1f\x7f\"<>|:*?]", "_", base).strip(" .")
    return (base or "file")[:150]


def sniff(data: bytes, name: str) -> Sniffed:
    if not data:
        raise FileRejected("The file is empty.")
    if len(data) > MAX_BYTES:
        raise FileRejected(f"The file is larger than {MAX_BYTES // (1024 * 1024)} MB.")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return Sniffed("image/png", "image")
    if data.startswith(b"\xff\xd8\xff"):
        return Sniffed("image/jpeg", "image")
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return Sniffed("image/webp", "image")
    if data.startswith(b"%PDF-"):
        return Sniffed("application/pdf", "pdf")
    ext = os.path.splitext(name.lower())[1]
    if ext in TEXT_EXTENSIONS:
        if b"\x00" in data:
            raise FileRejected("The file says it is text but contains binary data.")
        try:
            data.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise FileRejected("Text files must be UTF-8.") from exc
        mime = {".csv": "text/csv", ".json": "application/json", ".xml": "text/xml", ".md": "text/markdown"}
        return Sniffed(mime.get(ext, "text/plain"), "text")
    raise FileRejected(
        "This file type is not supported. Use PNG, JPEG, WebP, PDF, or a UTF-8 text file "
        f"({', '.join(sorted(TEXT_EXTENSIONS))})."
    )


def blob_path(attachments_dir: Path, sha256: str) -> Path:
    if not _SHA.match(sha256):
        raise ValueError("bad hash")
    return attachments_dir / sha256


def store(attachments_dir: Path, data: bytes) -> str:
    attachments_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    sha = hashlib.sha256(data).hexdigest()
    target = blob_path(attachments_dir, sha)
    if not target.exists():
        fd, tmp = tempfile.mkstemp(dir=attachments_dir, prefix=".up-")
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp, target)
    return sha


def remove_if_unused(conn: sqlite3.Connection, attachments_dir: Path, sha256: str) -> None:
    if conn.execute("SELECT 1 FROM attachments WHERE sha256 = ? LIMIT 1", (sha256,)).fetchone() is None:
        blob_path(attachments_dir, sha256).unlink(missing_ok=True)


def extract_text(data: bytes, kind: str) -> str:
    if kind == "text":
        return data.decode("utf-8")[:MAX_TEXT_CHARS]
    if kind == "pdf":
        from pypdf import PdfReader
        from pypdf.errors import PdfReadError

        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise FileRejected("Password-protected PDFs are not supported.")
            parts = []
            total = 0
            for page in reader.pages[:MAX_PDF_PAGES]:
                text = page.extract_text() or ""
                parts.append(text)
                total += len(text)
                if total > MAX_TEXT_CHARS:
                    break
            return "\n\n".join(parts)[:MAX_TEXT_CHARS]
        except (PdfReadError, ValueError, KeyError, TypeError) as exc:
            raise FileRejected("The PDF could not be read.") from exc
    return ""
