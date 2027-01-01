-- Every Zoom file the app has stored. Kept when the video is deleted from the app, so that it is
-- never brought in twice and the meeting can still be cleared from Zoom.
CREATE TABLE zoom_files (
  file_id TEXT PRIMARY KEY,
  meeting_uuid TEXT NOT NULL,
  meeting_start TEXT NOT NULL,
  request_id TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  imported_at TEXT NOT NULL,
  cleared_at TEXT
);

CREATE INDEX zoom_files_request ON zoom_files (request_id);
