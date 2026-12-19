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
