-- SelfChat cloud schema (SC-22b). Records are only ever inserted: no route updates or deletes a log row.
CREATE TABLE log (
  seq INTEGER PRIMARY KEY,          -- position in the chain; unique, so two writers can never take the same place
  line TEXT NOT NULL,               -- the exact JSON line, in the PC's log.jsonl format
  hash TEXT NOT NULL,
  client_id TEXT UNIQUE,            -- change ID made on the device: a retry returns the stored record
  body_hash TEXT,                   -- SHA-256 of what the device sent, so a reused ID with other content is refused
  stage_id TEXT,                    -- staged changes (imports, restores over 100 KB)
  stage_part INTEGER
);
CREATE INDEX log_stage ON log (stage_id, stage_part) WHERE stage_id IS NOT NULL;

CREATE TABLE stage (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  committed_seq INTEGER             -- the commit record; NULL while the change is invisible
);

-- Attachments in D1 (owner, 2026-12-10), base64 text in 256 KB chunks.
CREATE TABLE att_chunk (
  hash TEXT NOT NULL,               -- SHA-256 of the whole file
  idx INTEGER NOT NULL,
  sha256 TEXT NOT NULL,             -- SHA-256 of this chunk, checked on upload
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (hash, idx)
);
CREATE TABLE att (                  -- a file exists only once all its chunks are stored and verified
  hash TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  chunks INTEGER NOT NULL,
  chunk_shas TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE att_ref (              -- attachment IDs in effect (from "attachment" operations)
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL
);
CREATE TABLE stage_att (            -- attachment IDs in a staged change that has not taken effect yet
  stage_id TEXT NOT NULL,
  id TEXT NOT NULL,
  hash TEXT NOT NULL,
  PRIMARY KEY (stage_id, id)
);

-- Login: one owner. Only token hashes are stored.
CREATE TABLE session (
  token_hash TEXT PRIMARY KEY,
  pw_tag TEXT NOT NULL,             -- ties the session to the current password; a new password signs every device out
  label TEXT,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE login_attempt (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  ok INTEGER NOT NULL
);
CREATE INDEX login_attempt_at ON login_attempt (at);
