"""Knowledge note types, modules, pinning, and the built-in QA checklists."""

from __future__ import annotations

import pytest

from app.config import DEFAULT_CONTENT_DIR
from app.services.content import load_content


def _note(client, **body):
    r = client.post("/api/v1/knowledge", json={"title": "T", **body})
    assert r.status_code == 201, r.text
    return r.json()


def test_note_defaults_to_other_unpinned(client):
    n = _note(client, body="x")
    assert n["kind"] == "other" and n["module"] == "" and n["pinned"] is False


def test_kind_module_and_pin_are_saved_and_editable(client):
    n = _note(client, body="Price by service date", kind="business_rule", module=" Claims ", pinned=True)
    assert (n["kind"], n["module"], n["pinned"]) == ("business_rule", "Claims", True)
    u = client.put(
        f"/api/v1/knowledge/{n['id']}",
        json={"title": "T2", "body": "b", "kind": "known_issue", "module": "Billing", "pinned": False},
    ).json()
    assert (u["kind"], u["module"], u["pinned"]) == ("known_issue", "Billing", False)


def test_unknown_kind_is_rejected(client):
    r = client.post("/api/v1/knowledge", json={"title": "T", "kind": "password_store"})
    assert r.status_code == 422


def test_list_filters_by_kind_and_module_and_puts_pinned_first(client):
    a = _note(client, title="Old pinned", kind="business_rule", module="Claims", pinned=True)
    b = _note(client, title="Newer", kind="business_rule", module="claims")
    c = _note(client, title="Env", kind="environment", module="Billing")
    allx = client.get("/api/v1/knowledge").json()
    assert allx["items"][0]["id"] == a["id"]  # pinned beats newer
    assert allx["modules"] == ["Billing", "Claims", "claims"]
    rules = client.get("/api/v1/knowledge", params={"kind": "business_rule"}).json()["items"]
    assert {i["id"] for i in rules} == {a["id"], b["id"]}
    claims = client.get("/api/v1/knowledge", params={"module": "CLAIMS"}).json()["items"]
    assert {i["id"] for i in claims} == {a["id"], b["id"]}  # module filter ignores case
    assert client.get("/api/v1/knowledge", params={"kind": "nope"}).status_code == 422
    assert c["id"] not in {i["id"] for i in rules}


def test_pin_does_not_change_updated_at(client):
    n = _note(client, body="x")
    p = client.patch(f"/api/v1/knowledge/{n['id']}", json={"pinned": True}).json()
    assert p["pinned"] is True and p["updated_at"] == n["updated_at"]


def test_upload_takes_kind_and_module(client):
    r = client.post(
        "/api/v1/knowledge/upload",
        params={"name": "rules.txt", "kind": "release_notes", "module": "Claims"},
        content=b"Release 4.2: price lookup uses service date.",
    )
    assert r.status_code == 201, r.text
    assert (r.json()["kind"], r.json()["module"]) == ("release_notes", "Claims")


# ---- built-in checklists -----------------------------------------------------------


def test_checklists_load_without_problems_and_are_all_unreviewed_drafts():
    c = load_content(DEFAULT_CONTENT_DIR)
    assert len(c.references) >= 8
    assert not [p for p in c.problems if "reference" in p]
    # Owner decision Q-06: content counts as reviewed only after the owner reviews it.
    assert all(not r.reviewed for r in c.references.values())


def test_checklist_api(client):
    items = client.get("/api/v1/knowledge/reference").json()["items"]
    keys = {i["key"] for i in items}
    assert {"api-testing", "regression-before-release", "test-evidence-privacy"} <= keys
    one = client.get("/api/v1/knowledge/reference/api-testing").json()
    assert one["reviewed"] is False and "- [ ]" in one["body"]
    assert client.get("/api/v1/knowledge/reference/nope").status_code == 404


@pytest.mark.parametrize("q", ["exploratory", "rollback"])
def test_checklists_appear_in_global_search(client, q):
    results = client.get("/api/v1/search", params={"q": q}).json()["results"]
    assert any(r["kind"] == "checklist" and r["url"].startswith("/knowledge/reference/") for r in results)


def test_backup_from_before_migration_006_restores_and_migrates(client, config, tmp_path):
    """A schema-5 backup (no kind/module/pinned columns) restores, and the restore migrates it."""
    import shutil

    from app.db import MIGRATIONS_DIR, connect, migrate
    from app.services.backup import create_backup

    old_migrations = tmp_path / "mig5"
    old_migrations.mkdir()
    for f in sorted(MIGRATIONS_DIR.glob("00[1-5]_*.sql")):
        shutil.copy(f, old_migrations / f.name)
    old_db = tmp_path / "old" / "qa_companion.db"
    old_db.parent.mkdir()
    conn = connect(old_db)
    assert migrate(conn, old_migrations) == 5
    conn.execute(
        "INSERT INTO knowledge_items (id, title, body, source_type, created_at, updated_at)"
        " VALUES ('k-old', 'Old note', 'from 0.3.0', 'note', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')"
    )
    conn.close()
    info = create_backup(old_db, config.backups_dir, "0.3.0")

    r = client.post("/api/v1/backups/restore", json={"name": info.name, "confirm": True})
    assert r.status_code == 200, r.text
    old = client.get("/api/v1/knowledge/k-old").json()
    assert (old["title"], old["kind"], old["module"], old["pinned"]) == ("Old note", "other", "", False)
