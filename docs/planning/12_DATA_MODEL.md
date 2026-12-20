# Data model (proposed v1.1)

SQLite, one file `qa_companion.db` in the data folder (`~/.local/share/qa-companion/`, outside the repository; decision P1-2). Migrations: numbered `.sql` files run by a small runner with plain `sqlite3` (decision P1-1, replaces the earlier Alembic proposal). The schema version is the highest applied migration in `schema_migrations`, not a settings column. Attachments on disk under `data/attachments/<sha256-prefix>/<sha256>`; the database stores metadata only.

Conventions for every table:
- `id` TEXT primary key, UUIDv7 (sortable by time).
- `created_at`, `updated_at` TEXT, ISO-8601 UTC.
- `PRAGMA foreign_keys = ON` at every connection.
- Soft delete (`deleted_at`) only where noted; everything else is hard delete with explicit cascade rules.
- Enum values are stored as TEXT with a `CHECK` constraint.

## Core

**settings** (single row, `id = 'singleton'`)
`theme` (light|dark|system), `explanation_style` (plain|taglish|professional), `ai_enabled` bool, `ai_model` text null, `ai_timeout_s` int default 60, `retention_months` int null, `schema_version` int.

## Tickets

**templates**
`name`, `ticket_type` (defect|task|enhancement|user_story|security_finding|qa_finding|investigation|comment|release_announcement|clarification|test_summary|hotfix_request), `fields_json` (ordered list: `{key, label, required, help}`), `is_builtin` bool, `deleted_at`.
Built-in templates are read-only; editing one creates a copy.

**tickets**
`template_id` FK, `ticket_type`, `title`, `module`, `environment`, `status` (draft|final|archived), `source` (manual|template|ai), `severity_suggested` (S1–S4) null, `priority_suggested` (P1–P4) null, `current_version_id` FK null, `deleted_at`.

**ticket_versions** (append-only; never updated)
`ticket_id` FK cascade, `version_no` int, `body_json` (field key → value), `missing_fields_json` (list of keys), `ai_model` null, `ai_prompt_hash` null, `created_at`.
Unique (`ticket_id`, `version_no`).
Why: history (FR-006) and a record of what the AI produced vs. what the user edited.

## Test cases

**test_suites**: `name`, `requirement_source` text, `requirement_ref` text null, `deleted_at`.

**test_cases**
`suite_id` FK cascade, `case_key` (e.g. `TC-001`, unique within suite), `requirement_ref`, `module`, `scenario`, `case_type` (positive|negative|boundary|business_rule|security|integration|regression|accessibility|performance), `priority` (P1–P4), `preconditions`, `test_data`, `steps_json` (list of `{action, expected}`), `expected_result`, `clarification` null, `review_status` (draft|reviewed|needs_clarification), `source` (manual|ai).
No "pass/fail" column on purpose: generated cases are drafts, never executed results.

**requirement_gaps**: `suite_id` FK cascade, `text`, `status` (open|answered|dropped), `answer` null. (FR-008)

## Academy

Lesson and quiz **content** lives in Git as files (`content/`), not in the database, so it can be reviewed in diffs. The database stores only references and learner state.

**lessons_index** (rebuilt from `content/` at startup): `lesson_key` (e.g. `foundations.qa-vs-qc`), `track`, `title`, `content_hash`, `reviewed` bool.

**attempts**: `lesson_key`, `quiz_version_hash`, `answers_json`, `score_pct` int, `passed` bool, `created_at`.

**progress** (derived view, not a table): mastered = exists attempt with `passed = 1` for that lesson.

**lesson_reviews** (migration 007, spaced review): `lesson_key` PK, `stage` 0–3, `due_on` date, `last_reviewed_at`, `last_result` (`passed`|`missed`), `updated_at`. A row is created when a lesson is first passed (due after 3 days; existing passes are back-filled the same way). A passed review moves the stage up (next review after 10, 30, then every 90 days); a missed one sets the stage to 0 and makes it due the next day. Attempts before the due date do not move the schedule. Reviews never remove mastery (Q-09).

**notes**: `lesson_key` null, `ticket_id` null, `body`, `deleted_at`.

## Labs

**lab_sessions**: `lab_key`, `mode` (guided|independent), `seed` int, `started_at`, `finished_at` null, `found_defects_json`, `score_pct` null.

## Knowledge and files

**knowledge_items**: `title`, `body`, `source_type` (note|upload|lesson), `source_ref`, `attachment_id` null, FTS5 index on `title`, `body`.
Since migration 006 (app 0.4.0): `kind` (business_rule|environment|test_data|known_issue|release_notes|how_to|checklist|meeting|other, default other), `module` text (default empty), `pinned` 0/1. Built-in checklists live in `content/reference/*.md`, not in this table.

**attachments**: `sha256` unique, `original_name`, `mime_type` (validated by content, not extension), `size_bytes`, `redacted` bool, `owner_type` (ticket|knowledge|lab), `owner_id`.
Deleting the last owner removes the file.

**exports**: `kind` (xlsx|csv|pdf|backup), `path`, `size_bytes`, `sha256`, `created_at`.

## Backup format

A `.zip` with: `manifest.json` (app version, schema version, created_at, file list with sha256), `qa_companion.db` (made with `VACUUM INTO`), `attachments/`. Restore checks: manifest present, every sha256 matches, schema version ≤ current, `PRAGMA integrity_check` returns `ok` on a temporary copy. Only then is the live database replaced; the previous one is kept as `qa_companion.db.pre-restore`.
