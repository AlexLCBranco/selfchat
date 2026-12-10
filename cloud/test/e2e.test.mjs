// End to end in the local Cloudflare runtime (workerd via `wrangler dev`, with local D1 and the
// Durable Object). Throwaway data in a temp folder, deleted afterwards. Nothing leaves this PC.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/auth.js";
import { projectRecords } from "../src/ops.js";
import { LOG_PAGE_BYTES, MAX_RECORD_BYTES } from "../src/limits.js";
import { makeClient, PASSWORD, messageOp, importOps, randomBytes, rngFrom } from "./client.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(import.meta.url);
const pcStore = require("../../store.js");
const PORT = 8890 + Math.floor(Math.random() * 100);
const BASE = `http://127.0.0.1:${PORT}`;
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const rng = rngFrom(17);
let dir;
let server = null;
let passwordHash;
let client;

async function startServer() {
  server = spawn(process.execPath, [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(PORT), "--persist-to", path.join(dir, "state"), "--var", `OWNER_PASSWORD_HASH:${passwordHash}`, "--show-interactive-dev-session=false"], { cwd: root, stdio: "pipe" });
  let log = "";
  server.stdout.on("data", d => { log += d; });
  server.stderr.on("data", d => { log += d; });
  const deadline = Date.now() + 120000;
  for (;;) {
    try {
      const response = await fetch(`${BASE}/api/head`);
      if (response.status === 401) return;
    } catch (_) {}
    if (Date.now() > deadline) throw new Error(`wrangler dev did not start:\n${log}`);
    await new Promise(resolve => setTimeout(resolve, 300));
  }
}

// Kills wrangler and workerd at once (on Windows the whole process tree), like a crash.
async function killServer() {
  if (!server) return;
  const exited = new Promise(resolve => server.once("exit", resolve).once("error", resolve));
  if (process.platform === "win32") { try { execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" }); } catch (_) {} } else server.kill("SIGKILL");
  await exited;
  server = null;
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-sc22b-"));
  passwordHash = await hashPassword(PASSWORD);
  execFileSync(process.execPath, [wrangler, "d1", "migrations", "apply", "selfchat", "--local", "--persist-to", path.join(dir, "state")], { cwd: root, stdio: "pipe", env: { ...process.env, CI: "1" } });
  await startServer();
  client = makeClient(fetch, BASE);
  assert.equal((await client.login()).status, 200);
});

after(async () => {
  await killServer();
  if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

test("login in the real runtime: sign-in page without a session, API refused, then allowed", async () => {
  const anonymous = makeClient(fetch, BASE);
  const page = await anonymous.request("/");
  assert.equal(page.status, 401);
  assert.match(await page.text(), /type="password"/);
  assert.equal((await anonymous.request("/api/log")).status, 401);
  assert.equal((await anonymous.login("wrong")).status, 401);
  assert.equal((await anonymous.login()).status, 200);
  assert.equal((await anonymous.request("/api/log")).status, 200);
  assert.equal((await anonymous.request("/")).status, 200);
});

test("the owner's import size (1.7 MB) goes up in staged parts of at most 100 KB, cut off and resumed, then loads in pages of at most 256 KB", async () => {
  const ops = importOps(rngFrom(5), 1200);
  const total = Buffer.byteLength(JSON.stringify(ops));
  assert.ok(total > 1.5 * 1024 * 1024, `import is ${total} bytes`);
  const cut = await client.stage("migration-test", ops, { stopAfter: 5 });
  assert.equal(cut.complete, false);
  let { records } = await client.loadAll();
  assert.equal(projectRecords(records).index.messages.size, 0, "nothing shows before the commit");
  const done = await client.stage("migration-test", ops);
  assert.equal(done.complete, true);
  const all = await client.loadAll();
  records = all.records;
  const parts = records.filter(r => r.ops[0].op === "staged");
  assert.equal(parts.length, done.parts);
  assert.ok(parts.every(r => Buffer.byteLength(JSON.stringify(r)) <= MAX_RECORD_BYTES + 1024));
  assert.ok(all.biggestPage <= LOG_PAGE_BYTES, `biggest page ${all.biggestPage}`);
  assert.equal(projectRecords(records).index.messages.size, 1200);
  records.forEach(record => assert.equal(record.hash, pcStore.recordHash(record.prev, record)));
  console.log(`1.7 MB import: ${done.parts} parts, log loaded in ${all.pages} pages, biggest ${all.biggestPage} bytes`);
});

test("parallel sends (two devices at once) never fork the chain, and every send is stored exactly once", async () => {
  const start = await client.head();
  const sends = Array.from({ length: 25 }, (_, i) => ({ clientId: `race:${i}`, ops: [messageOp(rng)] }));
  let pending = sends;
  for (let round = 0; pending.length && round < 10; round += 1) {
    const replies = await Promise.all(pending.map(body => client.commit(body.ops, { clientId: body.clientId })));
    const statuses = replies.map(r => r.status);
    assert.ok(statuses.every(s => s === 200 || s === 503), JSON.stringify(statuses));
    pending = pending.filter((_, i) => statuses[i] !== 200); // "busy": the device sends it again
  }
  assert.equal(pending.length, 0);
  const { records } = await client.loadAll();
  const ids = records.slice(start.seq).flatMap(r => r.ops.map(op => op.value.id));
  assert.equal(ids.length, 25);
  assert.equal(new Set(ids).size, 25);
});

test("connection lost in the middle of a send: the device sends it again and it is stored exactly once", async () => {
  const start = await client.head();
  const sends = Array.from({ length: 20 }, (_, i) => ({ clientId: `flaky:${i}`, ops: [messageOp(rng)] }));
  await Promise.all(sends.map(async (body, i) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), i % 5 * 3); // cut at different moments, some before the server finishes
    try { await client.request("/api/commit", { method: "POST", json: body, signal: controller.signal }); } catch (_) {}
  }));
  for (const body of sends) {
    let response;
    do { response = await client.commit(body.ops, { clientId: body.clientId }); } while (response.status === 503);
    assert.equal(response.status, 200);
  }
  const { records } = await client.loadAll();
  const ids = records.slice(start.seq).flatMap(r => r.ops.map(op => op.value.id));
  assert.equal(ids.length, 20, "no send lost, none stored twice");
  assert.equal(new Set(ids).size, 20);
});

test("server killed in the middle of saves: every confirmed send survives, the chain verifies, and retries store the rest once", async () => {
  const start = await client.head();
  const sends = Array.from({ length: 60 }, (_, i) => ({ clientId: `crash:${i}`, ops: [messageOp(rng)] }));
  const confirmed = new Set();
  let killed;
  const inFlight = sends.map(async body => {
    try {
      for (;;) { // a "busy" answer is sent again, as a device does, until the server dies
        const response = await client.commit(body.ops, { clientId: body.clientId });
        if (response.status === 200) { confirmed.add(body.clientId); break; }
        if (response.status !== 503) throw new Error(`unexpected ${response.status}`);
      }
      if (confirmed.size >= 15 && !killed) killed = killServer();
    } catch (error) {
      if (/unexpected/.test(error.message)) throw error;
    }
  });
  await Promise.all(inFlight);
  await killed;
  assert.ok(confirmed.size >= 15 && confirmed.size < 60, `${confirmed.size} confirmed before the kill`);
  await startServer();
  const loaded = await client.loadAll(); // verifies the whole chain from the first record
  const stored = loaded.records.slice(start.seq).flatMap(r => r.ops.map(op => op.value.id));
  const idOf = new Map(sends.map(body => [body.clientId, body.ops[0].value.id]));
  for (const clientId of confirmed) assert.ok(stored.includes(idOf.get(clientId)), `confirmed ${clientId} survived`);
  for (const body of sends) {
    let response;
    do { response = await client.commit(body.ops, { clientId: body.clientId }); } while (response.status === 503);
    assert.equal(response.status, 200);
  }
  const final = await client.loadAll();
  const ids = final.records.slice(start.seq).flatMap(r => r.ops.map(op => op.value.id));
  assert.equal(ids.length, 60);
  assert.equal(new Set(ids).size, 60);
  console.log(`crash test: ${confirmed.size} confirmed before the kill, all 60 stored once after retries`);
});

test("attachments in D1: the owner's largest size and a 2.5 MB file round-trip byte for byte, one 256 KB chunk per request", async () => {
  for (const [size, seed] of [[366 * 1024, 1], [2.5 * 1024 * 1024, 2]]) {
    const file = randomBytes(size, seed);
    const stored = await client.upload(file);
    const back = await client.download(stored.hash);
    assert.equal(back.length, size);
    assert.ok(Buffer.from(back).equals(Buffer.from(file)));
  }
  const usage = await (await client.request("/api/usage")).json();
  assert.equal(usage.attachmentFiles, 2);
  assert.equal(usage.halfFull, false);
  assert.ok(usage.databaseBytes === null || usage.databaseBytes > 0);
});

test("live updates reach a signed-in device over a WebSocket; a device without a session is refused", async () => {
  const anonymous = new WebSocket(`ws://127.0.0.1:${PORT}/api/live`);
  const outcome = await new Promise(resolve => { anonymous.onopen = () => resolve("open"); anonymous.onerror = () => resolve("refused"); });
  assert.equal(outcome, "refused");
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/api/live`, { headers: { cookie: client.cookie } });
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const heard = new Promise(resolve => { socket.onmessage = event => resolve(JSON.parse(event.data)); });
  const result = await (await client.commit([messageOp(rng)])).json();
  const message = await Promise.race([heard, new Promise((_, reject) => setTimeout(() => reject(new Error("no live update within 5 s")), 5000))]);
  assert.equal(message.seq, result.seq);
  socket.close();
});

test("the whole log still verifies from the first record", async () => {
  const { seq } = await client.loadAll();
  assert.equal(seq, (await client.head()).seq);
});
