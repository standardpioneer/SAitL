-- Each use of the process. What the person typed is saved before any model is asked.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  data TEXT NOT NULL
);
