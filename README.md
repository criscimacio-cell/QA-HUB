# QA Companion
Free, local-only QA learning and productivity app for one user. Status: **Phase 1 (application shell) in progress**; planning pack v1.6 approved for Phase 1.

No credentials, patient records or real work data belong in this repository. The app keeps its data outside the repository (`~/.local/share/qa-companion/`).

## Repository map
| Path | Purpose |
|---|---|
| AGENTS.md / CLAUDE.md | Rules for coding agents |
| CODEX_START_PROMPT.md | First-session prompt for an agent |
| docs/planning/ | Requirements, decisions, plans (00–20) and backlog |
| docs/planning/20_PHASE1_PLAN.md | Approved Phase 1 plan |
| content/ | Lesson and quiz content (sample lesson, draft) |
| scripts/ | Hardware check and run scripts |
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
