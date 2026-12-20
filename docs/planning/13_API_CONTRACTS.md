# API contracts (proposed v1.1)

Base URL `http://127.0.0.1:8765/api/v1`. JSON only. FastAPI generates the OpenAPI file; the OpenAPI output is the source of truth once code exists, and this file is updated to match.

## Common rules

- Binds to `127.0.0.1` only. Startup fails if configured otherwise (AC13).
- Requests with an `Origin` header other than the app's own origin are rejected (`403`). This blocks other websites in the same browser from calling the local API (DNS-rebinding / CSRF protection). Also check the `Host` header equals `127.0.0.1:<port>` or `localhost:<port>`.
- List endpoints: `?limit=` (default 50, max 200) and `?cursor=`; response `{ "items": [...], "next_cursor": "..." | null }`.
- Error body, always:

```json
{ "error": { "code": "validation_error", "message": "Title is required.", "details": [{ "field": "title", "issue": "missing" }] } }
```

Codes: `validation_error` 422, `not_found` 404, `conflict` 409, `payload_too_large` 413, `unsupported_media_type` 415, `ai_unavailable` 503, `ai_timeout` 504, `ai_invalid_output` 502, `internal_error` 500 (message never contains stack traces or file paths).

## Health and settings

`GET /health` → `{ "status": "ok", "app_version", "db": { "status": "ok", "schema_version": 1 }, "ai": { "status": "available"|"model_missing"|"unavailable"|"disabled", "model", "message" } }`. Never fails because AI is down; answers 503 with `status: "error"` only when the database fails. (As implemented in Phase 1.)

`GET /settings`, `PATCH /settings` (partial body; unknown keys → 422).

## Tickets

`GET /templates`, `POST /templates`, `PATCH /templates/{id}` (built-in → 409), `DELETE /templates/{id}`.

`POST /tickets/draft` — template-only, no AI, deterministic:

```json
// request
{ "template_id": "…", "fields": { "title": "Medicine price not refreshed", "module": "Claims", "environment": null } }
// response 200
{ "body": { "title": "…", "environment": "Not provided" }, "missing_fields": ["environment", "steps_to_reproduce"], "source": "template" }
```

`POST /ai/ticket-draft` — same request plus `"observation": "free text"`. Response adds `"source": "ai"`, `"model"`, `"assumptions": [..]`, `"questions": [..]`, `"severity_suggested"`. If AI fails, returns the AI error code **and** a `fallback` object equal to the `/tickets/draft` response, so the UI never shows an empty screen (AC04).

`POST /tickets` (save draft as version 1), `GET /tickets`, `GET /tickets/{id}`, `POST /tickets/{id}/versions` (new version, append-only), `GET /tickets/{id}/versions`, `DELETE /tickets/{id}`.

`POST /tickets/check` — deterministic self-check, no AI. Request `{ "template_id", "body", "confirmed_fields": [..] | null }`; response `{ "checks": [{ "id", "level": "fix|tip|good", "message", "field", "lesson_key", "lesson_title" }], "counts": { "fix", "tip", "good" }, "note" }`. It checks wording and completeness only, never whether the facts are true.

`POST /tickets/{id}/render?format=jira|markdown|plain` → `{ "text": "…" }` for copy to clipboard. Nothing is ever sent to Jira.

## Test cases

`POST /requirements/analyze` (FR-008) → `{ "testable_statements": [..], "gaps": [..], "ambiguous_terms": [..] }`. Template/rule mode: splits on sentences containing *shall/must/should* and flags vague words (*fast, user-friendly, appropriate, etc.*). AI mode adds suggestions, labelled.

`POST /ai/test-draft`, CRUD `/test-suites`, `/test-suites/{id}/cases`.

## Academy, labs, knowledge

`GET /lessons`, `GET /lessons/{key}`, `POST /attempts`, `GET /progress`, CRUD `/notes`, `GET /reviews` (spaced review: `due`, `upcoming`, `scheduled_total`; attempt responses include a `review` object), `GET /dictionary?q=`, `POST /ai/mentor` (`{ "lesson_key", "question", "style" }`; answer must cite the lesson section it used, or say it is general knowledge).

`GET /labs`, `POST /labs/{key}/sessions`, `POST /labs/{key}/reset` (same seed → identical state; AC08).

CRUD `/knowledge`, `GET /knowledge/search?q=` → each hit has `source_type`, `source_ref`, `snippet`.

## Files

`POST /attachments` multipart. Limits: 20 MB per file (configurable down, not up, without a code change). Allowed types by magic bytes: PNG, JPEG, PDF, TXT, CSV, XLSX, JSON, XML. Filenames are never used as paths.

`POST /exports` `{ "kind": "xlsx"|"csv"|"pdf", "suite_id" | "ticket_id" }` → file download.

`POST /backups` → 201 `{name, size_bytes, created_at}`; `GET /backups` → `{items}`; `GET /backups/{name}/download` → zip; `POST /backups/verify` `{name}` → `{name, valid, checks[], manifest}`, 422 `invalid_backup` if not a zip; backup failure → 500 `backup_failed`. (As implemented in Phase 1.) `POST /backups/restore` multipart → `{ "restored": true, "previous_db_kept_as": "…" }` or 422 with reason; live data untouched on failure (AC11).

## My tools

The user's own tools from `<data dir>/my-tools/` (format: `docs/MY_TOOLS.md`).

`GET /my-tools` → `{folder, items: [{id, name, description, notes, kind: "page"|"script"|"server"|null, problems[], inputs[], page_url, port}]}`. A tool with problems is listed but cannot run (409 `tool_not_ready`).

Script tools: `POST /my-tools/{id}/runs` → 201 `{run_id}`; `PUT /my-tools/runs/{run_id}/inputs/{input_id}?name=` raw body (max 500 MB, 413 `file_too_large`); `POST /my-tools/runs/{run_id}/start` `{values}` → `{run_id, exit_code, timed_out, duration_ms, stdout, stderr, outputs: [{path, size_bytes}]}`, 422 `validation_error` for a missing or invalid value, 409 `already_started`; `GET /my-tools/runs/{run_id}/file?path=`; `GET /my-tools/runs/{run_id}/zip`; `DELETE /my-tools/runs/{run_id}` → 204.

Server tools: `GET /my-tools/{id}/server`, `POST …/server/start` (409 `server_failed` with the log tail), `POST …/server/stop` → `{running, started_here, url}`. A page, script or server endpoint used on the wrong kind → 409 `wrong_kind`.

Page tools are not served by this API but by a second listener on 127.0.0.1:(port + 1) (`QA_COMPANION_TOOLS_PORT`), GET only, at `/{id}/{file}`.

## AI adapter contract (internal)

```
generate(task, input, schema, timeout_s) -> Result[validated_object, AIError]
```

- Calls Ollama at `http://127.0.0.1:11434` only; any other host is a startup error.
- Uses Ollama's structured output (`format` = JSON schema), then validates again with Pydantic. Invalid output → one retry → `ai_invalid_output`.
- Cancellable from the UI (client disconnect aborts the request).
- Logs: task name, model, duration, token counts. Never logs prompt or output text unless a debug setting is on, and that setting shows a warning.
