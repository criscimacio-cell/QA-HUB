-- Spaced review (app 0.7.0). One row per mastered lesson. Mastery itself is unchanged
-- (owner decision Q-09: passed once with 80% or more); this only schedules re-quizzes.
-- stage = reviews passed in a row since mastery or the last missed review (0-3).
CREATE TABLE lesson_reviews (
    lesson_key TEXT PRIMARY KEY,
    stage INTEGER NOT NULL DEFAULT 0 CHECK (stage BETWEEN 0 AND 3),
    due_on TEXT NOT NULL,
    last_reviewed_at TEXT,
    last_result TEXT CHECK (last_result IN ('passed', 'missed')),
    updated_at TEXT NOT NULL
);
CREATE INDEX lesson_reviews_due ON lesson_reviews (due_on);

-- Lessons mastered before this version: first review 3 days after the first pass.
INSERT INTO lesson_reviews (lesson_key, stage, due_on, updated_at)
SELECT lesson_key, 0, date(MIN(created_at), '+3 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM attempts
WHERE passed = 1
GROUP BY lesson_key;
