"use strict";
// The PC copy of the cloud log (SC-22c): pulls from the real cloud request handler (in-process,
// over Node's SQLite stand-in for D1) behind a local HTTP server. Throwaway temp folders only.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { pathToFileURL } = require("url");
const { DataStore } = require("../store");
const { pullOnce } = require("../pc-copy");
const { createSelfChatServer } = require("../server");
const { tempDir, removeDir, request } = require("./helpers");

const CLOUD = path.join(__dirname, "..", "cloud");
const load = file => import(pathToFileURL(path.join(CLOUD, file)).href);
const modules = Promise.all([load("src/app.js"), load("src/auth.js"), load("src/ops.js"), load("test/d1-node.mjs"), load("test/client.mjs")]);

const TOKEN = crypto.randomBytes(32).toString("hex");
const sha = value => crypto.createHash("sha256").update(value).digest("hex");

async function newEnv() {
  const [, auth, , d1, client] = await modules;
  return { DB: d1.createD1(), OWNER_PASSWORD_HASH: await auth.hashPassword(client.PASSWORD), READER_TOKENS: JSON.stringify({ "pc-copy": sha(TOKEN) }) };
}

// The cloud handler behind node:http. killAt: the request number at which the server dies.
async function startCloud(env, { killAt = 0 } = {}) {
  const [app] = await modules;
  let count = 0;
  const server = http.createServer(async (req, res) => {
    count += 1;
    if (killAt && count >= killAt) {
      req.socket.destroy();
      server.close();
      server.closeAllConnections();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const headers = new Headers();
    Object.entries(req.headers).forEach(([key, value]) => { if (typeof value === "string") headers.set(key, value); });
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
    const response = await app.handle(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers, body }), env, { waitUntil() {} });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, server, stop: () => new Promise(resolve => { server.close(() => resolve()); server.closeAllConnections(); }) };
}

async function ownerClient(cloud) {
  const [, , , , client] = await modules;
  const owner = client.makeClient(globalThis.fetch, cloud.url);
  assert.equal((await owner.login()).status, 200);
  return owner;
}

async function addMessages(owner, count, prefix) {
  for (let i = 0; i < count; i += 1) {
    const response = await owner.commit([{ op: "put", store: "messages", value: { id: `${prefix}-${i}`, chatId: "unsorted", text: `${prefix} message ${i}`, createdAt: new Date().toISOString(), editedAt: null } }]);
    assert.equal(response.status, 200);
  }
}

async function addFile(owner, id, size, seed) {
  const [, , , , client] = await modules;
  const bytes = client.randomBytes(size, seed);
  const { hash } = await owner.upload(bytes);
  const attachment = { id, hash, name: `${id}.bin`, type: "application/octet-stream", size, addedAt: new Date().toISOString() };
  assert.equal((await owner.commit([{ op: "attachment", value: attachment }, { op: "put", store: "messages", value: { id: `msg-${id}`, chatId: "unsorted", imageId: id, text: "", createdAt: new Date().toISOString(), editedAt: null } }])).status, 200);
  return { hash, bytes };
}

// A cloud log with chats, messages, a staged import (several parts) and two files (one multi-chunk).
async function seedCloud(owner, { importCount = 300 } = {}) {
  const [, , , , client] = await modules;
  assert.equal((await owner.commit([{ op: "put", store: "chats", value: { id: "unsorted", name: "Unsorted", emoji: "📥", createdAt: "2026-01-01T00:00:03.000Z", permanent: true } }])).status, 200);
  await addMessages(owner, 3, "first");
  const small = await addFile(owner, "att-small", 1000, 1);
  const big = await addFile(owner, "att-big", 600 * 1024, 2);
  const staged = await owner.stage("import-1", client.importOps(client.rngFrom(7), importCount));
  assert.ok(staged.parts > 1, "the import is staged in several parts");
  await addMessages(owner, 2, "after");
  return { small, big };
}

function openCopy(t, root, name = "copy") {
  const store = new DataStore({ dataDir: path.join(root, name), createDefaults: false, readOnly: true });
  store.open();
  t.after(() => store.close());
  return store;
}

async function cloudState(owner) {
  const [, , ops] = await modules;
  const { records, seq, hash } = await owner.loadAll();
  const projection = ops.projectRecords(records);
  return { state: ops.core.indexToState(projection.index), seq, hash, records };
}

const logBytes = store => fs.readFileSync(path.join(store.dataDir, "log.jsonl"));

test("first pull: the copy holds the cloud's exact log lines, every file, and the same state; reader/synced is recorded", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const cloud = await startCloud(env);
  t.after(() => cloud.stop());
  const owner = await ownerClient(cloud);
  const files = await seedCloud(owner);
  const store = openCopy(t, root);

  const result = await pullOnce({ url: cloud.url, token: TOKEN, store });
  assert.equal(result.ok, true, result.error || result.warning);
  const expected = await cloudState(owner);
  assert.equal(result.seq, expected.seq);
  assert.equal(result.newRecords, expected.seq);
  assert.equal(result.newFiles, 2);
  assert.deepEqual(result.missingFiles, []);
  assert.deepEqual(store.state(), expected.state);
  assert.ok(store.state().messages.length > 300);
  assert.equal(logBytes(store).toString("utf8"), expected.records.map(record => `${JSON.stringify(record)}\n`).join(""));
  for (const { hash, bytes } of Object.values(files)) assert.ok(fs.readFileSync(path.join(store.dataDir, "attachments", hash)).equals(Buffer.from(bytes)));
  assert.deepEqual(env.DB.sqlite.prepare("SELECT name, seq, hash FROM reader_status").all().map(row => ({ ...row })), [{ name: "pc-copy", seq: expected.seq, hash: expected.hash }]);

  // The copy's folder passes the integrity check when opened again.
  store.close();
  const reopened = openCopy(t, root);
  assert.equal(reopened.seq, expected.seq);
  assert.deepEqual(reopened.state(), expected.state);
});

test("incremental pull fetches only what is new", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const cloud = await startCloud(env);
  t.after(() => cloud.stop());
  const owner = await ownerClient(cloud);
  await seedCloud(owner, { importCount: 50 });
  const store = openCopy(t, root);
  assert.equal((await pullOnce({ url: cloud.url, token: TOKEN, store })).ok, true);
  const before = store.seq;

  const again = await pullOnce({ url: cloud.url, token: TOKEN, store });
  assert.equal(again.ok, true);
  assert.equal(again.newRecords, 0);
  assert.equal(again.newFiles, 0);

  await addMessages(owner, 2, "later");
  await addFile(owner, "att-later", 5000, 9);
  const next = await pullOnce({ url: cloud.url, token: TOKEN, store });
  assert.equal(next.ok, true);
  assert.equal(next.newRecords, 3);
  assert.equal(next.newFiles, 1);
  assert.equal(store.seq, before + 3);
  assert.deepEqual(store.state(), (await cloudState(owner)).state);
  assert.equal(env.DB.sqlite.prepare("SELECT seq FROM reader_status WHERE name = 'pc-copy'").get().seq, store.seq);
});

test("a cloud log that is shorter or different changes nothing and gives a warning", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const envA = await newEnv();
  const cloudA = await startCloud(envA);
  t.after(() => cloudA.stop());
  const ownerA = await ownerClient(cloudA);
  await addMessages(ownerA, 5, "a");
  const store = openCopy(t, root);
  assert.equal((await pullOnce({ url: cloudA.url, token: TOKEN, store })).ok, true);
  const bytes = logBytes(store);
  const state = store.state();

  // Shorter: a cloud with 3 records.
  const envB = await newEnv();
  const cloudB = await startCloud(envB);
  t.after(() => cloudB.stop());
  await addMessages(await ownerClient(cloudB), 3, "b");
  const shorter = await pullOnce({ url: cloudB.url, token: TOKEN, store });
  assert.equal(shorter.ok, false);
  assert.match(shorter.warning, /has 3 records but this copy has 5/);

  // Different: a cloud with as many records, then one with more, neither matching the copy.
  const envC = await newEnv();
  const cloudC = await startCloud(envC);
  t.after(() => cloudC.stop());
  const ownerC = await ownerClient(cloudC);
  await addMessages(ownerC, 5, "c");
  const same = await pullOnce({ url: cloudC.url, token: TOKEN, store });
  assert.equal(same.ok, false);
  assert.match(same.warning, /differs from this copy/);
  await addMessages(ownerC, 4, "c-more");
  const longer = await pullOnce({ url: cloudC.url, token: TOKEN, store });
  assert.equal(longer.ok, false);
  assert.match(longer.warning, /differs from this copy/);

  assert.ok(logBytes(store).equals(bytes), "the copy's log is unchanged");
  assert.deepEqual(store.state(), state);
  assert.equal(envB.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM reader_status").get().n, 0);
  assert.equal(envC.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM reader_status").get().n, 0);
});

test("a corrupt chunk: the file is not written, the error and the missing attachment are reported", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const cloud = await startCloud(env);
  t.after(() => cloud.stop());
  const owner = await ownerClient(cloud);
  await addMessages(owner, 1, "x");
  const good = await addFile(owner, "att-good", 2000, 3);
  const bad = await addFile(owner, "att-bad", 300 * 1024, 4);
  const row = env.DB.sqlite.prepare("SELECT data FROM att_chunk WHERE hash = ? AND idx = 1").get(bad.hash);
  const flipped = Buffer.from(row.data, "base64");
  flipped[0] ^= 0xff;
  env.DB.sqlite.prepare("UPDATE att_chunk SET data = ? WHERE hash = ? AND idx = 1").run(flipped.toString("base64"), bad.hash);

  const store = openCopy(t, root);
  const result = await pullOnce({ url: cloud.url, token: TOKEN, store });
  assert.equal(result.ok, false);
  assert.equal(result.fileErrors.length, 1);
  assert.equal(result.fileErrors[0].hash, bad.hash);
  assert.match(result.fileErrors[0].message, /chunk 1 does not match/);
  assert.match(result.error, /could not be stored/);
  assert.deepEqual(result.missingFiles.map(item => item.id), ["att-bad"]);
  assert.equal(fs.existsSync(path.join(store.dataDir, "attachments", bad.hash)), false);
  assert.deepEqual(fs.readdirSync(path.join(store.dataDir, "attachments")), [good.hash]);
  assert.equal(store.seq, (await owner.head()).seq, "the log itself was stored");
  assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM reader_status").get().n, 0, "not reported as synced");
});

test("a pull cut off midway leaves a valid prefix; the next pull completes", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const full = await startCloud(env);
  const owner = await ownerClient(full);
  await seedCloud(owner, { importCount: 1200 });
  const expected = await cloudState(owner);
  await full.stop();

  // Requests: head, log page 1, log page 2, then the server dies.
  const dying = await startCloud(env, { killAt: 4 });
  t.after(() => dying.stop());
  const store = openCopy(t, root);
  const cut = await pullOnce({ url: dying.url, token: TOKEN, store });
  assert.equal(cut.ok, false);
  assert.ok(cut.error);
  assert.ok(store.seq > 0 && store.seq < expected.seq, `partial: ${store.seq} of ${expected.seq}`);
  const prefix = expected.records.slice(0, store.seq).map(record => `${JSON.stringify(record)}\n`).join("");
  assert.equal(logBytes(store).toString("utf8"), prefix);
  store.close();
  const reopened = openCopy(t, root);
  assert.equal(reopened.seq, cut.seq);

  const back = await startCloud(env);
  t.after(() => back.stop());
  const done = await pullOnce({ url: back.url, token: TOKEN, store: reopened });
  assert.equal(done.ok, true, done.error);
  assert.equal(reopened.seq, expected.seq);
  assert.deepEqual(reopened.state(), expected.state);
  assert.deepEqual(reopened.missingAttachmentFiles(), []);
});

test("appendVerbatim refuses a line that breaks the chain and writes nothing", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const cloud = await startCloud(env);
  t.after(() => cloud.stop());
  const owner = await ownerClient(cloud);
  await addMessages(owner, 3, "v");
  const { records } = await cloudState(owner);
  const lines = records.map(record => JSON.stringify(record));
  const store = openCopy(t, root);
  const tampered = lines[2].replace("v message 2", "v message X");
  assert.throws(() => store.appendVerbatim([lines[0], lines[1], tampered]), error => error.code === "CHAIN");
  assert.throws(() => store.appendVerbatim([lines[1]]), error => error.code === "CHAIN");
  assert.equal(logBytes(store).length, 0);
  assert.equal(store.seq, 0);
  assert.equal(store.appendVerbatim(lines).length, 3);
  assert.throws(() => store.commit([{ op: "draft", chatId: "unsorted", text: "x" }]), error => error.code === "READ_ONLY");
});

function freePort() {
  return new Promise(resolve => {
    const probe = http.createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

test("copy mode: serves the copy, refuses every write with READ_ONLY, sends pulled records live, backs up to its own folder", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const env = await newEnv();
  const cloud = await startCloud(env);
  t.after(() => cloud.stop());
  const owner = await ownerClient(cloud);
  await seedCloud(owner, { importCount: 40 });

  // Switched on by cloud-copy.json in the data folder (no flag).
  const dataDir = path.join(root, "copy");
  const backupDir = path.join(root, "copy-backups");
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, "cloud-copy.json"), JSON.stringify({ url: cloud.url, token: TOKEN }));
  const port = await freePort();
  const app = createSelfChatServer({ port, dataDir, backupDir, log: () => {} });
  await app.listen();
  t.after(() => app.close());
  const server = { port };
  await app.pull();

  const status = (await request(server, "GET", "/api/status")).json;
  assert.equal(status.readOnly, true);
  assert.equal(status.copy.url, cloud.url);
  assert.equal(status.copy.ok, true);
  assert.equal(status.copy.seq, (await owner.head()).seq);
  assert.ok(status.copy.lastPullAt && status.copy.lastSuccessAt);
  assert.equal(status.copy.warning, null);
  assert.equal(JSON.stringify(status).includes(TOKEN), false, "the token is never shown");
  const { state } = (await request(server, "GET", "/api/state")).json;
  assert.deepEqual(state, (await cloudState(owner)).state);
  assert.equal((await request(server, "GET", `/api/attachments/att-big`)).raw.length, 600 * 1024);

  const seq = app.store.seq;
  const writes = [
    ["/api/commit", { ops: [{ op: "draft", chatId: "unsorted", text: "x" }] }],
    ["/api/attachments?id=a1&name=a.txt", Buffer.from("hello")],
    ["/api/import", { chats: [], messages: [] }],
    ["/api/import?dryRun=1", { chats: [], messages: [] }],
    ["/api/settings/backup-dir", { path: path.join(root, "elsewhere") }]
  ];
  for (const [route, body] of writes) {
    const response = await request(server, "POST", route, body);
    assert.equal(response.status, 409, route);
    assert.equal(response.json.error.code, "READ_ONLY", route);
    assert.match(response.json.error.message, new RegExp(`open ${cloud.url.replace(/[.]/g, "\\.")}`));
  }
  assert.equal(app.store.seq, seq);
  assert.equal(fs.existsSync(path.join(root, "elsewhere")), false);

  // Live updates: a record pulled from the cloud reaches an open event stream.
  const received = new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path: `/api/events?after=${seq}` }, response => {
      let text = "";
      response.on("data", chunk => {
        text += chunk;
        const match = /data: (.+)\n/.exec(text);
        if (match) { req.destroy(); resolve(JSON.parse(match[1])); }
      });
    });
    req.on("error", error => { if (error.code !== "ECONNRESET") reject(error); });
  });
  await addMessages(owner, 1, "live");
  await app.pull();
  const record = await received;
  assert.equal(record.seq, seq + 1);
  assert.equal(record.ops[0].value.id, "live-0");

  // Dated backups go to the copy's own backups folder.
  for (let i = 0; i < 50 && !(fs.existsSync(backupDir) && fs.readdirSync(backupDir).length); i += 1) await new Promise(resolve => setTimeout(resolve, 100));
  assert.ok(fs.readdirSync(backupDir).some(name => /^SelfChat backup /.test(name)));
  const manual = await request(server, "POST", "/api/backup", {});
  assert.equal(manual.status, 200);
  assert.equal(manual.json.backup.verified, true);
  assert.equal(path.dirname(manual.json.backup.file), backupDir);
});

test("normal mode is unchanged: no copy fields, writes are accepted", async t => {
  const root = tempDir("pccopy");
  t.after(() => removeDir(root));
  const port = await freePort();
  const app = createSelfChatServer({ port, dataDir: path.join(root, "data"), backupDir: path.join(root, "backups"), log: () => {} });
  await app.listen();
  t.after(() => app.close());
  const status = (await request({ port }, "GET", "/api/status")).json;
  assert.equal(status.readOnly, undefined);
  assert.equal(status.copy, undefined);
  const response = await request({ port }, "POST", "/api/commit", { ops: [{ op: "draft", chatId: "nba", text: "x" }] });
  assert.equal(response.status, 200);
});
