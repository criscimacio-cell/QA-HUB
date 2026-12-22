-- Accent colour for links, focus and the selected menu item. Plum by default: no status uses purple,
-- so a link never looks like a pass (green), fail (red), warning (amber) or info (blue) result.
ALTER TABLE settings ADD COLUMN accent TEXT NOT NULL DEFAULT 'plum'
    CHECK (accent IN ('plum', 'indigo', 'petrol', 'graphite', 'green'));
