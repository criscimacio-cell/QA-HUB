-- Phase 5: attachments, knowledge base with full-text search, vision model setting.
CREATE TABLE attachments (
    id TEXT PRIMARY KEY,
    sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
    redacted INTEGER NOT NULL DEFAULT 0 CHECK (redacted IN (0, 1)),
    owner_type TEXT NOT NULL CHECK (owner_type IN ('ticket', 'knowledge', 'lab')),
    owner_id TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX attachments_owner ON attachments (owner_type, owner_id);
CREATE INDEX attachments_sha ON attachments (sha256);

CREATE TABLE knowledge_items (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL CHECK (source_type IN ('note', 'upload')),
    attachment_id TEXT REFERENCES attachments (id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
);

-- A self-contained FTS table (not external-content), so VACUUM INTO backups keep it in step.
CREATE VIRTUAL TABLE knowledge_fts USING fts5(item_id UNINDEXED, title, body, tokenize = 'unicode61');

CREATE TRIGGER knowledge_ai AFTER INSERT ON knowledge_items WHEN new.deleted_at IS NULL BEGIN
    INSERT INTO knowledge_fts (item_id, title, body) VALUES (new.id, new.title, new.body);
END;
CREATE TRIGGER knowledge_au AFTER UPDATE ON knowledge_items BEGIN
    DELETE FROM knowledge_fts WHERE item_id = old.id;
    INSERT INTO knowledge_fts (item_id, title, body)
        SELECT new.id, new.title, new.body WHERE new.deleted_at IS NULL;
END;
CREATE TRIGGER knowledge_ad AFTER DELETE ON knowledge_items BEGIN
    DELETE FROM knowledge_fts WHERE item_id = old.id;
END;

ALTER TABLE settings ADD COLUMN ai_vision_model TEXT NOT NULL DEFAULT 'qwen3-vl:2b'
    CHECK (length(ai_vision_model) BETWEEN 1 AND 200);
