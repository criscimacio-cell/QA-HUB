-- Phase 2: Ticket Studio and Test Case Studio (docs/planning/12_DATA_MODEL.md).
CREATE TABLE templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
    ticket_type TEXT NOT NULL,
    fields_json TEXT NOT NULL,
    is_builtin INTEGER NOT NULL DEFAULT 0 CHECK (is_builtin IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

CREATE TABLE tickets (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES templates (id),
    ticket_type TEXT NOT NULL,
    title TEXT NOT NULL,
    module TEXT,
    environment TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final', 'archived')),
    source TEXT NOT NULL CHECK (source IN ('manual', 'template', 'ai')),
    severity_suggested TEXT CHECK (severity_suggested IN ('S1', 'S2', 'S3', 'S4')),
    current_version_no INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);
CREATE INDEX tickets_updated ON tickets (updated_at);

-- Append-only: rows are never updated (history, and AI output vs user edits).
CREATE TABLE ticket_versions (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL REFERENCES tickets (id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    body_json TEXT NOT NULL,
    missing_fields_json TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('manual', 'template', 'ai')),
    ai_model TEXT,
    ai_prompt_hash TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (ticket_id, version_no)
);
CREATE TRIGGER ticket_versions_no_update BEFORE UPDATE ON ticket_versions
BEGIN
    SELECT RAISE(ABORT, 'ticket_versions are append-only');
END;

CREATE TABLE test_suites (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    requirement_source TEXT NOT NULL,
    requirement_ref TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- No pass/fail column on purpose: generated cases are drafts, never executed results.
CREATE TABLE test_cases (
    id TEXT PRIMARY KEY,
    suite_id TEXT NOT NULL REFERENCES test_suites (id) ON DELETE CASCADE,
    case_key TEXT NOT NULL,
    requirement_ref TEXT,
    module TEXT,
    scenario TEXT NOT NULL,
    case_type TEXT NOT NULL CHECK (case_type IN ('positive', 'negative', 'boundary', 'business_rule',
        'security', 'integration', 'regression', 'accessibility', 'performance')),
    priority TEXT NOT NULL DEFAULT 'P2' CHECK (priority IN ('P1', 'P2', 'P3', 'P4')),
    preconditions TEXT NOT NULL DEFAULT '',
    test_data TEXT NOT NULL DEFAULT '',
    steps_json TEXT NOT NULL DEFAULT '[]',
    expected_result TEXT NOT NULL,
    clarification TEXT,
    review_status TEXT NOT NULL DEFAULT 'draft'
        CHECK (review_status IN ('draft', 'reviewed', 'needs_clarification')),
    source TEXT NOT NULL CHECK (source IN ('manual', 'rules', 'ai')),
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (suite_id, case_key)
);

CREATE TABLE requirement_gaps (
    id TEXT PRIMARY KEY,
    suite_id TEXT NOT NULL REFERENCES test_suites (id) ON DELETE CASCADE,
    requirement_ref TEXT,
    text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'dropped')),
    answer TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
