# QA Companion
Free, local-only QA learning and productivity app for one user. Status: **Phases 1–5 built.** Phase 1 is closed ([evidence](docs/PHASE1_EVIDENCE.md)). Phases 2–5 were built in one go at the owner's request; automated tests pass in the cloud session but the owner's checks on the Ubuntu machine are pending ([evidence](docs/PHASES2-5_EVIDENCE.md)). The automation lab's code runner only runs through rootless Docker (Q-10), which is not set up on the owner's machine yet; all 15 lessons are unreviewed drafts.

No credentials, patient records or real work data belong in this repository. The app keeps its data outside the repository (`~/.local/share/qa-companion/`).

## Run it (Ubuntu)

Needs: [uv](https://docs.astral.sh/uv/), Node.js 20 or newer, Git. All free.

```bash
git clone -b claude/youthful-bohr-ub7lh5 https://github.com/criscimacio-cell/QA-HUB.git
cd QA-HUB
scripts/setup.sh     # installs project dependencies inside this folder; Python 3.12 via uv
scripts/start.sh     # builds the UI and starts http://127.0.0.1:8765
```

Open http://127.0.0.1:8765. Stop with Ctrl+C.

### Open it like a desktop app (Ubuntu)

```bash
scripts/install-launcher.sh              # adds "QA Companion" to the app menu
scripts/install-launcher.sh --autostart  # same, and starts the server in the background at login
```

Run it from the terminal where `scripts/setup.sh` worked (it records where uv and Node are). Clicking the menu item starts the server if needed, rebuilds the screens only if the code changed, restarts the server after a `git pull` that changed the version, and opens the app in its own window (Chrome or Chromium `--app` mode, separate profile, so browser extensions cannot read your tickets; without Chrome it opens your default browser). Right-click the icon in the app menu for **Quit QA Companion**, which stops the server. The server log is in `~/.local/state/qa-companion/server.log`. `scripts/uninstall-launcher.sh` removes the launcher and the login service and never touches your data. Run `scripts/install-launcher.sh` again if you move the repository folder.

- Data (database, backups, logs) is stored in `~/.local/share/qa-companion/`, outside the repository. Change it with `QA_COMPANION_DATA_DIR=/some/folder scripts/start.sh`; a folder inside the repository is refused.
- The app only listens on 127.0.0.1. Other devices cannot connect, and other websites in your browser are refused.
- Local AI: the Dashboard shows whether Ollama is running and the model in Settings (default `qwen3:4b-instruct-2507-q4_K_M`) is installed. The AI drafts tickets, test cases, mentor answers, knowledge answers and screenshot descriptions; every AI output is labelled and every feature works without it.
- Your own tools (HTML pages, scripts, small local servers) can be added to **Toolbox → My tools** from a private folder outside the repository: see [docs/MY_TOOLS.md](docs/MY_TOOLS.md).
- Tests: `(cd e2e && npx playwright install chromium)` once, then `scripts/test.sh`.
- Development with live reload: `scripts/dev.sh`, then open http://127.0.0.1:5173.

## Repository map
| Path | Purpose |
|---|---|
| AGENTS.md / CLAUDE.md | Rules for coding agents |
| CODEX_START_PROMPT.md | First-session prompt for an agent |
| docs/planning/ | Requirements, decisions, plans (00–20) and backlog |
| docs/planning/20_PHASE1_PLAN.md | Approved Phase 1 plan |
| content/ | Lesson and quiz content (sample lesson, draft) |
| backend/ | FastAPI server, SQLite, migrations, tests |
| frontend/ | React + TypeScript + Tailwind UI, unit tests |
| e2e/ | Playwright end-to-end and accessibility tests |
| scripts/ | setup, start, dev, test, hardware check |
| docs/DEPENDENCIES.md | Licence register |
| docs/MY_TOOLS.md | How to add your own tools to the Toolbox |
| docs/PHASE1_EVIDENCE.md | Phase 1 test results and the owner's manual checklist |
| docs/PHASES2-5_EVIDENCE.md | Phases 2–5 test results, defects found, what is not done, owner checklist |
| CHANGELOG.md | What changed, per version |

## Planning files
| File | Purpose |
|---|---|
| [00_GAP_ANALYSIS.md](docs/planning/00_GAP_ANALYSIS.md) | Review of v1.0: gaps, contradictions, resolutions |
| [01_PRODUCT_REQUIREMENTS.md](docs/planning/01_PRODUCT_REQUIREMENTS.md) … [06_UI_UX.md](docs/planning/06_UI_UX.md) | v1.0 requirements, curriculum, studios, labs, technical design, UI |
| [07_QA_ACCEPTANCE_PLAN.md](docs/planning/07_QA_ACCEPTANCE_PLAN.md) | Acceptance criteria AC01–AC25 |
| [08_ROADMAP.md](docs/planning/08_ROADMAP.md) | Phases (v1.0 confirmed) and risk register |
| [10_BACKLOG.csv](docs/planning/10_BACKLOG.csv) | Backlog |
| [11_TRACEABILITY_MATRIX.md](docs/planning/11_TRACEABILITY_MATRIX.md) | FR → AC → backlog → phase |
| [12_DATA_MODEL.md](docs/planning/12_DATA_MODEL.md) | Tables, fields, backup format |
| [13_API_CONTRACTS.md](docs/planning/13_API_CONTRACTS.md) | Endpoints, payloads, error format |
| [14_SECURITY_PRIVACY.md](docs/planning/14_SECURITY_PRIVACY.md) | Data rules and threat model |
| [15_AI_MODEL_SELECTION.md](docs/planning/15_AI_MODEL_SELECTION.md) | Model selection method |
| [16_CONTENT_SPEC.md](docs/planning/16_CONTENT_SPEC.md) | Lesson/quiz/dictionary formats |
| [17_TEMPLATES.md](docs/planning/17_TEMPLATES.md) | Ticket templates, severity/priority scales |
| [18_DECISIONS_AND_OPEN_QUESTIONS.md](docs/planning/18_DECISIONS_AND_OPEN_QUESTIONS.md) | Owner answers, open questions, ADRs |
| [19_HARDWARE_REPORT.md](docs/planning/19_HARDWARE_REPORT.md) | Owner's hardware and model benchmark |
| [20_PHASE1_PLAN.md](docs/planning/20_PHASE1_PLAN.md) | Phase 1 plan (approved) |

Hardware check (read-only): `bash scripts/09_HARDWARE_CHECK.sh`.
