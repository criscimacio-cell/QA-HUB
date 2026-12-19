import hashlib
import json
import zipfile

import pytest

from app.services import backup as svc


def make_backup(client):
    r = client.post("/api/v1/backups")
    assert r.status_code == 201, r.text
    return r.json()


def test_backup_contents_and_manifest(client, config):
    client.patch("/api/v1/settings", json={"theme": "dark"})
    info = make_backup(client)
    assert svc.NAME_PATTERN.match(info["name"])
    path = config.backups_dir / info["name"]
    with zipfile.ZipFile(path) as zf:
        assert set(zf.namelist()) == {"manifest.json", "qa_companion.db", "attachments/"}
        manifest = json.loads(zf.read("manifest.json"))
        db_bytes = zf.read("qa_companion.db")
    assert manifest["format"] == "qa-companion-backup"
    assert manifest["schema_version"] == 1
    assert manifest["files"][0]["sha256"] == hashlib.sha256(db_bytes).hexdigest()
    # The copy contains the saved setting.
    copy = config.data_dir / "copy.db"
    copy.write_bytes(db_bytes)
    import sqlite3

    assert sqlite3.connect(copy).execute("SELECT theme FROM settings").fetchone()[0] == "dark"


def test_no_temp_files_left_after_backup(client, config):
    make_backup(client)
    leftovers = [p for p in config.backups_dir.iterdir() if p.name.startswith(".tmp-")]
    assert leftovers == []


def test_two_backups_in_same_second_get_unique_names(client):
    a, b = make_backup(client), make_backup(client)
    assert a["name"] != b["name"]


def test_list_is_newest_first_and_ignores_other_files(client, config):
    make_backup(client)
    (config.backups_dir / "notes.txt").write_text("not a backup")
    items = client.get("/api/v1/backups").json()["items"]
    assert len(items) == 1
    assert items[0]["size_bytes"] > 0


def test_download(client):
    info = make_backup(client)
    r = client.get(f"/api/v1/backups/{info['name']}/download")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/zip"
    assert r.content[:2] == b"PK"


@pytest.mark.parametrize(
    "name", ["../qa_companion.db", "..%2Fqa_companion.db", "x.zip", "qa-companion-backup-1.zip"]
)
def test_download_rejects_other_names(client, name):
    assert client.get(f"/api/v1/backups/{name}/download").status_code == 404


def test_verify_valid_backup(client):
    info = make_backup(client)
    r = client.post("/api/v1/backups/verify", json={"name": info["name"]})
    assert r.status_code == 200
    body = r.json()
    assert body["valid"] is True, body
    assert {c["name"] for c in body["checks"]} >= {"manifest", "database_integrity"}


def _rewrite(path, *, db=None, manifest=None, extra=None):
    with zipfile.ZipFile(path) as zf:
        entries = {n: zf.read(n) for n in zf.namelist()}
    if db is not None:
        entries["qa_companion.db"] = db
    if manifest is not None:
        entries["manifest.json"] = json.dumps(manifest).encode()
    if extra:
        entries.update(extra)
    with zipfile.ZipFile(path, "w") as zf:
        for n, data in entries.items():
            zf.writestr(n, data)


def test_verify_detects_altered_byte(client, config):
    info = make_backup(client)
    path = config.backups_dir / info["name"]
    with zipfile.ZipFile(path) as zf:
        db = bytearray(zf.read("qa_companion.db"))
    db[200] ^= 0xFF
    _rewrite(path, db=bytes(db))
    body = client.post("/api/v1/backups/verify", json={"name": info["name"]}).json()
    assert body["valid"] is False
    failed = {c["name"]: c["detail"] for c in body["checks"] if not c["ok"]}
    assert failed["file:qa_companion.db"] == "hash mismatch"


def test_verify_detects_newer_schema(client, config):
    info = make_backup(client)
    path = config.backups_dir / info["name"]
    with zipfile.ZipFile(path) as zf:
        manifest = json.loads(zf.read("manifest.json"))
    manifest["schema_version"] = 999
    _rewrite(path, manifest=manifest)
    body = client.post("/api/v1/backups/verify", json={"name": info["name"]}).json()
    assert body["valid"] is False
    assert any(c["name"] == "schema_version" and not c["ok"] for c in body["checks"])


def test_verify_detects_missing_manifest(client, config):
    info = make_backup(client)
    path = config.backups_dir / info["name"]
    with zipfile.ZipFile(path) as zf:
        db = zf.read("qa_companion.db")
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("qa_companion.db", db)
    body = client.post("/api/v1/backups/verify", json={"name": info["name"]}).json()
    assert body["valid"] is False
    assert any(c["detail"] == "manifest.json is missing" for c in body["checks"])


def test_verify_rejects_path_traversal_entries(client, config):
    info = make_backup(client)
    path = config.backups_dir / info["name"]
    _rewrite(path, extra={"../evil.txt": b"x"})
    body = client.post("/api/v1/backups/verify", json={"name": info["name"]}).json()
    assert body["valid"] is False
    assert any(c["name"] == "safe_paths" and not c["ok"] for c in body["checks"])
    assert not (config.data_dir / "evil.txt").exists()


def test_verify_not_a_zip_is_422(client, config):
    info = make_backup(client)
    (config.backups_dir / info["name"]).write_bytes(b"this is not a zip")
    r = client.post("/api/v1/backups/verify", json={"name": info["name"]})
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "invalid_backup"


def test_verify_unknown_name_is_404(client):
    r = client.post(
        "/api/v1/backups/verify", json={"name": "qa-companion-backup-20200101-000000.zip"}
    )
    assert r.status_code == 404


def test_verify_does_not_change_the_backup(client, config):
    info = make_backup(client)
    path = config.backups_dir / info["name"]
    before = path.read_bytes()
    client.post("/api/v1/backups/verify", json={"name": info["name"]})
    assert path.read_bytes() == before


def test_corrupted_database_gives_error_and_leaves_no_file(client, config):
    # Grow the database past a few pages, then overwrite the middle with junk.
    import sqlite3

    conn = sqlite3.connect(config.db_path)
    conn.execute("CREATE TABLE filler (x TEXT)")
    conn.executemany("INSERT INTO filler VALUES (?)", [("x" * 500,) for _ in range(200)])
    conn.commit()
    conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    conn.close()
    raw = bytearray(config.db_path.read_bytes())
    for i in range(4096 * 2, 4096 * 6):
        raw[i] = 0x5A
    config.db_path.write_bytes(bytes(raw))

    r = client.post("/api/v1/backups")
    assert r.status_code == 500
    assert r.json()["error"]["code"] == "backup_failed"
    assert list(config.backups_dir.glob("*.zip")) == []
    assert [p for p in config.backups_dir.iterdir() if p.name.startswith(".tmp-")] == []


def test_failed_integrity_check_leaves_no_file(client, config, monkeypatch):
    monkeypatch.setattr(svc, "integrity_check", lambda _: "row 3 missing from index")
    r = client.post("/api/v1/backups")
    assert r.status_code == 500
    assert "integrity" in r.json()["error"]["message"]
    assert list(config.backups_dir.glob("*.zip")) == []
