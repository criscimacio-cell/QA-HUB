# QA Companion — planning pack v1.6
Status: proposed baseline; implementation not started. v1.1 adds a review of v1.0 and fills design gaps. v1.2 records the owner's answers to Q-01–Q-09 (confirmed decisions, see `18_DECISIONS_AND_OPEN_QUESTIONS.md`); other v1.1 additions remain **proposals** until approved.
Open this folder in Codex or Claude Code. Start with AGENTS.md and paste CODEX_START_PROMPT.md into the agent. Review the resulting plan before approving implementation. All files are Markdown, CSV, YAML or scripts and editable. Hardware and model selection remain pending. No credentials or patient records belong in this repository.

## Files
| File | Purpose |
|---|---|
| AGENTS.md / CLAUDE.md | Rules for coding agents |
| CODEX_START_PROMPT.md | First-session prompt |
| 00_GAP_ANALYSIS.md | **v1.1** Review of v1.0: gaps, contradictions, recommendations |
| 01–06 | v1.0 requirements, curriculum, studios, labs, technical design, UI |
| 07_QA_ACCEPTANCE_PLAN.md | Acceptance criteria AC01–AC15, **v1.1** measurable versions and AC16–AC25 |
| 08_ROADMAP.md | Phases, **v1.1** proposed MVP-first reorder and risk register |
| 09_HARDWARE_CHECK.sh / .ps1 | Read-only hardware check (Linux/macOS, **v1.1** Windows) |
| 10_BACKLOG.csv | Backlog, **v1.1** adds QA-018 to QA-032 |
| 11_TRACEABILITY_MATRIX.md | **v1.1** FR → AC → backlog → phase |
| 12_DATA_MODEL.md | **v1.1** Tables, fields, backup format |
| 13_API_CONTRACTS.md | **v1.1** Endpoints, payloads, error format, AI adapter |
| 14_SECURITY_PRIVACY.md | **v1.1** Data rules and threat model |
| 15_AI_MODEL_SELECTION.md | **v1.1** Model shortlist by hardware tier, licences, evaluation set |
| 16_CONTENT_SPEC.md | **v1.1** Lesson/quiz/dictionary file formats, content budget |
| 17_TEMPLATES.md | **v1.1** Severity/priority scales, templates, no-AI fallback rules, worked example |
| 18_DECISIONS_AND_OPEN_QUESTIONS.md | **v1.1** Open questions Q-01–Q-09, ADRs, repo structure |
| 19_HARDWARE_REPORT.md | **v1.3** Owner's hardware, assessment, model recommendation |
| 20_PHASE1_PLAN.md | **v1.6** Detailed Phase 1 plan for owner approval |
| content/ | **v1.1** Reference sample lesson and quiz (draft, not reviewed) |
