// Synthetic SelfChat data shaped like the owner's (no real data is read).
// Owner's folder, measured by file size only on 2026-12-09: log.jsonl 1.67 MB,
// 270 attachment files, 10.4 MB in total, largest 366 KB. ~1,200 messages,
// most of them inside one import record.
import { buildRecord, GENESIS_HASH } from "../src/core.js";

const WORDS = "the a lebron curry goal match model prompt claude codex tactics transfer rumor season draft note idea fix build deploy test chart pass shot defense coach".split(" ");

export function randomText(rng, min = 40, max = 400) {
  const length = min + Math.floor(rng() * (max - min));
  let out = "";
  while (out.length < length) out += `${WORDS[Math.floor(rng() * WORDS.length)]} `;
  return out.trim();
}

export function rngFrom(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function messageOp(rng, i, chats = 13) {
  return {
    op: "put",
    store: "messages",
    value: { id: `msg-${i}-${Math.floor(rng() * 1e9).toString(36)}`, chatId: `chat-${i % chats}`, text: randomText(rng), createdAt: new Date(Date.UTC(2026, 10, 1) + i * 60000).toISOString(), editedAt: null }
  };
}

// One import-style record carrying `count` messages, sized like the owner's import line.
export function importOps(rng, count = 1200) {
  const ops = [];
  for (let i = 0; i < 13; i += 1) ops.push({ op: "put", store: "chats", value: { id: `chat-${i}`, name: `Chat ${i}`, emoji: "💬", createdAt: "2026-11-01T00:00:00.000Z" } });
  for (let i = 0; i < count; i += 1) {
    const op = messageOp(rng, i);
    op.value.text = randomText(rng, 600, 2000);
    ops.push(op);
  }
  return ops;
}

// Builds a chain of records: one import record then `small` one-message records.
export async function buildChain({ small, importCount = 1200, seed = 7 }) {
  const rng = rngFrom(seed);
  const lines = [];
  let prev = { seq: 0, hash: GENESIS_HASH };
  const push = async (ops, label = null) => {
    const { record, line } = await buildRecord({ prevSeq: prev.seq, prevHash: prev.hash, ops, label, at: new Date(Date.UTC(2026, 10, 30) + prev.seq * 1000).toISOString() });
    lines.push(line);
    prev = { seq: record.seq, hash: record.hash };
  };
  if (importCount) await push(importOps(rng, importCount), "import");
  for (let i = 0; i < small; i += 1) await push([messageOp(rng, importCount + i)]);
  return { lines, head: prev };
}
