// The second backup job (backup-repo/backup.mjs), run as a child process against the cloud server
// in this process (D1 stand-in over Node's SQLite, behind node:http on 127.0.0.1). Throwaway data
// only, in memory and in temp folders deleted afterwards.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash, randomBytes as cryptoRandomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { handle } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { verifyLines } from "../src/chain.js";
import { createD1 } from "./d1-node.mjs";
import { makeClient, PASSWORD, messageOp, importOps, randomBytes, rngFrom } from "./client.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(here, "..", "..", "backup-repo", "backup.mjs");
const require = createRequire(import.meta.url);
const { DataStore } = require("../../store.js");
const sha256 = data => createHash("sha256").update(data).digest("hex");
const passwordHash = await hashPassword(PASSWORD);
const TOKEN = cryptoRandomBytes(32).toString("hex");
const rng = rngFrom(22);

async function startCloud(t) {
  const env = { DB: createD1(), OWNER_PASSWORD_HASH: passwordHash, READER_TOKENS: JSON.stringify({ "github-backup": sha256(TOKEN) }) };
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push(`${req.method} ${req.url}`);
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string" && !["host", "connection", "content-length"].includes(name)) headers.set(name, value);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await handle(new Request(`${base}${req.url}`, { method: req.method, headers, body: req.method === "GET" ? undefined : body }), env, { waitUntil() {} });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = makeClient(fetch, base);
  assert.equal((await client.login()).status, 200);
  return { env, base, client, requests };
}

function tempFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "selfchat-backup-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runBackup(cwd, base, args = [], token = TOKEN) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd, env: { ...process.env, SELFCHAT_URL: base, SELFCHAT_BACKUP_TOKEN: token } });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", data => { stdout += data; });
    child.stderr.on("data", data => { stderr += data; });
    child.on("error", reject);
    child.on("close", code => resolve({ code, stdout, stderr }));
  });
}

// Every file under dir, with its SHA-256, so "nothing changed" can be checked exactly.
function snapshot(dir) {
  const out = {};
  const walk = sub => {
    for (const entry of fs.readdirSync(path.join(dir, sub), { withFileTypes: true })) {
      const rel = path.join(sub, entry.name);
      if (entry.isDirectory()) walk(rel);
      else out[rel] = sha256(fs.readFileSync(path.join(dir, rel)));
    }
  };
  walk("");
  return out;
}

const attachmentOp = (id, file, size) => ({ op: "attachment", value: { id, hash: file.hash, name: `${id}.png`, type: "image/png", size, addedAt: new Date().toISOString() } });

async function commitOk(client, ops) {
  const response = await client.commit(ops);
  assert.equal(response.status, 200, await response.clone().text());
}

// A few messages, a small file and a two-chunk file (300 KB), both used by messages.
async function seed(client, seedNo = 1) {
  await commitOk(client, [messageOp(rng)]);
  await commitOk(client, [messageOp(rng), messageOp(rng)]);
  const small = await client.upload(randomBytes(5000, seedNo * 10 + 1));
  const big = await client.upload(randomBytes(300 * 1024, seedNo * 10 + 2));
  await commitOk(client, [attachmentOp(`att-small-${seedNo}`, small, 5000), messageOp(rng, { imageId: `att-small-${seedNo}` })]);
  await commitOk(client, [attachmentOp(`att-big-${seedNo}`, big, 300 * 1024), messageOp(rng, { imageId: `att-big-${seedNo}` })]);
  return { small, big };
}

const readStatus = dir => JSON.parse(fs.readFileSync(path.join(dir, "status.json"), "utf8"));

test("first run copies the whole log and every file; the copy verifies and opens as a SelfChat data folder", async t => {
  const { client, base } = await startCloud(t);
  const { small, big } = await seed(client);
  const dir = tempFolder(t);

  const run = await runBackup(dir, base);
  assert.equal(run.code, 0, run.stderr);
  assert.match(run.stdout, /^SelfChat backup: record 4 \(\+4\), 2 files \(\+2, \d+ bytes\), 0 missing attachments\n$/);

  const cloud = await client.loadAll();
  const text = fs.readFileSync(path.join(dir, "log.jsonl"), "utf8");
  const local = await verifyLines(text);
  assert.equal(local.seq, cloud.seq);
  assert.equal(local.hash, cloud.hash);
  for (const file of [small, big]) assert.equal(sha256(fs.readFileSync(path.join(dir, "attachments", file.hash))), file.hash);
  assert.deepEqual(readStatus(dir), { seq: cloud.seq, hash: cloud.hash, at: cloud.records.at(-1).at, files: 2, missingAttachments: [] });
  assert.deepEqual(fs.readdirSync(path.join(dir, "attachments")).sort(), [small.hash, big.hash].sort(), "no temp files left");

  // Restore: log.jsonl + selfchat-data.json + attachments/ is a data folder store.js opens.
  const restore = tempFolder(t);
  fs.cpSync(path.join(dir, "log.jsonl"), path.join(restore, "log.jsonl"));
  fs.cpSync(path.join(dir, "selfchat-data.json"), path.join(restore, "selfchat-data.json"));
  fs.cpSync(path.join(dir, "attachments"), path.join(restore, "attachments"), { recursive: true });
  const store = new DataStore({ dataDir: restore });
  try {
    store.open();
    assert.equal(store.seq, 4);
    assert.equal(store.counts().messages, 5);
    assert.equal(sha256(store.readAttachment("att-big-1").buffer), big.hash);
  } finally {
    store.close();
  }
});

test("second run only appends: old bytes and files are kept and only new log pages are read", async t => {
  const { client, base, requests } = await startCloud(t);
  await seed(client);
  const dir = tempFolder(t);
  assert.equal((await runBackup(dir, base)).code, 0);
  const firstLog = fs.readFileSync(path.join(dir, "log.jsonl"), "utf8");
  const firstFiles = snapshot(path.join(dir, "attachments"));

  // nothing new: nothing changes
  const before = snapshot(dir);
  const idle = await runBackup(dir, base);
  assert.equal(idle.code, 0, idle.stderr);
  assert.match(idle.stdout, /record 4 \(\+0\), 2 files \(\+0, 0 bytes\)/);
  assert.deepEqual(snapshot(dir), before);

  const third = await client.upload(randomBytes(9000, 99));
  await commitOk(client, [attachmentOp("att-third", third, 9000), messageOp(rng, { imageId: "att-third" })]);
  await commitOk(client, [messageOp(rng)]);
  requests.length = 0;
  const run = await runBackup(dir, base);
  assert.equal(run.code, 0, run.stderr);
  assert.match(run.stdout, /record 6 \(\+2\), 3 files \(\+1, 9000 bytes\)/);
  const text = fs.readFileSync(path.join(dir, "log.jsonl"), "utf8");
  assert.ok(text.startsWith(firstLog), "the old log bytes are kept exactly");
  assert.equal((await verifyLines(text)).seq, 6);
  for (const [name, hash] of Object.entries(firstFiles)) assert.equal(snapshot(path.join(dir, "attachments"))[name], hash);
  assert.ok(!requests.some(line => line.startsWith("GET /api/log?after=0")), "the log is not read again from the start");
  assert.ok(!requests.some(line => /\/api\/att\/[0-9a-f]{64}/.test(line) && !line.includes(third.hash)), "stored files are not downloaded again");
  assert.equal(readStatus(dir).seq, 6);
});

test("a staged import with attachments, over several log pages, is fully covered", async t => {
  const { env, client, base } = await startCloud(t);
  const a = await client.upload(randomBytes(4000, 31));
  const b = await client.upload(randomBytes(270 * 1024, 32));
  const ops = [attachmentOp("imp-a", a, 4000), attachmentOp("imp-b", b, 270 * 1024), ...importOps(rng, 300)];
  ops.push(messageOp(rng, { chatId: "chat-1", imageId: "imp-a" }), messageOp(rng, { chatId: "chat-2", imageId: "imp-b" }));
  const staged = await client.stage("import-1", ops);
  assert.ok(staged.complete && staged.parts > 5, `parts: ${staged.parts}`);
  const cloud = await client.loadAll();
  assert.ok(cloud.pages > 1, "the log takes more than one page");

  const dir = tempFolder(t);
  const run = await runBackup(dir, base);
  assert.equal(run.code, 0, run.stderr);
  const status = readStatus(dir);
  assert.equal(status.seq, cloud.seq);
  assert.equal(status.hash, cloud.hash);
  assert.deepEqual(status.missingAttachments, []);
  for (const file of [a, b]) assert.equal(sha256(fs.readFileSync(path.join(dir, "attachments", file.hash))), file.hash);

  // An attachment the log names but the cloud no longer lists is reported, and the run fails.
  env.DB.sqlite.prepare("DELETE FROM att WHERE hash = ?").run(b.hash);
  fs.rmSync(path.join(dir, "attachments", b.hash));
  const broken = await runBackup(dir, base);
  assert.notEqual(broken.code, 0);
  assert.match(broken.stderr, new RegExp(b.hash));
  assert.deepEqual(readStatus(dir).missingAttachments, [b.hash]);
});

test("a cloud log that is shorter, split or broken is refused with a non-zero exit, and no file changes", async t => {
  const original = await startCloud(t);
  await seed(original.client);
  const dir = tempFolder(t);
  assert.equal((await runBackup(dir, original.base)).code, 0);
  const before = snapshot(dir);

  // shorter: another cloud with fewer records
  const shorter = await startCloud(t);
  await commitOk(shorter.client, [messageOp(rng)]);
  const run1 = await runBackup(dir, shorter.base);
  assert.notEqual(run1.code, 0);
  assert.match(run1.stderr, /ends at record 1.*already holds 4 records.*only grows/);
  assert.deepEqual(snapshot(dir), before);

  // split: a cloud that is longer, but whose record 4 is another one
  const split = await startCloud(t);
  await seed(split.client, 2);
  await commitOk(split.client, [messageOp(rng)]);
  const run2 = await runBackup(dir, split.base);
  assert.notEqual(run2.code, 0);
  assert.match(run2.stderr, /record 4 is not the one this backup holds/);
  assert.deepEqual(snapshot(dir), before);

  // broken: the original cloud grows, but a new record fails its checksum
  await commitOk(original.client, [messageOp(rng)]);
  await commitOk(original.client, [messageOp(rng)]);
  const row = original.env.DB.sqlite.prepare("SELECT line FROM log WHERE seq = 6").get();
  original.env.DB.sqlite.prepare("UPDATE log SET line = ? WHERE seq = 6").run(row.line.replace(/"text":"/, '"text":"X'));
  const run3 = await runBackup(dir, original.base);
  assert.notEqual(run3.code, 0);
  assert.match(run3.stderr, /record 6 fails its checksum/);
  assert.deepEqual(snapshot(dir), before);

  // a wrong token is refused before anything is written
  const run4 = await runBackup(dir, original.base, [], "f".repeat(64));
  assert.notEqual(run4.code, 0);
  assert.match(run4.stderr, /401/);
  assert.deepEqual(snapshot(dir), before);
});

test("a corrupted chunk, or a file that does not match its SHA-256, is not written and the run fails", async t => {
  const { env, client, base } = await startCloud(t);
  const { small, big } = await seed(client);
  const db = env.DB.sqlite;
  const flip = data => {
    const bytes = Buffer.from(data, "base64");
    bytes[10] ^= 0xff;
    return bytes;
  };

  // 1. chunk 1 of the big file no longer matches its stored SHA-256
  const chunk = db.prepare("SELECT data FROM att_chunk WHERE hash = ? AND idx = 1").get(big.hash);
  const bad = flip(chunk.data);
  db.prepare("UPDATE att_chunk SET data = ? WHERE hash = ? AND idx = 1").run(bad.toString("base64"), big.hash);
  const dir = tempFolder(t);
  const run1 = await runBackup(dir, base);
  assert.notEqual(run1.code, 0);
  assert.match(run1.stderr, new RegExp(`${big.hash}: chunk 1 does not match its SHA-256; not written`));
  assert.ok(!fs.existsSync(path.join(dir, "attachments", big.hash)));
  assert.deepEqual(fs.readdirSync(path.join(dir, "attachments")), [small.hash], "only the good file; no temp files");
  assert.deepEqual(readStatus(dir).missingAttachments, [big.hash]);

  // 2. the chunk list is altered to match: every chunk passes, the whole file does not
  const shas = JSON.parse(db.prepare("SELECT chunk_shas FROM att WHERE hash = ?").get(big.hash).chunk_shas);
  shas[1] = sha256(bad);
  db.prepare("UPDATE att SET chunk_shas = ? WHERE hash = ?").run(JSON.stringify(shas), big.hash);
  const run2 = await runBackup(dir, base);
  assert.notEqual(run2.code, 0);
  assert.match(run2.stderr, new RegExp(`${big.hash}: the whole file does not match its SHA-256; not written`));
  assert.deepEqual(fs.readdirSync(path.join(dir, "attachments")), [small.hash]);

  // repaired in the cloud: the next run completes
  db.prepare("UPDATE att_chunk SET data = ? WHERE hash = ? AND idx = 1").run(chunk.data, big.hash);
  shas[1] = sha256(Buffer.from(chunk.data, "base64"));
  db.prepare("UPDATE att SET chunk_shas = ? WHERE hash = ?").run(JSON.stringify(shas), big.hash);
  const run3 = await runBackup(dir, base);
  assert.equal(run3.code, 0, run3.stderr);
  assert.equal(sha256(fs.readFileSync(path.join(dir, "attachments", big.hash))), big.hash);
});

test("--confirm records how far the copy has synced; the owner sees it in /api/backups", async t => {
  const { client, base } = await startCloud(t);
  await seed(client);
  const dir = tempFolder(t);
  assert.equal((await client.request("/api/backups").then(r => r.json())).readers.length, 0);
  assert.equal((await runBackup(dir, base)).code, 0);
  await commitOk(client, [messageOp(rng)]); // the cloud moves on after the copy

  const run = await runBackup(dir, base, ["--confirm"]);
  assert.equal(run.code, 0, run.stderr);
  assert.match(run.stdout, /holds record 4/);
  const backups = await (await client.request("/api/backups")).json();
  assert.equal(backups.head.seq, 5);
  assert.equal(backups.readers.length, 1);
  assert.equal(backups.readers[0].name, "github-backup");
  assert.equal(backups.readers[0].seq, 4);

  // a copy whose log is not the cloud's is refused, not recorded
  const other = await startCloud(t);
  await seed(other.client, 3);
  const refused = await runBackup(dir, other.base, ["--confirm"]);
  assert.notEqual(refused.code, 0);
  assert.match(refused.stderr, /409/);
  assert.equal((await (await other.client.request("/api/backups")).json()).readers.length, 0);
});
