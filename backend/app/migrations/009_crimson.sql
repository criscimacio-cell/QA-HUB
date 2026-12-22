-- The Editorial Precision design (docs/DESIGN_SYSTEM.md) makes crimson the default accent.
-- SQLite cannot change a CHECK constraint in place, so the one-row settings table is rebuilt.
-- Plum was the default for a few hours (0.15.0); settings still on it move to crimson.
CREATE TABLE settings_new (
    id TEXT PRIMARY KEY CHECK (id = 'singleton'),
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
    ai_enabled INTEGER NOT NULL DEFAULT 1 CHECK (ai_enabled IN (0, 1)),
    ai_model TEXT NOT NULL DEFAULT 'qwen3:4b-instruct-2507-q4_K_M'
        CHECK (length(ai_model) BETWEEN 1 AND 200),
    ai_timeout_s INTEGER NOT NULL DEFAULT 60 CHECK (ai_timeout_s BETWEEN 5 AND 300),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    ai_vision_model TEXT NOT NULL DEFAULT 'qwen3-vl:2b' CHECK (length(ai_vision_model) BETWEEN 1 AND 200),
    accent TEXT NOT NULL DEFAULT 'crimson'
        CHECK (accent IN ('crimson', 'plum', 'indigo', 'petrol', 'graphite', 'green'))
);
INSERT INTO settings_new (id, theme, ai_enabled, ai_model, ai_timeout_s, created_at, updated_at, ai_vision_model, accent)
SELECT id, theme, ai_enabled, ai_model, ai_timeout_s, created_at, updated_at, ai_vision_model,
       CASE accent WHEN 'plum' THEN 'crimson' ELSE accent END
FROM settings;
DROP TABLE settings;
ALTER TABLE settings_new RENAME TO settings;
