-- One row per run of the practice process. Every draft and check is kept in drafts.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  workflow_version INTEGER NOT NULL,
  intent_version INTEGER NOT NULL,
  note TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('working', 'review', 'stuck', 'failed', 'done', 'dropped')),
  drafts TEXT NOT NULL DEFAULT '[]'
);
