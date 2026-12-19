# Phases 2–5 evidence

Built in one go under the owner's override of 2026-12-19 (see AGENTS.md). Rule (docs/planning/11_TRACEABILITY_MATRIX.md): a phase closes only when every acceptance criterion mapped to it has recorded evidence. **None of Phases 2–5 is closed yet**: the automated evidence below is from the cloud session, and the owner's checks on the Ubuntu machine are still pending.

## Automated tests (cloud session, 2026-12-19)

Environment: Linux container, Python 3.12 (uv), Node 22, Chromium (Playwright 1.63.0). No GPU and no Ollama: backend tests use a fake Ollama that returns scripted replies (including invalid JSON, invented facts, invented citations and injected instructions); browser tests point the app at an unreachable AI address to exercise every fallback.

Command: `scripts/test.sh`

| Suite | Result |
|---|---|
| Backend lint (`ruff check`) | passed |
| Backend tests (`pytest`) | 210 passed, 0 failed |
| Frontend type check (`tsc -b`) | passed |
| Frontend unit tests (`vitest`) | 76 passed, 0 failed |
| Frontend build (`vite build`) | passed |
| End-to-end and accessibility (`playwright`) | 46 passed, 0 failed; axe-core: no serious or critical issues on any tested page |

## Evidence by acceptance criterion

| AC | What was shown | Where |
|---|---|---|
| AC03 | Templates (built-in read-only, custom CRUD), Jira Markdown and wiki output, missing fields shown as "Not provided" | `test_tickets_api.py`, `studio.spec.ts` |
| AC04 | AI draft keeps user values, strips invented steps and thinking text, one retry on invalid output, template fallback on timeout/down/missing model, AI off never calls Ollama | `test_tickets_api.py` |
| AC05 | Test cases from requirements, CSV/XLSX/PDF export, no pass/fail column | `test_testcases.py` |
| AC06, AC07 | 15 lessons + quizzes load and pass the content linter; every lesson is an unreviewed draft; mastery at ≥ 80 % once | `test_academy.py`, `academy.spec.ts` |
| AC08, AC21, AC22 | Three labs with planted defects, reset, reveal, score; code runner answers 409 `runner_disabled` | `test_labs.py`, `practice.spec.ts` |
| AC09 | Upload limit 10 MB (413), type sniffed from content (disguised and executable files rejected), NUL-containing text rejected, display names cleaned of paths, downloads always `attachment` + `nosniff`. XML: the only XML parser is the browser's DOMParser in the toolbox, which does not fetch external entities | `test_phase5.py` |
| AC10 | Knowledge text is sent to the AI inside untrusted-data blocks; citations not in the retrieved set are removed and listed; search-only fallback without AI | `test_phase5.py`, `phase5.spec.ts` |
| AC11 | Backups include attachments; restore verifies first, keeps `qa_companion.db.pre-restore`, brings back records and files; a damaged backup is refused and nothing changes | `test_phase5.py`, `phase5.spec.ts` |
| AC13 | Sensitive-data warning before saving tickets and knowledge notes; SQL playground cannot ATTACH, load extensions or write files | `test_tickets_api.py`, `test_phase5.py` |
| AC16–AC20 | Ticket versions append-only, requirement gaps, PDF export, dictionary search, mentor fallback | Phase 2–3 tests |
| AC23 | Unit tests for every toolbox function with valid, invalid and edge inputs; JWT page states the signature is not verified. The HTTP client is **not built** (see below) | `tools.test.ts`, `phase5.test.tsx` |
| AC24 | File analysis labelled AI, changes nothing in the ticket, uses the vision model for images, wraps PDF text as untrusted data (injection fixture), manual path when AI is down | `test_phase5.py`, `phase5.spec.ts` |

## Defects found by the tests and fixed (Phases 2–5)

1. A damaged compressed member in a backup made verify and restore fail with a server error (500) instead of a failed check. Now reported as a failed check; restore refuses and changes nothing.
2. "Ask your knowledge base" required every word of the question to appear in a note, so natural questions ("when does coverage end") found nothing. Questions now match any word, ranked by relevance; the search box still requires all words.
3. Blocked SQL (ATTACH) returned SQLite's bare "not authorized"; it now explains what the playground blocks.
4. The attachment "Describe with AI" button's accessible name did not contain its visible text (axe `label-content-name-mismatch`).
5. Earlier in Phases 2–4: duplicate hint buttons without distinct names, a mentor message shown twice, expected 409s logged as console errors (the sensitive-data scan now runs before saving).

## Not done, and why

- **Code runner / automation lab (QA-013, QA-028):** built after Q-10 was answered (rootless Docker). It refuses to run unless the Docker daemon reports itself rootless. **Never run against a real Docker daemon**: this cloud session has none. The tests fake Docker and run the real test harness locally. Your Docker is currently root, so on your machine the lab says 'Not available' until you follow the setup steps on the lab page.
- **HTTP client in the toolbox:** not built. The app only talks to this computer by design (AC13), and you already use Postman.
- **Lesson review:** all 15 lessons and the dictionary are `reviewed_by: null` and show "draft, not reviewed".
- **AI quality (QA-024):** never measured. No real model ran in this session; the 10-case evaluation set must run on your GPU.
- **Screenshot model:** `qwen3-vl:2b` is the default setting but was not tested with a real screenshot.

## Owner checks (on the Ubuntu machine) — pending

| # | Check | Result |
|---|---|---|
| 1 | `scripts/test.sh` passes on your machine; note the counts | pending |
| 2 | Tickets: turn real rough notes into a ticket with AI on; check nothing was invented; copy into Jira (Markdown and wiki) | pending |
| 3 | Same with AI off (Settings): template draft still works | pending |
| 4 | Test cases: paste a real requirement; export XLSX and open it | pending |
| 5 | Academy: read one lesson, take its quiz, see Progress change | pending |
| 6 | Practice: finish one lab and write a ticket from a finding | pending |
| 7 | Attach a redacted screenshot to a ticket and click "Describe with AI"; check it is labelled and changes nothing | pending |
| 8 | Knowledge: upload a work PDF, ask a question, open the cited source | pending |
| 9 | Backup, change something, restore; the change is gone and attachments are back | pending |
| 10 | QA-024: run the 10-case AI evaluation set (docs/planning/15_AI_MODEL_SELECTION.md) | pending |
| 11 | Rootless Docker: follow the setup steps on Practice > Automation lab, click Check again, run the starter tests (expect valid, 0 of 4 caught), then your own | deferred by owner (2026-12-19) |
