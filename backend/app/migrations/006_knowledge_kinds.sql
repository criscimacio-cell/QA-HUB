-- Knowledge notes get a type, an optional module and a pin, so a growing collection stays findable.
ALTER TABLE knowledge_items ADD COLUMN kind TEXT NOT NULL DEFAULT 'other'
    CHECK (kind IN ('business_rule', 'environment', 'test_data', 'known_issue', 'release_notes',
                    'how_to', 'checklist', 'meeting', 'other'));
ALTER TABLE knowledge_items ADD COLUMN module TEXT NOT NULL DEFAULT '';
ALTER TABLE knowledge_items ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1));
CREATE INDEX knowledge_kind ON knowledge_items (kind);
