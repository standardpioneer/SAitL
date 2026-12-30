-- A request to edit one video. The row is made before any file is sent, so that what was
-- typed is kept when an upload fails.
CREATE TABLE edit_requests (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  must_include TEXT,
  video_name TEXT NOT NULL,
  video_size INTEGER NOT NULL,
  upload_id TEXT NOT NULL,
  transcript_name TEXT,
  transcript_saved INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('uploading', 'ready')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE edit_request_parts (
  request_id TEXT NOT NULL,
  part_number INTEGER NOT NULL,
  etag TEXT NOT NULL,
  PRIMARY KEY (request_id, part_number)
);
