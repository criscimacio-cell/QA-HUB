# Gap analysis of planning pack v1.0

Status: review findings for v1.1. Everything here is a **proposal** until the owner approves it. It changes no confirmed requirement.

Severity key: **Blocker** = must be resolved before Phase 1 starts. **Major** = must be resolved before the phase it affects. **Minor** = fix when convenient.

## 1. Scope and sequencing

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| G-01 | Blocker | Scope is very large for a one-person, zero-budget project: 23 FRs, 12 learning tracks, 10 labs, a sandboxed automation runner, document/screenshot AI. Nothing defines a minimum viable product (MVP). | Name the MVP: Ticket Studio and Test Case Studio running on templates only, with local persistence and export. Everything else is post-MVP. See `08_ROADMAP.md` (proposed reorder). |
| G-02 | Major | Phase 1 (shell, themes, settings, backup) has no daily-work value. The owner gets the first useful result only in Phase 2. That raises the chance the project stalls. | Move the template-only Ticket Studio into Phase 1. AI comes in Phase 2 as an enhancement, not a dependency. |
| G-03 | Blocker | The biggest cost is content, not code. "Reviewed static content" for 12 tracks, every lesson carrying 12 parts (lesson contract), is hundreds of hours of writing and review. No one is named as author or reviewer, and no lesson count is set. | Set a content budget: Phase 3 ships Track 1 to Track 3 only (Foundations, Manual, Defects) with about 5 lessons each. Name the reviewer (the owner). Lessons are files in Git, see `16_CONTENT_SPEC.md`. |
| G-04 | Major | "Optional Taglish" plus 6 other modes (beginner, professional, advanced, practice, interview) multiplies content. Static content cannot cover 7 modes. | Static lessons: English only, one level. Taglish and other modes come from the AI mentor as a rewrite of reviewed content, labelled "AI rewrite, not reviewed". |

## 2. Contradictions between files

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| G-05 | Blocker | The product is for "daily QA work" (Ticket Studio takes real observations), but AGENTS.md says "never send company or patient data externally" and README says no patient records. Real tickets will hold company data. The plan never says whether company data may be **stored locally**. | Decide (Q-01 in `18_DECISIONS_AND_OPEN_QUESTIONS.md`). Proposal: company data may be stored locally only, never leaves loopback; patient identifiers (PHI) are never pasted, and the app warns on likely PHI patterns. **Check your employer's policy on personal tools first**; that is outside this plan's control. |
| G-06 | Major | FR-018 automation playground and FR-016 security labs need isolation ("isolated runners, restricted filesystem/network"). The design names no isolation technology. On a personal laptop without containers this cannot be met. | Name the mechanism: Podman (free, Apache 2.0) or Docker Engine (free) with `--network none`. If neither is installed, labs that run code are disabled, not weakened. See ADR-006. |
| G-07 | Major | "Offline core after initial downloads" vs. local AI: model files are 2 to 5 GB each, and a vision model for FR-021 is another download. Disk and download needs are not stated. | State in Settings the downloaded models and their size. Offline core = everything except AI must work with no model installed (AC04). |
| G-08 | Major | Template-only fallback must still "classify" input and "identify missing facts" (Ticket Studio flow). Without AI, how? Not specified. | Fallback: user picks the type manually; missing facts = required template fields left empty. Deterministic, testable. See `17_TEMPLATES.md`. |
| G-09 | Minor | AGENTS.md is a Codex convention. Other agents (Claude Code reads `CLAUDE.md`) would miss the rules. | Added `CLAUDE.md` that points to AGENTS.md. |

## 3. Requirements that cannot be tested yet

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| G-10 | Major | FR-008, FR-009 (PDF), FR-012, FR-013, FR-017, FR-018, FR-019, FR-020, FR-021, FR-022 have no acceptance criterion of their own, or only a partial one. See `11_TRACEABILITY_MATRIX.md`. | Added AC16 to AC25 in `07_QA_ACCEPTANCE_PLAN.md`. |
| G-11 | Major | Several ACs are subjective: "readable contrast", "explanations define jargon and include analogies", "useful errors". | Measurable versions: WCAG 2.2 AA (4.5:1 text contrast); lesson linter checks the contract sections exist; error body follows one schema (`13_API_CONTRACTS.md`). |
| G-12 | Major | "Progress based on demonstrated assessment" and "no invented mastery scores", but no formula for mastery. | Proposal: a lesson is *mastered* when its quiz is passed with at least 80% on any attempt; track progress = mastered lessons / lessons. Shown as a count, not a made-up skill level. |
| G-13 | Major | Severity and priority are "recommendations", but no scale is defined, so recommendations cannot be checked. | Defined S1 to S4 and P1 to P4 in `17_TEMPLATES.md`. |
| G-14 | Minor | AC14 says performance targets come "after benchmark", so no phase can pass it. | Interim targets in `07_QA_ACCEPTANCE_PLAN.md` for non-AI paths; AI targets set after QA-001. |

## 4. Design gaps

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| G-15 | Major | Entities listed by name only; no fields, keys, or deletion rules. | `12_DATA_MODEL.md`. |
| G-16 | Major | API contracts are endpoint names only; no payloads, error format, pagination, or versioning. | `13_API_CONTRACTS.md`. |
| G-17 | Major | No threat model, although the app ingests untrusted documents, runs an LLM on them (prompt injection), and hosts vulnerable labs. | `14_SECURITY_PRIVACY.md`. |
| G-18 | Major | Backup: copying a live SQLite file can produce a corrupt backup. | Use SQLite's online backup API or `VACUUM INTO`, then verify with `PRAGMA integrity_check` before reporting success. |
| G-19 | Major | Model choice deferred entirely. Licences differ a lot between model families, and some differ between sizes of the same family. | `15_AI_MODEL_SELECTION.md`: candidate list per RAM tier with licence notes and an evaluation set. |
| G-20 | Minor | Lesson content format, versioning, and how reviewed content is marked are not defined. | `16_CONTENT_SPEC.md`. |
| G-21 | Minor | Hardware script: fails on machines without `lspci`, misses NVIDIA VRAM, Docker/Podman, free space in the home folder, Windows. | Improved `09_HARDWARE_CHECK.sh`, added `09_HARDWARE_CHECK.ps1`. |
| G-22 | Minor | No `.gitignore`: the database, backups, model files, and uploaded evidence could be committed by accident. | Added `.gitignore`. |
| G-23 | Minor | Two runtimes (Node for React, Python for FastAPI) double dependency upkeep. Acceptable because Python is needed for pytest/Playwright labs anyway, but it is a cost. | Keep. Build the frontend to static files served by FastAPI, so the user runs one process. |
| G-24 | Minor | No data retention rule: ticket history and attachments grow forever. | Settings option, off by default: prompt to archive items older than N months. |

## 5. What is good and should stay

- Phase gates with owner approval and "do not claim unfinished features work": this prevents the usual failure of AI-built projects.
- Template-only fallback as a first-class path (AC04): the app stays useful when the model is slow or missing.
- Loopback-only binding, no telemetry, XXE disabled, uploaded documents treated as data: correct defaults.
- Ticket rule "unknown fields marked not provided; proposed expected behaviour separated from confirmed rules": this is the single most valuable rule in the pack for a QA tool.

## 6. Resolution after owner answers (2026-12-19)

| Finding | Status |
|---|---|
| G-01, G-02 | MVP-first reorder **declined** (Q-04). Risk accepted: no daily-work value before Phase 2. |
| G-03 | Resolved: 15-lesson budget, owner reviews (Q-05, Q-06). |
| G-04 | Resolved: Taglish in dictionary only; lessons English only (Q-08). |
| G-05 | Resolved: company work data stored locally; employer policy checked; PHI still excluded (Q-01). |
| G-06 | Resolved: Docker Engine (Q-03, ADR-006). |
| G-12 | Resolved: ≥ 80% once (Q-09). |
| G-21 | Linux script is the primary check (Q-02); Windows script kept but not maintained. |
| Others | Still proposals; approved or changed during Phase 0 review. |

