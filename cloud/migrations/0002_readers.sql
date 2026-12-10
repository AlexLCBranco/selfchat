-- SC-22c: how far each copy outside the cloud (PC copy, second backup) has stored the log.
CREATE TABLE reader_status (
  name TEXT PRIMARY KEY,            -- the reader token's name in the READER_TOKENS secret
  seq INTEGER NOT NULL,             -- last record it has stored, checked against the chain
  hash TEXT NOT NULL,
  at TEXT NOT NULL
);

-- Pictures already missing from a backup when it was imported (the owner's Nov 30 import has 19).
-- A staged import may keep such references; once it takes effect their IDs are listed here so
-- those messages can still be edited and moved. New references still need their file first.
CREATE TABLE stage_missing (
  stage_id TEXT NOT NULL,
  id TEXT NOT NULL,
  PRIMARY KEY (stage_id, id)
);
CREATE TABLE att_missing (
  id TEXT PRIMARY KEY
);
