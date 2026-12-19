# QA acceptance plan
Run unit, integration and end-to-end tests per approved phase. Record actual evidence and failures. Use fictional fixtures only.
- AC01: App starts locally and dashboard/navigation work; no external service required.
- AC02: Theme/settings persist after restart.
- AC03: Ticket draft follows selected template; missing facts flagged; user edits/save/copy work.
- AC04: AI unavailable produces clear error and template fallback; no cloud call.
- AC05: Test cases trace to requirements and uncertain behavior is flagged; export opens correctly.
- AC06: Static lessons, dictionary and quizzes work offline; explanations define jargon and include analogies.
- AC07: Quiz feedback explains answers; attempts and progress persist; no invented mastery scores.
- AC08: Labs use fictional data, reset deterministically, and cannot reach real targets by default.
- AC09: Upload limits, malformed files, XML external entities and unsafe paths handled safely.
- AC10: Knowledge retrieval treats source content as data and identifies source; no invented citations.
- AC11: Backup/restore preserves records and attachments; invalid backup rejected without data loss.
- AC12: Keyboard navigation, readable contrast, responsive layout, error and empty states verified.
- AC13: No unauthorized external traffic or secret logging; local services bind loopback.
- AC14: Performance targets set after hardware benchmark; measure actual response times.
- AC15: Regression suite passes before release; unresolved defects disclosed.

## v1.1 additions (proposed, pending approval)

Measurable versions of v1.0 criteria:
- AC06 measurable: the content linter (`16_CONTENT_SPEC.md`) passes for every lesson; this checks required sections, including analogy and definitions, exist.
- AC12 measurable: WCAG 2.2 AA; axe-core run in Playwright reports 0 serious/critical violations on every main page in light and dark theme; every action reachable by keyboard with a visible focus ring; layout usable at 1280×720 and 768 px wide.
- AC14 interim targets (non-AI, on the owner's machine): app start ≤ 5 s; page navigation ≤ 1 s; template ticket draft ≤ 300 ms; XLSX export of 500 test cases ≤ 5 s. AI targets (proposed from the 2026-12-19 benchmark: GTX 1060, 34 tokens/s, see `19_HARDWARE_REPORT.md`): structured defect draft ≤ 20 s; requirement analysis of one page ≤ 30 s; first visible progress (a loading state with a Cancel button) within 1 s; cancel stops generation within 2 s. Re-confirm after the evaluation set with the non-thinking model.

New criteria for requirements that had none (see `11_TRACEABILITY_MATRIX.md`):
- AC16 (FR-006): Every save creates a new ticket version; older versions are viewable and restorable; AI-generated and user-edited versions are distinguishable.
- AC17 (FR-008): Requirement analysis lists testable statements, ambiguous terms (at least: fast, user-friendly, appropriate, etc., as needed, should) and gaps, each tied to the source sentence; works without AI.
- AC18 (FR-009): PDF export of a ticket and of a test suite opens in a standard PDF reader, contains all fields, and renders non-ASCII text (e.g. ñ) correctly.
- AC19 (FR-012): Dictionary search finds terms by name and by related term, works offline, and each entry has plain, analogy and technical definitions.
- AC20 (FR-013): Mentor answers are labelled AI, state which lesson section they used or say "general knowledge", and decline to answer with patient or credential data in the question (warning shown). With AI unavailable, the mentor shows the relevant lesson section and dictionary entries instead.
- AC21 (FR-017): Guided exercises show hints before answers and record completion only after the learner's answer is checked.
- AC22 (FR-018): User code runs only after an explicit Run click; in a container with no network; killed after the time limit (default 60 s); cannot read files outside its workspace (verified by a test that tries to read the app database and reach an external host, both must fail). No container runtime → Run button disabled with an explanation.
- AC23 (FR-019): Each toolbox tool has unit tests with valid, invalid and edge inputs; JWT decoder states clearly that the signature is not verified; HTTP client sends nothing until the user clicks Send.
- AC24 (FR-021/022): Screenshot/document analysis is labelled AI, never adds facts to a ticket without user acceptance, ignores instructions embedded in the file (prompt-injection fixture), and the manual input path works when no vision model is installed.
- AC25 (NFR security): Requests with a foreign `Origin` or `Host` header are rejected; the server refuses to start on a non-loopback address; logs from a full test run contain no request bodies, tokens, or fixture PHI strings.
