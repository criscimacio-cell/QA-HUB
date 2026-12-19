-- Phase 3: learner state. Lesson and quiz content stays in content/ (Git), not here.
CREATE TABLE attempts (
    id TEXT PRIMARY KEY,
    lesson_key TEXT NOT NULL,
    quiz_version_hash TEXT NOT NULL,
    answers_json TEXT NOT NULL,
    score_pct INTEGER NOT NULL CHECK (score_pct BETWEEN 0 AND 100),
    passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
    created_at TEXT NOT NULL
);
CREATE INDEX attempts_lesson ON attempts (lesson_key, created_at);

CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    lesson_key TEXT,
    ticket_id TEXT,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);
CREATE INDEX notes_lesson ON notes (lesson_key) WHERE deleted_at IS NULL;
