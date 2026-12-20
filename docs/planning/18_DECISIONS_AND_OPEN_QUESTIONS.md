# Decisions and open questions (v1.2)

## Owner answers (2026-12-19)

All nine questions are answered. These answers are **confirmed decisions** and override the proposals elsewhere in the pack where they differ.

| ID | Decision |
|---|---|
| Q-01 | Real company work data may be stored **locally**. Owner has checked the employer's policy. Patient data (PHI) is still never entered; the PHI/secret warning stays. |
| Q-02 | Main OS: **Ubuntu/Linux**. Windows not planned for now. |
| Q-03 | Container runtime: **Docker** (Docker Engine). |
| Q-04 | Roadmap: **original v1.0 phases**. The MVP-first reorder is declined. Ticket Studio stays in Phase 2. |
| Q-05 | First Academy release: **15 lessons, Tracks 1–3**. Extended by the owner on 2026-12-20 ("add more lessons to the academy"): 29 lessons, with 2 more in Track 2 and first lessons in Tracks 4 (Web), 5 (API), 6 (Database), 7 (Security) and 12 (Advanced); then 41 lessons, with two each in Tracks 8–11 (Automation, Integration, Performance, Specialized) and three each in Security and Advanced. All remain unreviewed drafts (Q-06). |
| Q-06 | Lesson reviewer: **owner**. Unreviewed lessons show a "draft, not reviewed" banner. |
| Q-07 | Jira-ready output: **both** Markdown (Jira Cloud) and wiki markup (Server/Data Center), chosen per ticket. |
| Q-08 | Taglish: **dictionary only** (reviewed `taglish` line per entry). Lessons stay English. No Taglish lesson mode or AI Taglish rewrite is planned. |
| Q-09 | Mastery: quiz passed with **≥ 80% once**. |

## Owner override (2026-12-19)

Phases 2–5 are built in one go without per-phase plan approval (see AGENTS.md, "Owner override"). The code runner stays disabled until Q-10 is answered; all lessons stay unreviewed drafts.

## New open question (2026-12-19, needed before Phase 4)

| ID | Question | Why it matters | Proposed default |
|---|---|---|---|
| Q-10 | **Answered 2026-12-19: (a) rootless Docker.** Setup deferred by the owner the same day: the automation lab stays unavailable (it refuses root Docker) until rootless Docker is set up. Docker is not rootless and your user is in the `docker` group (root-equivalent). For the Phase 4 sandbox runner: (a) set up rootless Docker for the app, (b) use rootless Podman for the runner only, or (c) accept the risk? | With (c), any bug or malicious dependency in the app can gain root on your machine through Docker. | (a) rootless Docker, set up at the start of Phase 4. |

## Open questions as originally asked (v1.1)

| ID | Question | Why it matters | Proposed default |
|---|---|---|---|
| Q-01 | May real company work data (not patient data) be stored in the app locally? Have you checked your employer's policy on personal tools? | Decides whether Ticket Studio is used for real work or only anonymised practice (G-05). | Yes, local only, with PHI/secret warning. Owner confirms policy. |
| Q-02 | Which OS is the main machine: Ubuntu, Windows, or both? | Changes install scripts, container runtime, path handling. | Ubuntu first (v1.0), Windows later. |
| Q-03 | Is a container runtime (Podman or Docker) acceptable to install? | Without it, automation playground and code-running labs are disabled (G-06). | Podman. |
| Q-04 | Accept the reordered roadmap (template Ticket Studio in Phase 1)? | Earlier daily value (G-02). | Yes. |
| Q-05 | Accept the Academy content budget (15 lessons, Tracks 1–3 first)? | Content is the largest effort (G-03). | Yes. |
| Q-06 | Who reviews lessons, and is "reviewed by owner" enough? | Reviewed static content is a requirement. | Owner reviews; unreviewed lessons show a banner. |
| Q-07 | Does the Jira-ready output need to match a specific Jira setup (custom fields, wiki markup vs. Markdown)? | Jira Cloud's new editor uses Markdown-like input; Server/Data Center uses wiki markup. | Offer both. |
| Q-08 | Is Taglish needed in static content, or only from the AI mentor? | Content cost (G-04). | AI mentor only, labelled. |
| Q-09 | Mastery rule: pass ≥ 80% once? | No invented scores (G-12). | Yes. |

## Architecture decision records (proposed)

Each ADR: context → decision → consequence. Status **Proposed** until the owner approves. ADR-006 runtime choice confirmed by Q-03.

- **ADR-001 Stack.** React + Tailwind (Vite) frontend built to static files and served by FastAPI; SQLite; Ollama. One process to run. Two toolchains to maintain is the accepted cost.
- **ADR-002 Python tooling.** `uv` for Python dependencies and lockfile (fast, free, MIT/Apache). Python 3.12+, installed with `uv python install 3.12` because the owner's Ubuntu 22.04 ships 3.10 (see `19_HARDWARE_REPORT.md`). The system Python is never replaced.
- **ADR-003 Content in Git, state in SQLite.** Lessons, quizzes, dictionary are files (`16_CONTENT_SPEC.md`).
- **ADR-004 AI optional by design.** Every AI feature has a non-AI path or is clearly disabled. No code path blocks on the model.
- **ADR-005 Search.** SQLite FTS5 for knowledge search. Vector search only if FTS5 fails measured retrieval tests.
- **ADR-006 Isolation.** Code-running features run in **Docker Engine** (Q-03) with `--network none`, `--read-only`, a single writable tmpfs, `--memory`, `--cpus`, `--pids-limit`, a time limit, and as a non-root user inside the container. No Docker → feature disabled, not downgraded. Caution: membership of the `docker` group is equivalent to root on the host; prefer Docker's rootless mode, and the app must never mount the host's Docker socket into a container. Q-10 answered (2026-12-19): **rootless Docker**. The runner checks on every run that the daemon reports `name=rootless` and refuses otherwise; it never falls back to root Docker. Extra flags: `--cap-drop ALL`, `--security-opt no-new-privileges`, `--user 65534:65534`, code folder mounted read-only, `--memory-swap` equal to `--memory`. Needs cgroup v2 delegation for CPU limits (setup steps in the app).
- **ADR-007 Port.** API on `127.0.0.1:8765`. Configurable; host fixed to loopback.
- **ADR-008 Exports.** OpenPyXL (MIT) for XLSX, Python `csv` for CSV, ReportLab (BSD) for PDF.
- **ADR-009 Tests.** pytest (backend), Vitest (frontend units), Playwright (end-to-end, also used for the accessibility checks with axe-core, MPL-2.0).

## Proposed repository structure (after approval)

```
backend/
  app/ (main.py, api/, services/, ai/, db/, models/)
  prompts/
  migrations/
  tests/ (unit/, integration/, ai_eval/)
frontend/
  src/ (pages/, components/, lib/)
  tests/
e2e/
content/ (lessons/, quizzes/, dictionary.yaml, tracks.yaml)
labs/ (one folder per lab: app, seed data, known_defects.yaml)
docs/ (planning files move here once implementation starts; DEPENDENCIES.md)
scripts/ (hardware check, dev run, backup CLI)
data/            # gitignored: database, attachments, backups
```
