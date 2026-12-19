# Instructions for Codex
- Read all planning files (`docs/planning/`) before editing code. Treat them as proposed requirements, not evidence of implemented features.
- First inspect hardware and installed tools using read-only commands. Report blockers, dependency licenses, resource requirements and a proposed implementation plan. Do not install or code until the user approves.
- Mandatory software/API/hosting cost must be zero. No paid API, cloud dependency or subscription. Do not silently switch to cloud AI.
- Default teaching style: plain English, analogies, guided steps; optional Taglish. Define jargon before use. Professional ticket output remains concise.
- Never invent evidence, confirmed requirements, test outcomes or reproduction steps. Mark assumptions and missing details.
- Use fictional data; never send company or patient data externally. Bind local services to loopback. Isolate intentionally vulnerable labs; no production targets. Do not execute AI-generated code automatically.
- Implement one approved phase at a time; write tests, run them, report actual results and failures. Update README and CHANGELOG. Do not claim unfinished features work. Preserve existing data and functionality. Ask before destructive changes.

## Owner override (2026-12-19)
The owner suspended the "one approved phase at a time" rule for Phases 2–5, to be built in one go, under three conditions:
1. This note records the suspension.
2. The Phase 4 code runner (automation playground) stays disabled until Q-10 (Docker root risk) is answered. *Q-10 answered 2026-12-19: rootless Docker. The runner is enabled in code but only runs when the Docker daemon reports itself rootless.*
3. Every lesson stays marked as an unreviewed draft (`reviewed_by: null`) until the owner reviews it.
All other rules still apply: tests for each feature, report actual results, no invented evidence, no cloud AI, fictional data only.
