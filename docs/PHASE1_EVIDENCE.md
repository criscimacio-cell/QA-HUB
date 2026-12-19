# Phase 1 evidence

Rule (docs/planning/11_TRACEABILITY_MATRIX.md): a phase closes only when every acceptance criterion mapped to it has recorded evidence.

## Automated tests (cloud session, 2026-12-19)

Environment: Linux container, Python 3.12.3 (uv), Node 22, Chromium (Playwright 1.63.0). No GPU and no Ollama; Ollama is replaced by a fake in backend tests and by an unreachable address in browser tests.

Command: `scripts/test.sh`

| Suite | Result |
|---|---|
| Backend lint (`ruff check`) | passed |
| Backend tests (`pytest`) | 88 passed, 0 failed |
| Frontend type check (`tsc -b`) | passed |
| Frontend unit tests (`vitest`) | 37 passed, 0 failed |
| Frontend build (`vite build`) | passed |
| End-to-end and accessibility (`playwright`) | 31 passed, 0 failed |

Manual run of `start.sh` in the cloud session: startup to first health answer 0.48 s; `/`, `/settings`, `/academy` answered in 2–11 ms; a request with a foreign `Host` header got 403.

Defects found during Phase 1 and fixed:
1. The theme radio button did not show the new choice until the server answered (found by Playwright). It now updates at once and is undone if saving fails; covered by a unit test.
2. FastAPI 0.168 includes OpenTelemetry that environment variables could enable. Now disabled in code; covered by a test.

### Acceptance criteria covered

| AC | Evidence |
|---|---|
| AC01 app starts, navigation works, no external service needed | e2e: every section via sidebar and direct link, no console errors; backend health works with Ollama down |
| AC02 settings persist after restart | backend: new app instance on same data folder; e2e: reload keeps dark theme and AI timeout |
| AC04 (groundwork) AI unavailable is reported clearly | backend: 4 AI states with fake Ollama; e2e: "Not reachable" with the `ollama serve` hint |
| AC11 (partial: backup + verify) | backend: zip contents, hashes, integrity, corrupted DB → no file, verify detects altered byte / newer schema / missing manifest / unsafe paths; e2e: create, check, download from the UI |
| AC12 keyboard, contrast, responsive, states | e2e: axe-core (WCAG 2.0/2.1/2.2 A/AA tags) on 10 pages × 2 themes: 0 serious/critical; keyboard-only path; 768 px without horizontal scroll; unit tests for loading, error and empty states |
| AC13 loopback only, no telemetry, no secret logging | backend: non-loopback host refused, remote Ollama URL refused, logs contain no body/query, FastAPI telemetry off |
| AC25 foreign Host/Origin rejected | backend: Host/Origin/null-origin tests; e2e: page on another origin cannot read the API |

## Manual checks on the owner's machine

Owner's Ubuntu 22.04 machine (GTX 1060, Ollama 0.20.5). The owner reported on 2026-12-19 that **all seven checks passed**. The owner gave no measured figures (test counts, startup time), so none are recorded here.

| # | Check | How | Result | Date |
|---|---|---|---|---|
| 1 | Setup and start work on a fresh clone | `scripts/setup.sh`, then `scripts/start.sh`, open http://127.0.0.1:8765 | Passed (owner-reported) | 2026-12-19 |
| 2 | All automated tests pass on Ubuntu 22.04 | `(cd e2e && npx playwright install chromium)` once, then `scripts/test.sh` | Passed (owner-reported) | 2026-12-19 |
| 3 | Dashboard shows AI **Ready** with Ollama running | open Dashboard | Passed (owner-reported) | 2026-12-19 |
| 4 | Dashboard shows AI **Not reachable** with Ollama stopped | `sudo systemctl stop ollama`, press "Check again"; then `sudo systemctl start ollama` | Passed (owner-reported) | 2026-12-19 |
| 5 | Another device on your network cannot connect | from your phone on the same Wi-Fi, open `http://<your computer's IP>:8765` (find the IP with `hostname -I`): it must fail | Passed (owner-reported) | 2026-12-19 |
| 6 | Startup ≤ 5 s, page change ≤ 1 s (AC14 interim) | time from `start.sh` "Starting server" to the page loading; click through the menu | Passed (owner-reported) | 2026-12-19 |
| 7 | Backup file is in the data folder, outside the repository | Settings → Create backup now; `ls ~/.local/share/qa-companion/backups` | Passed (owner-reported) | 2026-12-19 |
