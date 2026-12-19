"""SQL playground (Phase 5 toolbox): practice queries on a throwaway in-memory database.

Each run builds a fresh in-memory SQLite database with small synthetic sample tables, runs the
user's SQL, and throws the database away. ATTACH, extension loading and most PRAGMAs are denied by
an authorizer, so a query can never reach the app's real database or the file system. A progress
handler stops runaway queries.
"""

from __future__ import annotations

import sqlite3
import time
from typing import Annotated

from fastapi import APIRouter
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict, Field

from app.errors import ApiError

router = APIRouter(prefix="/api/v1/tools", tags=["tools"])

MAX_ROWS = 500
TIME_LIMIT_S = 2.0

# Synthetic data only: names and IDs are invented and marked as such.
SAMPLE_SQL = """
CREATE TABLE patients (id INTEGER PRIMARY KEY, name TEXT NOT NULL, birth_date TEXT NOT NULL, plan TEXT);
CREATE TABLE medicines (code TEXT PRIMARY KEY, name TEXT NOT NULL, unit_price REAL NOT NULL);
CREATE TABLE claims (
  id INTEGER PRIMARY KEY, patient_id INTEGER REFERENCES patients(id), medicine_code TEXT REFERENCES medicines(code),
  service_date TEXT NOT NULL, quantity INTEGER NOT NULL, amount REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('submitted','approved','rejected')));
INSERT INTO patients VALUES
 (1,'Test Patient Alpha','1980-04-12','GOLD'),(2,'Test Patient Bravo','1975-11-30','SILVER'),
 (3,'Test Patient Charlie','2001-02-28','GOLD'),(4,'Test Patient Delta','1990-07-01',NULL),
 (5,'Test Patient Echo','1968-09-15','BRONZE');
INSERT INTO medicines VALUES ('MED-001','Sample Paracetamol 500mg',2.50),('MED-002','Sample Amoxicillin 250mg',8.75),
 ('MED-003','Sample Insulin pen',45.00),('MED-004','Sample Salbutamol inhaler',12.40);
INSERT INTO claims VALUES
 (101,1,'MED-001','2026-01-03',20,50.00,'approved'),(102,1,'MED-003','2026-01-10',2,90.00,'submitted'),
 (103,2,'MED-002','2026-01-05',14,122.50,'approved'),(104,3,'MED-004','2026-01-07',1,12.40,'rejected'),
 (105,3,'MED-001','2026-01-07',10,25.00,'approved'),(106,4,'MED-002','2026-01-12',7,61.25,'submitted'),
 (107,5,'MED-003','2026-01-14',3,140.00,'approved'),(108,9,'MED-001','2026-01-15',5,12.50,'submitted');
"""
# Claim 107 (3 x 45.00 = 135.00, stored 140.00) and claim 108 (patient 9 does not exist) are planted
# data problems for practice; the tools page says the sample has "a few planted data problems".

_ALLOWED = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
    sqlite3.SQLITE_INSERT,
    sqlite3.SQLITE_UPDATE,
    sqlite3.SQLITE_DELETE,
    sqlite3.SQLITE_CREATE_TABLE,
    sqlite3.SQLITE_CREATE_TEMP_TABLE,
    sqlite3.SQLITE_CREATE_INDEX,
    sqlite3.SQLITE_CREATE_VIEW,
    sqlite3.SQLITE_CREATE_TEMP_VIEW,
    sqlite3.SQLITE_DROP_TABLE,
    sqlite3.SQLITE_DROP_VIEW,
    sqlite3.SQLITE_DROP_INDEX,
    sqlite3.SQLITE_ALTER_TABLE,
    sqlite3.SQLITE_TRANSACTION,
    sqlite3.SQLITE_SAVEPOINT,
    sqlite3.SQLITE_RECURSIVE,
}


def _authorizer(action, arg1, arg2, db_name, trigger):  # noqa: ARG001 - sqlite signature
    if action in _ALLOWED:
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_PRAGMA and arg1 in {
        "table_info",
        "table_list",
        "index_list",
        "foreign_key_list",
    }:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


class SqlIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sql: Annotated[str, Field(min_length=1, max_length=20_000)]


def run_sql(sql: str) -> dict:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SAMPLE_SQL)
        conn.set_authorizer(_authorizer)
        deadline = time.monotonic() + TIME_LIMIT_S
        conn.set_progress_handler(lambda: int(time.monotonic() > deadline), 10_000)
        if "\x00" in sql:
            raise ApiError(422, "sql_error", "The SQL contains a NUL character. Remove it and try again.")
        statements = [s for s in _split(sql) if s.strip()]
        if not statements:
            raise ApiError(422, "empty_sql", "Write a SQL statement.")
        if len(statements) > 20:
            raise ApiError(422, "too_many_statements", "Run at most 20 statements at a time.")
        columns: list[str] = []
        rows: list[list] = []
        truncated = False
        changes = 0
        for stmt in statements:
            try:
                cur = conn.execute(stmt)
            except sqlite3.Error as exc:
                msg = str(exc)
                if "interrupted" in msg:
                    msg = f"Stopped: the query ran longer than {TIME_LIMIT_S:g} seconds."
                elif "not authorized" in msg:
                    msg = "Not allowed in the playground (ATTACH, extensions and most PRAGMAs are blocked)."
                raise ApiError(422, "sql_error", msg) from exc
            if cur.description:
                columns = [d[0] for d in cur.description]
                fetched = cur.fetchmany(MAX_ROWS + 1)
                truncated = len(fetched) > MAX_ROWS
                rows = [list(r) for r in fetched[:MAX_ROWS]]
            else:
                changes += max(cur.rowcount, 0)
        return {"columns": columns, "rows": rows, "truncated": truncated, "changes": changes}
    finally:
        conn.close()


def _split(sql: str) -> list[str]:
    """Split on semicolons that end a complete statement (sqlite3.complete_statement handles quotes)."""
    out, buf = [], ""
    for part in sql.split(";"):
        buf += part + ";"
        if sqlite3.complete_statement(buf):
            out.append(buf.strip().rstrip(";"))
            buf = ""
    if buf.strip(" ;\n\t"):
        out.append(buf.strip().rstrip(";"))
    return out


@router.post("/sql")
async def sql_playground(body: SqlIn) -> dict:
    return await run_in_threadpool(run_sql, body.sql)


@router.get("/sql/schema")
def sql_schema() -> dict:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SAMPLE_SQL)
        tables = []
        for (name,) in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"):
            cols = [{"name": r[1], "type": r[2]} for r in conn.execute(f"PRAGMA table_info({name})")]
            tables.append({"name": name, "columns": cols})
        return {"tables": tables, "note": "Synthetic sample data with a few planted data problems to find."}
    finally:
        conn.close()
