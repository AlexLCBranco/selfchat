// SC-22a feasibility prototype: the pure parts of the cloud server.
// Web APIs only (crypto.subtle, TextEncoder), so the same code runs in a
// Cloudflare Worker and in Node for CPU measurement.
// The record format and hash are the PC's (store.js): a record is
// { seq, at, ops, origin?, label?, prev, hash } and
// hash = sha256(`${prev}|${JSON.stringify({ seq, at, ops, origin?, label? })}`).

export const GENESIS_HASH = "0".repeat(64);
export const CHUNK_BYTES = 1024 * 1024; // attachment chunk per D1 row, stored as base64 (1.37 MB, row limit 2 MB)
export const MAX_RECORD_BYTES = 256 * 1024; // largest append request; ~300 KB is where 10 ms CPU runs out

const encoder = new TextEncoder();

export function hex(buffer) {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

export async function sha256Hex(data) {
  const bytes = typeof data === "string" ? encoder.encode(data) : data;
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

export function recordBody(record) {
  return {
    seq: record.seq,
    at: record.at,
    ops: record.ops,
    ...(record.origin ? { origin: record.origin } : {}),
    ...(record.label ? { label: record.label } : {})
  };
}

// Builds the next record and its log line. `opsJson` is the ops exactly as the
// client sent them (already-parsed value), so the line matches store.js byte for byte.
export async function buildRecord({ prevSeq, prevHash, ops, origin = null, label = null, at }) {
  const record = { seq: prevSeq + 1, at, ops };
  if (origin) record.origin = String(origin).slice(0, 100);
  if (label) record.label = String(label).slice(0, 100);
  record.prev = prevHash;
  record.hash = await sha256Hex(`${prevHash}|${JSON.stringify(recordBody(record))}`);
  return { record, line: JSON.stringify(record) };
}

// Minimal shape check for the prototype (the full validateOps from store-core.js
// moves to the server in SC-22b).
export function checkOps(ops) {
  if (!Array.isArray(ops) || !ops.length) throw new Error("ops must be a non-empty array");
  for (const op of ops) if (!op || typeof op !== "object" || typeof op.op !== "string") throw new Error("invalid op");
}

// The log page the server returns: stored lines joined, no parsing on the server.
export function logPage(lines) {
  return lines.length ? `${lines.join("\n")}\n` : "";
}

// Client side: verify a run of lines continues the chain from (seq, hash).
export async function verifyLines(text, { seq = 0, hash = GENESIS_HASH } = {}) {
  const lines = text ? text.replace(/\n$/, "").split("\n") : [];
  const records = [];
  for (const line of lines) {
    const record = JSON.parse(line);
    if (record.seq !== seq + 1) throw new Error(`expected seq ${seq + 1}, got ${record.seq}`);
    if (record.prev !== hash) throw new Error(`chain broken at ${record.seq}`);
    const expected = await sha256Hex(`${hash}|${JSON.stringify(recordBody(record))}`);
    if (record.hash !== expected) throw new Error(`checksum fails at ${record.seq}`);
    records.push(record);
    seq = record.seq;
    hash = record.hash;
  }
  return { records, seq, hash };
}

// Client side: the current messages, the way the app's search sees them.
export function projectMessages(records) {
  const messages = new Map();
  for (const record of records) for (const op of record.ops) {
    if (op.store !== "messages") continue;
    if (op.op === "put") messages.set(op.value.id, op.value);
    else if (op.op === "delete") messages.delete(op.id);
  }
  return messages;
}

export function searchMessages(messages, query) {
  const q = query.toLowerCase();
  const hits = [];
  for (const message of messages.values()) if ((message.text || message.caption || "").toLowerCase().includes(q)) hits.push(message.id);
  return hits;
}
