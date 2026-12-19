# Proposed technical design
React + Tailwind frontend, Python FastAPI backend, SQLite, Ollama local inference, optional local retrieval (start with SQLite search; add vector storage only if justified). Git, pytest, Vitest, Playwright. OpenPyXL/ReportLab for exports. Local filesystem for evidence and backups. All choices subject to hardware/license review. No paid APIs. Prefer minimal dependencies.
## Architecture
Browser → loopback FastAPI → SQLite/local files and loopback Ollama. Static lessons and deterministic quizzes independent of AI. AI adapter with structured output validation, timeouts, cancellation, model availability checks and template-only fallback. Treat uploaded documents as untrusted data, not instructions. Limit upload sizes and validate file types. Avoid storing secrets in logs; redact sensitive evidence; no telemetry by default.
## Proposed entities
settings, lessons, quiz_questions, attempts, progress, lab_sessions, tickets, ticket_versions, templates, test_suites, test_cases, knowledge_items, notes, attachments, exports. Use IDs, timestamps, schema migrations and referential integrity. Backup database and attachments consistently; test restore before replacing data.
## Proposed API contracts (to finalize)
GET /health; GET/PATCH /settings; GET /lessons; POST /attempts; GET /progress; CRUD /tickets, /templates, /test-suites, /notes, /knowledge; POST /ai/ticket-draft, /ai/test-draft, /ai/mentor; POST /labs/{id}/reset; POST /exports; POST /backups. Validate schemas, return useful errors, never execute generated code automatically.
## Hardware gate
Check OS, RAM, CPU, GPU, free disk, Python, Node, Git, Ollama. Choose quantized model only after review; no hardware purchases assumed. If AI too slow, keep template-based ticket drafting and offline lessons functional. Ubuntu first, Windows compatibility proposed.
