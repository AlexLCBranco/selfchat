// End-to-end test of the SC-22a prototype in the local Cloudflare runtime (workerd via
// `wrangler dev`, D1/R2/Durable Objects simulated locally). Throwaway data in a temp
// folder, deleted afterwards. Nothing leaves this PC.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { sha256Hex, verifyLines, projectMessages, searchMessages, GENESIS_HASH, CHUNK_BYTES } from "../src/core.js";
import { buildChain, messageOp, importOps, rngFrom } from "./data.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(import.meta.url);
const pcStore = require("../../../store.js"); // the PC's own hash function, to prove the format matches
const PORT = 8790 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
let dir;
let server;
let seeded;
let bigRefusal = null;
let importRecords = 0;
const rng = rngFrom(11);

const sqlString = value => `'${value.replace(/'/g, "''")}'`;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc22a-"));
  // Seed a log ten times the owner's size: 12,000 one-message records here, then the
  // 1.7 MB import-style record through the API once the server runs (a SQL statement
  // is capped at 100 KB, so a big line can only go in as a bound parameter).
  seeded = await buildChain({ small: 12000, importCount: 0, seed: 21 });
  const sql = [...seeded.lines.map((line, i) => `INSERT INTO log (seq, line, hash) VALUES (${i + 1}, ${sqlString(line)}, '${JSON.parse(line).hash}');`)].join("\n");
  fs.writeFileSync(path.join(dir, "seed.sql"), sql);
  const d1 = args => execFileSync(process.execPath, [wrangler, "d1", "execute", "selfchat-sc22a", "--local", "--persist-to", path.join(dir, "state"), "--yes", ...args], { cwd: root, stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  d1(["--file", path.join(root, "schema.sql")]);
  d1(["--file", path.join(dir, "seed.sql")]);
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"), "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  let log = "";
  server.stdout.on("data", d => { log += d; });
  server.stderr.on("data", d => { log += d; });
  const deadline = Date.now() + 120000;
  for (;;) {
    try {
      const response = await fetch(`${BASE}/api/head`);
      if (response.ok) break;
    } catch (_) {}
    if (Date.now() > deadline) throw new Error(`wrangler dev did not start:\n${log}`);
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  // The owner's import is one 1.7 MB record: too big for 10 ms CPU, so it is refused whole
  // and nothing is stored...
  const ops = importOps(rngFrom(5));
  const whole = await post("/api/append", { ops, label: "import" });
  bigRefusal = { status: whole.status, body: await whole.json(), headAfter: await (await fetch(`${BASE}/api/head`)).json() };
  // ...and goes in as several records of at most ~200 KB each (how migration would copy it).
  let batch = [];
  const flush = async () => {
    const r = await post("/api/append", { ops: batch, label: "import" });
    const result = await r.json();
    assert.equal(r.status, 200, JSON.stringify(result).slice(0, 300));
    importRecords += 1;
    seeded.head = { seq: result.seq, hash: result.hash };
    batch = [];
  };
  let size = 0;
  for (const op of ops) {
    const opSize = JSON.stringify(op).length;
    if (size + opSize > 200 * 1024) { await flush(); size = 0; }
    batch.push(op);
    size += opSize;
  }
  if (batch.length) await flush();
});

after(async () => {
  if (server) {
    // wrangler starts workerd as a child; on Windows kill the whole tree so the temp folder can be deleted.
    const exited = new Promise(resolve => server.once("exit", resolve).once("error", resolve));
    if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch (_) {} } else server.kill();
    await exited;
  }
  if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

const post = (url, body) => fetch(`${BASE}${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function loadAll(pageSize = 1000) {
  let text = "";
  let after = 0;
  for (;;) {
    const page = await (await fetch(`${BASE}/api/log?after=${after}&limit=${pageSize}`)).text();
    if (!page) return text;
    text += page;
    after = JSON.parse(page.slice(page.lastIndexOf("\n", page.length - 2) + 1)).seq;
  }
}

test("the seeded 10x log loads in pages, verifies end to end, and searches on the device", async () => {
  const head = await (await fetch(`${BASE}/api/head`)).json();
  assert.equal(head.seq, seeded.head.seq);
  assert.equal(head.hash, seeded.head.hash);
  const text = await loadAll();
  const { records } = await verifyLines(text);
  assert.equal(records.length, 12000 + importRecords);
  console.log(`1.7 MB import stored as ${importRecords} records`);
  const messages = projectMessages(records);
  assert.equal(messages.size, 13200);
  const some = [...messages.values()][9000];
  const hits = searchMessages(messages, some.text.slice(5, 40));
  assert.ok(hits.includes(some.id));
});

test("a record too big for the CPU limit is refused with a clear error and nothing is stored", () => {
  assert.equal(bigRefusal.status, 413);
  assert.match(bigRefusal.body.error, /too large.*split/);
  assert.equal(bigRefusal.headAfter.seq, 12000);
});

test("appends continue the chain in the PC's exact format (store.js hash)", async () => {
  const response = await post("/api/append", { ops: [messageOp(rng, 1)], origin: "phone" });
  assert.equal(response.status, 200);
  const result = await response.json();
  const record = JSON.parse(result.line);
  assert.equal(record.prev, seeded.head.hash);
  assert.equal(record.hash, pcStore.recordHash(record.prev, record));
  assert.equal(result.line, JSON.stringify(record));
});

test("a retried send with the same device ID is stored once", async () => {
  const body = { clientId: `phone-1:${Date.now()}`, ops: [messageOp(rng, 2)] };
  const first = await (await post("/api/append", body)).json();
  const second = await (await post("/api/append", body)).json();
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.seq, first.seq);
  const page = await (await fetch(`${BASE}/api/log?after=${first.seq - 1}&limit=10`)).text();
  assert.equal(page.trim().split("\n").filter(line => line.includes(body.clientId) || JSON.parse(line).ops[0].value.id === body.ops[0].value.id).length, 1);
});

test("parallel sends (two devices at once) never fork or break the chain", async () => {
  const start = (await (await fetch(`${BASE}/api/head`)).json());
  const replies = await Promise.all(Array.from({ length: 25 }, (_, i) => post("/api/append", { clientId: `race:${Date.now()}:${i}`, ops: [messageOp(rng, 100 + i)] })));
  const bodies = await Promise.all(replies.map(r => r.json()));
  const failed = bodies.filter(b => b.error);
  // A 503 "busy, retry" is allowed (the device retries); a lost or forked record is not.
  const stored = bodies.filter(b => !b.error).map(b => b.seq).sort((a, b) => a - b);
  assert.equal(new Set(stored).size, stored.length);
  const page = await (await fetch(`${BASE}/api/log?after=${start.seq}&limit=100`)).text();
  const { records } = await verifyLines(page, start);
  assert.equal(records.length, stored.length);
  assert.ok(failed.every(b => /busy/.test(b.error)), JSON.stringify(failed));
});

async function uploadD1(bytes) {
  const hash = await sha256Hex(bytes);
  const chunks = [];
  for (let i = 0, idx = 0; i < bytes.length; i += CHUNK_BYTES, idx += 1) {
    const part = bytes.subarray(i, i + CHUNK_BYTES);
    const sha = await sha256Hex(part);
    const r = await fetch(`${BASE}/api/att/${hash}/${idx}`, { method: "PUT", headers: { "x-chunk-sha256": sha }, body: part });
    assert.equal(r.status, 200, await r.text());
    chunks.push(sha);
  }
  return { hash, chunks, commit: () => post(`/api/att/${hash}/commit`, { size: bytes.length, chunks }) };
}

test("attachments in D1: upload, verify, download byte for byte (owner's largest size and a 2.5 MB file)", async () => {
  for (const size of [366 * 1024, 2.5 * 1024 * 1024]) {
    const bytes = crypto.getRandomValues(new Uint8Array(65536));
    const file = new Uint8Array(size);
    for (let i = 0; i < size; i += bytes.length) file.set(bytes.subarray(0, Math.min(bytes.length, size - i)), i);
    file[0] = size & 255; file[size - 1] = 7;
    const upload = await uploadD1(file);
    const commit = await upload.commit();
    assert.equal(commit.status, 200, await commit.clone().text());
    const back = new Uint8Array(await (await fetch(`${BASE}/api/att/${upload.hash}`)).arrayBuffer());
    assert.equal(back.length, size);
    assert.equal(await sha256Hex(back), upload.hash);
  }
});

test("attachments in D1: a corrupted chunk and a missing chunk are refused", async () => {
  const file = crypto.getRandomValues(new Uint8Array(1000));
  const hash = await sha256Hex(file);
  const bad = await fetch(`${BASE}/api/att/${hash}/0`, { method: "PUT", headers: { "x-chunk-sha256": "0".repeat(64) }, body: file });
  assert.equal(bad.status, 422);
  const missing = await post(`/api/att/${hash}/commit`, { size: 1000, chunks: [hash] });
  assert.equal(missing.status, 422);
  assert.equal((await fetch(`${BASE}/api/att/${hash}`)).status, 404);
});

test("attachments in R2: R2 refuses bytes that do not match their SHA-256, and round-trips good ones", async () => {
  const file = new Uint8Array(200000);
  for (let i = 0; i < file.length; i += 65536) crypto.getRandomValues(file.subarray(i, i + 65536));
  const hash = await sha256Hex(file);
  const wrong = await fetch(`${BASE}/api/r2/${"a".repeat(64)}`, { method: "PUT", body: file });
  assert.equal(wrong.status, 422);
  const good = await fetch(`${BASE}/api/r2/${hash}`, { method: "PUT", body: file });
  assert.equal(good.status, 200, await good.clone().text());
  const back = new Uint8Array(await (await fetch(`${BASE}/api/r2/${hash}`)).arrayBuffer());
  assert.equal(await sha256Hex(back), hash);
});

test("live updates: an open device hears about a new message instantly over a WebSocket", async () => {
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/api/live`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const heard = new Promise(resolve => { socket.onmessage = event => resolve(JSON.parse(event.data)); });
  const sentAt = Date.now();
  const result = await (await post("/api/append", { ops: [messageOp(rng, 999)] })).json();
  const message = await Promise.race([heard, new Promise((_, reject) => setTimeout(() => reject(new Error("no live update within 5 s")), 5000))]);
  assert.equal(message.seq, result.seq);
  console.log(`live update arrived ${Date.now() - sentAt} ms after the send started`);
  socket.close();
});

test("the store refuses nothing silently: the chain on the server always verifies from genesis", async () => {
  const text = await loadAll(2000);
  const { seq } = await verifyLines(text, { seq: 0, hash: GENESIS_HASH });
  const head = await (await fetch(`${BASE}/api/head`)).json();
  assert.equal(seq, head.seq);
});
