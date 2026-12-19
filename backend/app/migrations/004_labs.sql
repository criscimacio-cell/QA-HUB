-- Phase 4: practice lab sessions. Lab systems are simulated in code; state is per session.
CREATE TABLE lab_sessions (
    id TEXT PRIMARY KEY,
    lab_key TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('guided', 'independent')),
    seed INTEGER NOT NULL,
    state_json TEXT NOT NULL,
    findings_json TEXT NOT NULL DEFAULT '[]',
    revealed_at TEXT,
    found_defects_json TEXT,
    score_pct INTEGER CHECK (score_pct BETWEEN 0 AND 100),
    started_at TEXT NOT NULL,
    finished_at TEXT
);
CREATE INDEX lab_sessions_lab ON lab_sessions (lab_key, started_at);
