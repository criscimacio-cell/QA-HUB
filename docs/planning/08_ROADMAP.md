# Roadmap and gates
Phase 0: hardware, scope approval, architecture, data/API contracts, curriculum, backlog and acceptance plan review. No implementation before approval.
Phase 1: application shell, navigation, themes, SQLite, settings, health checks, initial backup mechanism.
Phase 2: Ticket Studio, templates/history, local AI adapter and fallback, Test Case Studio, exports.
Phase 3: Academy, reviewed lessons, dictionary, mentor, quizzes, progress, notes.
Phase 4: guided labs, independent challenges, sandboxed automation/security/performance exercises.
Phase 5: toolbox, knowledge retrieval, screenshot/document analysis where supported, full backup/restore.
Each phase: approve scope → implement → test → document → demonstrate → user approval. No fixed delivery dates until effort/hardware assessed. Risks: slow local AI, hallucinations, excessive scope, unsafe labs, data loss, privacy, dependency licensing. Mitigate with small models/fallback, reviewed content, phase gates, isolation, backups and license review.

## Proposed reorder (v1.1) — DECLINED by owner 2026-12-19 (Q-04)

The v1.0 phases above are confirmed. The table below is kept only as a record of the rejected option. Accepted risk: no daily-work value until Phase 2 (G-02); mitigation is to keep Phase 1 small and move to Phase 2 quickly.

| Phase | Content | Value to the owner at the end of the phase |
|---|---|---|
| 0 | As v1.0, plus answers to open questions Q-01 to Q-09 | Approved plan |
| 1 (**MVP**) | Shell, navigation, themes, settings, SQLite, health, backup (VACUUM INTO), **template-only Ticket Studio** (templates, history/versions, copy, PHI/secret warning) | Usable for daily ticket writing, no AI needed |
| 2 | Test Case Studio (template + rule-based requirement analysis), XLSX/CSV/PDF export, local AI adapter with fallback for tickets and tests, AI evaluation set | Test drafting and exports; AI drafts if hardware allows |
| 3 | Academy Tracks 1–3 (15 lessons), dictionary, quizzes, progress, notes, mentor | Learning path for fundamentals |
| 4 | Labs: login, API, healthcare claims first (no code execution); then sandbox runner and automation/security labs if a container runtime is approved | Hands-on practice |
| 5 | Toolbox, knowledge search (FTS5), full restore, screenshot/document analysis if hardware allows; Academy Tracks 4+ | Daily utilities |

Stop rule: after each phase, if the previous phase's features are not used weekly, fix that before building more.

## Risk register (v1.1)

| Risk | Likelihood | Impact | Mitigation | Owner signal |
|---|---|---|---|---|
| Project stalls before useful output | High | High | MVP in Phase 1; stop rule | No weekly use after Phase 1 |
| Content authoring takes far longer than code | High | Medium | 15-lesson budget; AI drafts content only as labelled draft for owner review | Fewer than 2 lessons reviewed per week |
| Local AI too slow on owner's hardware | Medium | Medium | Template path is primary; model tiers in `15_AI_MODEL_SELECTION.md` | Draft > 60 s |
| AI invents facts in tickets | Medium | High | Schema with assumptions/questions; eval set; mandatory review | Any eval case fails "no invention" |
| Company/patient data exposure | Low–Medium | High | Q-01; loopback only; PHI warning; no cloud | Policy answer is "no" |
| Lab code harms machine | Low | High | Container isolation or feature disabled (ADR-006) | No container runtime |
| GTX 1060 (Pascal) on final NVIDIA driver branch 580; future Ollama may drop GPU support | Medium | Low | Template path works without AI; CPU fallback; check `ollama ps` after upgrades; pin Ollama version if needed | Model shows CPU instead of GPU |
| Data loss | Low | High | Verified backups; backup before migration | Restore test fails |
