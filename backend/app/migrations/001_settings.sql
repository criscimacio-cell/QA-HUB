-- Single-row settings table (docs/planning/12_DATA_MODEL.md, Phase 1 subset).
-- Explanation style is added in Phase 3 (decision P1-5).
CREATE TABLE settings (
    id TEXT PRIMARY KEY CHECK (id = 'singleton'),
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
    ai_enabled INTEGER NOT NULL DEFAULT 1 CHECK (ai_enabled IN (0, 1)),
    ai_model TEXT NOT NULL DEFAULT 'qwen3:4b-instruct-2507-q4_K_M'
        CHECK (length(ai_model) BETWEEN 1 AND 200),
    ai_timeout_s INTEGER NOT NULL DEFAULT 60 CHECK (ai_timeout_s BETWEEN 5 AND 300),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

INSERT INTO settings (id, created_at, updated_at)
VALUES ('singleton', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
