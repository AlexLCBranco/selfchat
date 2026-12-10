// The checksum chain, in the PC's exact format (store.js): a record is
// { seq, at, ops, origin?, label?, prev, hash } and
// hash = sha256(`${prev}|${JSON.stringify({ seq, at, ops, origin?, label? })}`).
// Web APIs only, so the same code runs in the Worker, in Node tests and in the browser.

export const GENESIS_HASH = "0".repeat(64);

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

export async function buildRecord({ prevSeq, prevHash, ops, origin = null, label = null, at }) {
  const record = { seq: prevSeq + 1, at, ops };
  if (origin) record.origin = String(origin).slice(0, 100);
  if (label) record.label = String(label).slice(0, 100);
  record.prev = prevHash;
  record.hash = await sha256Hex(`${prevHash}|${JSON.stringify(recordBody(record))}`);
  return { record, line: JSON.stringify(record) };
}

// Verifies that a run of log lines (NDJSON) continues the chain from (seq, hash).
export async function verifyLines(text, { seq = 0, hash = GENESIS_HASH } = {}) {
  const lines = text ? text.replace(/\n$/, "").split("\n") : [];
  const records = [];
  for (const line of lines) {
    const record = JSON.parse(line);
    if (record.seq !== seq + 1) throw new Error(`expected record ${seq + 1}, got ${record.seq}`);
    if (record.prev !== hash) throw new Error(`checksum chain broken at record ${record.seq}`);
    const expected = await sha256Hex(`${hash}|${JSON.stringify(recordBody(record))}`);
    if (record.hash !== expected) throw new Error(`record ${record.seq} fails its checksum`);
    records.push(record);
    seq = record.seq;
    hash = record.hash;
  }
  return { records, seq, hash };
}
