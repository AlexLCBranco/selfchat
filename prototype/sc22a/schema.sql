-- SC-22a prototype schema (test data only).
CREATE TABLE IF NOT EXISTS log (
  seq INTEGER PRIMARY KEY,          -- position in the chain; unique, so no two writers can take the same place
  line TEXT NOT NULL,               -- the exact JSON line, as in the PC's log.jsonl
  hash TEXT NOT NULL,
  client_id TEXT UNIQUE             -- ID made on the device; a retried send returns the stored record
);
CREATE TABLE IF NOT EXISTS att_chunk (
  hash TEXT NOT NULL,               -- SHA-256 of the whole file
  idx INTEGER NOT NULL,
  sha256 TEXT NOT NULL,             -- SHA-256 of this chunk, checked on upload
  size INTEGER NOT NULL,
  data TEXT NOT NULL,               -- base64: D1 sends BLOBs as JSON number arrays, which costs ~30x more CPU
  PRIMARY KEY (hash, idx)
);
CREATE TABLE IF NOT EXISTS att (
  hash TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  chunks INTEGER NOT NULL
);
