import sqlite3

import pytest

from app.db import MigrationError, connect, init_database, migrate, schema_version


def test_fresh_database_reaches_latest_version(tmp_path):
    version = init_database(tmp_path / "a.db")
    assert version >= 1
    conn = connect(tmp_path / "a.db")
    assert conn.execute("SELECT COUNT(*) FROM settings").fetchone()[0] == 1
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1


def test_running_migrations_twice_changes_nothing(tmp_path):
    db = tmp_path / "a.db"
    first = init_database(db)
    conn = connect(db)
    conn.execute("UPDATE settings SET theme = 'dark'")
    conn.close()
    assert init_database(db) == first
    conn = connect(db)
    assert conn.execute("SELECT theme FROM settings").fetchone()[0] == "dark"
    assert conn.execute("SELECT COUNT(*) FROM settings").fetchone()[0] == 1


def test_failed_migration_rolls_back(tmp_path):
    mig = tmp_path / "migs"
    mig.mkdir()
    (mig / "001_ok.sql").write_text("CREATE TABLE a (x INTEGER);")
    (mig / "002_bad.sql").write_text("CREATE TABLE b (y INTEGER);\nINSERT INTO nope VALUES (1);")
    conn = connect(tmp_path / "t.db")
    with pytest.raises(MigrationError, match="002_bad"):
        migrate(conn, mig)
    assert schema_version(conn) == 1
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert "a" in tables and "b" not in tables


def test_database_newer_than_app_is_refused(tmp_path):
    mig = tmp_path / "migs"
    mig.mkdir()
    (mig / "001_a.sql").write_text("CREATE TABLE a (x INTEGER);")
    conn = connect(tmp_path / "t.db")
    migrate(conn, mig)
    conn.execute("INSERT INTO schema_migrations VALUES (7, '007_future.sql', 'x')")
    with pytest.raises(MigrationError, match="newer"):
        migrate(conn, mig)


@pytest.mark.parametrize("names", [["1_a.sql"], ["001_a.sql", "001_b.sql"]])
def test_bad_migration_names_are_refused(tmp_path, names):
    mig = tmp_path / "migs"
    mig.mkdir()
    for n in names:
        (mig / n).write_text("SELECT 1;")
    with pytest.raises(MigrationError):
        migrate(sqlite3.connect(":memory:"), mig)


def test_settings_check_constraints_block_bad_values(tmp_path):
    init_database(tmp_path / "a.db")
    conn = connect(tmp_path / "a.db")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("UPDATE settings SET theme = 'purple'")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO settings (id, created_at, updated_at) VALUES ('second','x','x')")
