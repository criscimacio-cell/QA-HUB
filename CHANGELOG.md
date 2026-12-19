# Changelog
## Planning v1.3 (2026-12-19)
Hardware report received (QA-001 in progress). No application code written; no model benchmark run yet.
- Added 19_HARDWARE_REPORT.md: GTX 1060 6 GB + 23 GiB RAM, Ollama already on loopback, four models present. Recommendation: `qwen3:4b` for drafts (to pull and evaluate), `llama3.2:3b` as comparison, `qwen3-vl:2b` for later screenshot analysis.
- ADR-002: Python 3.12 via uv, because Ubuntu 22.04 ships 3.10.
- Risk register: Pascal GPU on final driver branch.
## Planning v1.2 (2026-12-19)
Owner answered open questions Q-01 to Q-09. No application code written.
- Confirmed: local storage of company work data (policy checked; no PHI), Ubuntu/Linux first, Docker Engine for isolation, original v1.0 roadmap (reorder declined), 15 lessons in Tracks 1–3 reviewed by owner, Jira output in both Markdown and wiki markup, Taglish in dictionary only, mastery = ≥ 80% once.
- Backlog QA-018 and QA-023 moved to Phase 2 to follow Ticket Studio under the v1.0 roadmap; traceability matrix phases updated.
- ADR-006 now specifies Docker hardening flags and the docker-group/root caution.
- QA-031 marked Done. Backlog CSV line endings made consistent (CRLF, as in v1.0; v1.1 had mixed endings).
## Planning v1.1
Review of v1.0 and gap-filling proposals. No application code written; no tests of an application executed.
- Added gap analysis (24 findings), traceability matrix, data model, API contracts, security/privacy threat model, AI model selection method, content specification, templates and scales, decisions/open questions.
- Acceptance plan: measurable versions of AC06, AC12, AC14; new AC16–AC25 for requirements that had no criterion.
- Roadmap: proposed MVP-first reorder (template Ticket Studio in Phase 1) and risk register. v1.0 phases unchanged until approved.
- Backlog: QA-018 to QA-032.
- Hardware check: no longer fails without lspci; adds NVIDIA VRAM, uv, Podman/Docker, Ollama models, port check, macOS; new Windows PowerShell version (not executed on Windows).
- Added CLAUDE.md, .gitignore, and a reference sample lesson with quiz.
## Planning v1.0
Initial proposed requirements and Codex handoff. No application code or tests executed.
