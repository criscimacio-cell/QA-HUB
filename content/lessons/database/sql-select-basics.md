---
key: database.sql-select-basics
track: database
title: "SQL for testers: SELECT, WHERE and NULL"
level: beginner
minutes: 25
prerequisites: []
reviewed_by: null
reviewed_on: null
---
## In plain words

Most business data lives in database tables: rows and columns, like a spreadsheet. **SQL** is the language for asking questions of them. A tester who can read data directly can check what the screen does not show: was the claim really saved, with the right amount and status? `SELECT` is the part you will use most, and it only reads.

## Everyday analogy

A clinic's paper register. "Show me the name and date of every patient seen on Monday who has a Gold plan" is a SQL question: which columns (name, date), from which register (patients), with which filter (Monday, Gold).

## Technical definition

```sql
SELECT id, service_date, amount, status   -- which columns
FROM claims                               -- which table
WHERE status = 'approved'                 -- which rows
ORDER BY service_date DESC                -- in what order
LIMIT 10;                                 -- how many
```

Useful extras:
- `COUNT(*)`, `SUM(amount)`, `MIN`, `MAX` with `GROUP BY status` for totals per status.
- `LIKE 'MED-%'` for patterns; `IN ('approved','rejected')` for lists; `BETWEEN '2026-01-01' AND '2026-01-31'` (inclusive).
- **NULL** means "unknown or missing". `plan = NULL` is never true; use `plan IS NULL`.

Jargon used above:
- **Table / row / column**: register / one entry / one field.
- **Primary key**: the column that identifies each row uniquely, e.g. `claims.id`.

## Why QA cares

- The screen can show "Saved" while the database has the wrong amount, a missing row or a wrong status.
- You can find test data quickly ("a member with no plan") instead of clicking through screens.
- Many defects are NULL defects: a missing value nobody expected.

## Real-world example (fictional)

In this app's SQL playground, the fictional table `patients` has a member with no plan. The tester's query `WHERE plan = NULL` returns nothing, and they almost conclude "every patient has a plan". `WHERE plan IS NULL` finds Test Patient Delta. The lesson: an empty result can be a wrong query, not a correct system.

## Guided steps

Open **Toolbox → SQL playground**. It uses fictional sample data in a throwaway database, never your real data.

1. Run `SELECT * FROM claims;` and read the columns.
2. Run `SELECT id, amount FROM claims WHERE status = 'approved';`
3. Run `SELECT status, COUNT(*), SUM(amount) FROM claims GROUP BY status;`
4. Run `SELECT name FROM patients WHERE plan = NULL;` then the same with `IS NULL`. Compare.
5. Run `SELECT * FROM claims WHERE service_date BETWEEN '2026-01-05' AND '2026-01-10';` and check whether both end dates are included.

## Practice

Write queries for: (1) all claims for medicine `MED-001`; (2) the number of claims per patient; (3) the largest claim amount; (4) claims that are not approved. Before running each, write what you expect, then compare.

## Common mistakes

- Running `UPDATE` or `DELETE` on a shared test database "just to set up data", without asking. Read with `SELECT` unless you were asked to change data.
- Using `= NULL` instead of `IS NULL`.
- Forgetting that text comparison may be case-sensitive, and dates stored as text only sort correctly in YYYY-MM-DD form.
- Pasting query results with real personal data into tickets.

## Sample ticket or test case

**Test case (draft)**

| Field | Value |
|---|---|
| ID | TC-DB-002 |
| Requirement | Not provided (fictional: a submitted claim is stored with status submitted) |
| Scenario | Claim saved correctly after submit |
| Type | Data check |
| Steps | 1. Submit a claim for M-0001 on screen. 2. `SELECT status, amount FROM claims WHERE id = <new id>;` |
| Expected | One row; status `submitted`; amount equals quantity × unit price |

## Recap

- `SELECT` columns `FROM` table `WHERE` filter; `GROUP BY` for totals.
- `IS NULL`, not `= NULL`; an empty result might be your query.
- Read by default; change shared data only when agreed.
