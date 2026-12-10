#!/usr/bin/env node
// SelfChat second backup: copies the cloud's checksum-chained log and attachment files into this
// folder (the root of a private GitHub repository), in the PC data-folder format.
//
//   node backup.mjs            copy what is new (only ever grows; never deletes or rewrites)
//   node backup.mjs --confirm  tell SelfChat how far this copy has stored the log (after the push)
//
// Environment: SELFCHAT_URL (e.g. https://selfchat.example.workers.dev) and SELFCHAT_BACKUP_TOKEN
// (a read-only token, 64 hex characters). Node 22 or later; no dependencies.
//
// Exit codes: 0 done; 1 refused or failed (see the message); nothing already stored is changed.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const GENESIS_HASH = "0".repeat(64);
const LOG = "log.jsonl";
const ATTACHMENTS = "attachments";
const STATUS = "status.json";
const MANIFEST = "selfchat-data.json"; // what SelfChat's store.js needs to open this as a data folder
const MANIFEST_VALUE = { format: "selfchat-disk-log", version: 1 };
const HASH = /^[0-9a-f]{64}$/;
const REQUEST_TIMEOUT_MS = 60_000;

class Refusal extends Error {}

const root = process.cwd();
const file = name => path.join(root, name);
const sha256 = data => createHash("sha256").update(data).digest("hex");

// ---- The checksum chain (same rule as SelfChat's store.js and cloud/src/chain.js) ----

function recordBody(record) {
  return {
    seq: record.seq,
    at: record.at,
    ops: record.ops,
    ...(record.origin ? { origin: record.origin } : {}),
    ...(record.label ? { label: record.label } : {})
  };
}

// Checks that `lines` (one JSON record each) continue the chain from (seq, hash).
function verifyLines(lines, { seq, hash }, where) {
  const records = [];
  for (const line of lines) {
    let record;
    try {
      record = JSON.parse(line);
    } catch (_) {
      throw new Refusal(`${where}: record ${seq + 1} is not valid JSON`);
    }
    if (record?.seq !== seq + 1) throw new Refusal(`${where}: expected record ${seq + 1}, got ${record?.seq}`);
    if (record.prev !== hash) throw new Refusal(`${where}: the checksum chain is broken at record ${record.seq}`);
    if (!Array.isArray(record.ops)) throw new Refusal(`${where}: record ${record.seq} has no operations`);
    if (record.hash !== sha256(`${hash}|${JSON.stringify(recordBody(record))}`)) throw new Refusal(`${where}: record ${record.seq} fails its checksum`);
    records.push(record);
    seq = record.seq;
    hash = record.hash;
  }
  return { records, seq, hash };
}

function splitLines(text) {
  if (!text) return [];
  if (!text.endsWith("\n")) throw new Refusal("the last line is incomplete");
  return text.slice(0, -1).split("\n");
}

function readLocalLog() {
  let text = "";
  try {
    text = fs.readFileSync(file(LOG), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let lines;
  try {
    lines = splitLines(text);
  } catch (error) {
    throw new Refusal(`${LOG} in this backup: ${error.message}. Nothing was changed.`);
  }
  const verified = verifyLines(lines, { seq: 0, hash: GENESIS_HASH }, `${LOG} in this backup`);
  return { text, ...verified };
}

// Every attachment the log names, including inside staged parts of big changes.
function attachmentsIn(records) {
  const found = new Map();
  const visit = ops => {
    for (const op of ops || []) {
      if (op?.op === "attachment" && op.value && typeof op.value.hash === "string") found.set(op.value.id, { id: op.value.id, hash: op.value.hash, size: op.value.size });
      else if (op?.op === "staged" && Array.isArray(op.ops)) visit(op.ops);
    }
  };
  for (const record of records) visit(record.ops);
  return [...found.values()];
}

// ---- The cloud ----

function settings() {
  const base = (process.env.SELFCHAT_URL || "").trim().replace(/\/+$/, "");
  const token = (process.env.SELFCHAT_BACKUP_TOKEN || "").trim();
  if (!/^https?:\/\/\S+$/.test(base)) throw new Refusal("Set SELFCHAT_URL to the SelfChat cloud address (for example https://selfchat.example.workers.dev).");
  if (!HASH.test(token)) throw new Refusal("Set SELFCHAT_BACKUP_TOKEN to the read-only backup token (64 hex characters).");
  return { base, token };
}

async function call({ base, token }, url, init = {}) {
  let response;
  try {
    response = await fetch(`${base}${url}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "x-selfchat": "1", ...(init.headers || {}) },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    throw new Refusal(`SelfChat could not be reached (${url.split("?")[0]}): ${error.cause?.message || error.message}`);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Refusal(`SelfChat answered ${response.status} to ${init.method || "GET"} ${url.split("?")[0]}: ${detail}`);
  }
  return response;
}

const getJson = async (cloud, url) => (await call(cloud, url)).json();

// Every new log line after `after`, read in pages until an empty page.
async function fetchLogAfter(cloud, after) {
  const lines = [];
  for (;;) {
    const page = await (await call(cloud, `/api/log?after=${after}`)).text();
    if (!page) return lines;
    let pageLines;
    try {
      pageLines = splitLines(page);
    } catch (error) {
      throw new Refusal(`the cloud's log page after record ${after}: ${error.message}`);
    }
    let last;
    try {
      last = JSON.parse(pageLines[pageLines.length - 1]).seq;
    } catch (_) {
      throw new Refusal(`the cloud's log page after record ${after} is not valid JSON`);
    }
    if (!Number.isSafeInteger(last) || last <= after) throw new Refusal(`the cloud's log page after record ${after} does not move forward`);
    lines.push(...pageLines);
    after = last;
  }
}

async function listCloudFiles(cloud) {
  const files = [];
  let after = "";
  for (;;) {
    const page = await getJson(cloud, `/api/att?after=${after}&limit=500`);
    if (!Array.isArray(page?.files)) throw new Refusal("the cloud's file list is not readable");
    if (!page.files.length) return files;
    for (const item of page.files) {
      if (!HASH.test(item?.hash || "") || item.hash <= after) throw new Refusal("the cloud's file list is out of order or has a bad name");
      files.push(item);
      after = item.hash;
    }
  }
}

// Downloads one file chunk by chunk; writes it only if every chunk and the whole file match.
async function downloadFile(cloud, listed, dir) {
  const { hash } = listed;
  const info = await getJson(cloud, `/api/att/${hash}`);
  const { size, chunks, chunkSize, chunkShas } = info || {};
  if (info?.hash !== hash || size !== listed.size || chunks !== listed.chunks || !Number.isSafeInteger(chunkSize) || chunkSize < 1 ||
      !Array.isArray(chunkShas) || chunkShas.length !== chunks || chunks !== Math.ceil(size / chunkSize)) {
    throw new Refusal(`file ${hash}: the cloud's description of it does not add up`);
  }
  const parts = [];
  for (let idx = 0; idx < chunks; idx += 1) {
    const bytes = Buffer.from(await (await call(cloud, `/api/att/${hash}/${idx}`)).arrayBuffer());
    const expectedSize = idx < chunks - 1 ? chunkSize : size - chunkSize * (chunks - 1);
    if (bytes.length !== expectedSize) throw new Refusal(`file ${hash}: chunk ${idx} has ${bytes.length} bytes, expected ${expectedSize}; not written`);
    if (sha256(bytes) !== chunkShas[idx]) throw new Refusal(`file ${hash}: chunk ${idx} does not match its SHA-256; not written`);
    parts.push(bytes);
  }
  const whole = Buffer.concat(parts);
  if (sha256(whole) !== hash) throw new Refusal(`file ${hash}: the whole file does not match its SHA-256; not written`);
  const target = path.join(dir, hash);
  const temp = path.join(dir, `.${hash}.${process.pid}.partial`);
  try {
    fs.writeFileSync(temp, whole, { flag: "wx" });
    if (fs.existsSync(target)) return 0; // never replace a stored file
    fs.renameSync(temp, target);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return whole.length;
}

// Writes a whole file through a temp name, so a cut-off run never leaves half a file.
function writeWhole(name, text) {
  const temp = file(`.${name}.${process.pid}.partial`);
  try {
    fs.writeFileSync(temp, text, { flag: "wx" });
    fs.renameSync(temp, file(name));
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

// ---- Commands ----

async function backup() {
  const cloud = settings();
  const local = readLocalLog();

  // Only grows: the cloud must still hold this copy's newest record, unchanged.
  const cloudHead = await getJson(cloud, "/api/head");
  if (!Number.isSafeInteger(cloudHead?.seq) || typeof cloudHead.hash !== "string") throw new Refusal("the cloud's head is not readable");
  if (cloudHead.seq < local.seq) {
    throw new Refusal(`The cloud log ends at record ${cloudHead.seq}, but this backup already holds ${local.seq} records. A backup only grows, so nothing was changed. Check that SELFCHAT_URL points at the right SelfChat.`);
  }
  if (local.seq > 0) {
    const page = await (await call(cloud, `/api/log?after=${local.seq - 1}&limit=1`)).text();
    let theirs = null;
    try { theirs = JSON.parse(splitLines(page)[0]); } catch (_) {}
    if (theirs?.seq !== local.seq || theirs.hash !== local.hash) {
      throw new Refusal(`The cloud's record ${local.seq} is not the one this backup holds (the logs have split). A backup only grows, so nothing was changed.`);
    }
  }

  // New records, verified in full before anything is written.
  const newLines = await fetchLogAfter(cloud, local.seq);
  const fresh = verifyLines(newLines, { seq: local.seq, hash: local.hash }, "the cloud's log");
  const records = [...local.records, ...fresh.records];
  if (fresh.seq < cloudHead.seq) throw new Refusal(`the cloud's log stopped at record ${fresh.seq}, before its head ${cloudHead.seq}`);

  // Files: download every cloud file this copy does not have yet.
  const dir = file(ATTACHMENTS);
  fs.mkdirSync(dir, { recursive: true });
  const cloudFiles = await listCloudFiles(cloud);
  const failures = [];
  let added = 0;
  let addedBytes = 0;
  for (const listed of cloudFiles) {
    if (fs.existsSync(path.join(dir, listed.hash))) continue;
    try {
      addedBytes += await downloadFile(cloud, listed, dir);
      added += 1;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      failures.push(error.message);
    }
  }

  // The log grows only by verified lines; the old bytes are kept exactly.
  if (newLines.length) writeWhole(LOG, local.text + newLines.join("\n") + "\n");
  if (!fs.existsSync(file(MANIFEST))) writeWhole(MANIFEST, `${JSON.stringify({ ...MANIFEST_VALUE, createdAt: new Date().toISOString() }, null, 2)}`);

  const stored = new Set(fs.readdirSync(dir).filter(name => HASH.test(name)));
  const missing = attachmentsIn(records).filter(item => !stored.has(item.hash)).map(item => item.hash);
  const last = records[records.length - 1];
  const status = {
    seq: last ? last.seq : 0,
    hash: last ? last.hash : GENESIS_HASH,
    at: last ? last.at : null,
    files: stored.size,
    missingAttachments: [...new Set(missing)].sort()
  };
  const statusText = `${JSON.stringify(status, null, 2)}\n`;
  let oldStatus = null;
  try { oldStatus = fs.readFileSync(file(STATUS), "utf8"); } catch (_) {}
  if (oldStatus !== statusText) writeWhole(STATUS, statusText);

  const summary = `SelfChat backup: record ${status.seq} (+${fresh.records.length}), ${status.files} files (+${added}, ${addedBytes} bytes), ${status.missingAttachments.length} missing attachments`;
  if (failures.length || status.missingAttachments.length) {
    for (const message of failures) console.error(message);
    if (status.missingAttachments.length) console.error(`Attachments named in the log but not stored here: ${status.missingAttachments.slice(0, 10).join(", ")}${status.missingAttachments.length > 10 ? ", ..." : ""}`);
    throw new Refusal(`${summary}; ${failures.length} files failed. This run is not complete.`);
  }
  console.log(summary);
}

async function confirm() {
  const cloud = settings();
  const local = readLocalLog();
  await call(cloud, "/api/reader/synced", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ seq: local.seq, hash: local.hash })
  });
  console.log(`SelfChat backup: told SelfChat this copy holds record ${local.seq}`);
}

try {
  if (process.argv.includes("--confirm")) await confirm();
  else await backup();
} catch (error) {
  console.error(error instanceof Refusal ? error.message : `SelfChat backup failed: ${error.stack || error}`);
  process.exitCode = 1;
}
