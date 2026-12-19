# Phase 1 plan: application shell (for owner approval)

Status: **approved by the owner on 2026-12-19, with all six recommended decisions (P1-1 to P1-6)**. This closes QA-002. Implementation done and tested in the cloud session (2026-12-19); waiting for the owner's manual checks in `docs/PHASE1_EVIDENCE.md` before Phase 1 is closed.

Source of scope: `08_ROADMAP.md` v1.0 Phase 1 (confirmed by Q-04): application shell, navigation, themes, SQLite, settings, health checks, initial backup mechanism.

## 1. What you get at the end of Phase 1

A local web app you start with one command, opened at `http://127.0.0.1:8765`, that:
- shows the sidebar with all 10 sections from `06_UI_UX.md`;
- switches between light, dark and system theme, and remembers it after restart;
- shows on the Dashboard whether the database and the local AI (Ollama + your pinned model) are available;
- lets you set the AI model name, AI on/off and AI timeout in Settings;
- creates a backup file on demand and checks that the backup is valid;
- refuses connections from other machines and from other websites in your browser.

**What it will not do yet:** no tickets, test cases, lessons, labs, toolbox or AI drafting. Those sections show a clear "Planned for Phase N" page with **no buttons that pretend to work** (rule from `06_UI_UX.md`). Honest consequence of Q-04: Phase 1 adds no daily-work value; Ticket Studio arrives in Phase 2.

## 2. Confirmed vs proposed

| Item | Status |
|---|---|
| Phase 1 scope (above) | Confirmed (v1.0 roadmap, Q-04) |
| Ubuntu/Linux target | Confirmed (Q-02) |
| React + Tailwind, FastAPI, SQLite, Ollama | Proposed in v1.0 design; approve here |
| Everything in sections 3–9 | **Proposed, needs your approval** |

## 3. Decisions for you to approve

| ID | Proposal | Why | Alternative |
|---|---|---|---|
| P1-1 | **Plain `sqlite3` with numbered `.sql` migration files**, instead of SQLAlchemy + Alembic (as `12_DATA_MODEL.md` proposed) | Two fewer dependencies; about 60 lines of code you can read; enough for a single-user app | Alembic: more features, more to learn |
| P1-2 | **Keep data outside the repository**, in `~/.local/share/qa-companion/` (override with `QA_COMPANION_DATA_DIR`) | Your repository is **public**. `.gitignore` is a safety net, not a guarantee; data outside the repo folder cannot be committed by accident | `data/` in the repo (v1.1 proposal) |
| P1-3 | **TypeScript** for the frontend | Catches mistakes before running; standard with React | Plain JavaScript: less setup, more runtime bugs |
| P1-4 | **Include "verify backup"** (check a backup file without restoring it) in Phase 1. Full restore stays in Phase 5 | A backup that was never checked may be useless; verifying is safe because it changes nothing | Backup only, no check until Phase 5 |
| P1-5 | **Explanation style setting is not shown until Phase 3** | It would do nothing in Phase 1; showing it would be a fake control | Show it disabled with "Phase 3" label |
| P1-6 | **Where the code is built:** Claude writes and tests the code in this cloud session and pushes to the branch; you pull and run it on your machine | The cloud session has no GPU or Ollama, so real AI checks happen on your machine; automated tests use a fake Ollama | You build locally with Codex |

## 4. Software and licences (closes QA-032 once approved)

Versions are pinned in lockfiles at implementation time. Licences must be re-checked at install; this list is the plan.

| Package | Purpose | Licence |
|---|---|---|
| Python 3.12 (via `uv python install 3.12`) | runtime; your system Python 3.10 is not touched | PSF |
| fastapi | API server | MIT |
| uvicorn | runs the server | BSD-3-Clause |
| pydantic | request/response validation | MIT |
| httpx | talks to Ollama for the health check | BSD-3-Clause |
| pytest | backend tests | MIT |
| ruff | lint and format | MIT |
| react, react-dom | UI | MIT |
| react-router | navigation | MIT |
| vite | frontend build | MIT |
| tailwindcss | styling | MIT |
| typescript | types (P1-3) | Apache-2.0 |
| vitest, @testing-library/react | frontend unit tests | MIT |
| @playwright/test | end-to-end tests | Apache-2.0 |
| @axe-core/playwright | accessibility checks | MPL-2.0 |

No paid service, no cloud API, no telemetry. Nothing in this list sends data out at runtime.

## 5. Repository layout after Phase 1

```
backend/
  pyproject.toml, uv.lock
  app/
    main.py            # creates the app, serves the built frontend
    config.py          # data dir, port, loopback-only check
    security.py        # Host/Origin checks, log filter
    db.py              # connection, PRAGMAs, migrations runner
    migrations/001_settings.sql
    api/health.py, api/settings.py, api/backups.py
    services/ollama_probe.py, services/backup.py
  tests/
frontend/
  package.json, package-lock.json, vite.config.ts
  src/ (App.tsx, layout/, pages/, lib/api.ts, theme/)
  tests/
e2e/ (Playwright tests, including axe)
scripts/
  setup.sh            # uv sync + npm ci (installs project dependencies only)
  start.sh            # build frontend, start server on 127.0.0.1:8765
  dev.sh              # hot-reload mode for development
docs/
  DEPENDENCIES.md     # licence register (QA-032)
  planning/           # 00–20 planning files move here (paths in README updated)
```

## 6. Features in detail

### 6.1 Shell and navigation (QA-003, FR-001, AC01)
- Collapsible sidebar: Dashboard, Academy, Practice, Tickets, Test Cases, Mentor, Toolbox, Knowledge, Progress, Settings.
- Teal accent; layout works from 768 px wide.
- Unbuilt sections: heading, one-sentence purpose, "Planned for Phase N", link to Dashboard. No other controls.
- Keyboard: every link reachable by Tab, visible focus ring, "Skip to content" link.
- Global search from `06_UI_UX.md` is **deferred** to Phase 5 (nothing to search yet).

### 6.2 Theme and settings (QA-004, FR-002, FR-003, AC02)
- `settings` table, one row: `theme` (light|dark|system, default system), `ai_enabled` (default true), `ai_model` (default `qwen3:4b-instruct-2507-q4_K_M`), `ai_timeout_s` (default 60, allowed 5–300), `schema_version`.
- `GET /api/v1/settings`, `PATCH /api/v1/settings`; unknown keys or out-of-range values → 422 in the error format from `13_API_CONTRACTS.md`.
- Theme applies before first paint (no white flash in dark mode).

### 6.3 Health (AC01, AC04 groundwork)
- `GET /api/v1/health` → database status, and AI status: `disabled` (setting off), `unavailable` (Ollama not reachable within 2 s), `model_missing` (Ollama up but pinned model not installed), or `available`.
- Calls only `http://127.0.0.1:11434/api/tags`; any other Ollama address is refused at startup.
- Health never fails because AI is down; the Dashboard shows the status in words and colour, plus what to do ("Start Ollama with `ollama serve`" / "Run `ollama pull <model>`").

### 6.4 Backup (QA-005, FR-023 partial, AC11 partial)
- `POST /api/v1/backups` creates `qa-companion-backup-YYYYMMDD-HHMMSS.zip` in `<data dir>/backups/`: database made with `VACUUM INTO`, `manifest.json` with app version, schema version, file SHA-256 hashes.
- Before reporting success it runs `PRAGMA integrity_check` on the copy; failure → error, and the broken file is deleted.
- `GET /api/v1/backups` lists backups with size and date; download link.
- `POST /api/v1/backups/verify` (P1-4): checks an existing backup's zip structure, hashes and database integrity. Changes nothing.
- No attachments exist yet; the format already has an `attachments/` folder so Phase 5 restore stays compatible.

### 6.5 Local-only security (QA-022, AC13, AC25)
- Server refuses to start if the host is not `127.0.0.1`.
- Rejects requests whose `Host` is not `127.0.0.1:8765`/`localhost:8765` and whose `Origin` (when present) is not the app's own → 403.
- No CORS headers. In dev mode the Vite dev server proxies `/api`, so CORS is still not needed.
- Logs: method, path, status, duration only. No request bodies. A test checks this.
- Security headers on the HTML: `Content-Security-Policy` (self only), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.

## 7. Tests (what "done" means)

Automated, run in the cloud session and again by you on your machine:

| Test | Checks | AC |
|---|---|---|
| backend: settings persist across app restart | write, new app instance, read | AC02 |
| backend: settings validation | bad theme, timeout 0/999, unknown key → 422 | AC02 |
| backend: migrations | fresh DB → latest; running twice changes nothing | AC02 |
| backend: health with fake Ollama up / down / slow / model missing | four AI states; health still 200 | AC01, AC04 |
| backend: non-loopback host refused at startup | | AC13 |
| backend: foreign Host / Origin → 403 | | AC25 |
| backend: logs contain no request body | send a body with a marker string, grep log | AC13, AC25 |
| backend: backup | zip contents, hashes, integrity check, corrupted DB → error and no file left | AC11 |
| backend: verify backup | valid → ok; altered byte → reports mismatch; not a zip → 422 | AC11 |
| frontend unit: theme switch, nav render, settings form errors | | AC02, AC12 |
| e2e: start app, visit every section, no console errors | | AC01 |
| e2e: set dark theme, reload, still dark | | AC02 |
| e2e: keyboard-only walk through sidebar and settings | | AC12 |
| e2e: axe-core, every page, light and dark: 0 serious/critical | | AC12 |
| e2e: create backup from UI, verify it | | AC11 |

Manual, on your machine (you record date and result in `docs/PHASE1_EVIDENCE.md`):
1. `scripts/setup.sh` then `scripts/start.sh` on a fresh clone works.
2. Dashboard shows AI "available" with Ollama running, "unavailable" after `sudo systemctl stop ollama`.
3. From another device on your network, `http://<your-ip>:8765` does **not** connect.
4. Performance (AC14 interim): app start ≤ 5 s, page change ≤ 1 s.

## 8. Order of work (each step = one commit you can review)

1. Move planning files to `docs/planning/`, update README links.
2. Backend skeleton, config, loopback check, security middleware + tests.
3. SQLite, migrations runner, settings API + tests.
4. Ollama probe and health API + tests.
5. Backup and verify + tests.
6. Frontend skeleton (Vite, React, TS, Tailwind), API client.
7. Layout, sidebar, theme, placeholder pages.
8. Dashboard and Settings pages, backup UI.
9. Playwright e2e and axe tests.
10. Scripts, `docs/DEPENDENCIES.md`, README "how to run", CHANGELOG; report of actual test results, including any failures.

Effort: no date promised (roadmap rule). Rough size: 10 small steps; the most uncertain is step 9 (accessibility fixes found by axe).

## 9. Risks in Phase 1

| Risk | Mitigation |
|---|---|
| Works in the cloud session but not on your Ubuntu 22.04 | `setup.sh` checks Python via uv and Node ≥ 20; you run the manual checklist before approval |
| Phase 1 feels like "nothing useful" | Keep it small; start Phase 2 (Ticket Studio) right after approval |
| Placeholder pages look unfinished | Accepted; honest labels beat fake features |
| Planning-file move breaks links | Step 1 updates links; a test checks Markdown links resolve |

## 10. Out of scope for Phase 1

Tickets, templates, test cases, AI drafting, Academy, labs, toolbox, knowledge, global search, restore, attachments, PHI warning (Phase 2 with Ticket Studio), Docker anything (Q-10 is a Phase 4 question).
