// In-process tests of the cloud server's rules, over a D1 stand-in (Node's SQLite) so faults can
// be injected. Throwaway data only, in memory. The real Cloudflare runtime: e2e.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { handle } from "../src/app.js";
import { hashPassword, COOKIE } from "../src/auth.js";
import { projectRecords } from "../src/ops.js";
import { CHUNK_BYTES, MAX_RECORD_BYTES, LOG_PAGE_BYTES } from "../src/limits.js";
import { createD1 } from "./d1-node.mjs";
import { makeClient, PASSWORD, messageOp, importOps, randomBytes, rngFrom, randomText } from "./client.mjs";

const require = createRequire(import.meta.url);
const pcStore = require("../../store.js"); // the PC's own hash function
const BASE = "https://selfchat.test";
const rng = rngFrom(3);
const passwordHash = await hashPassword(PASSWORD);

function setup({ hash = passwordHash } = {}) {
  const env = { DB: createD1(), OWNER_PASSWORD_HASH: hash };
  const fetchLike = (url, init) => handle(new Request(url, init), env, { waitUntil() {} });
  return { env, fetchLike, client: makeClient(fetchLike, BASE) };
}

async function signedIn() {
  const s = setup();
  assert.equal((await s.client.login()).status, 200);
  return s;
}

const errorOf = async response => (await response.json()).error;
const logRows = env => env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM log").get().n;

// ---- Login ----

test("nothing is served without a login: every API route answers 401 and pages show the sign-in form", async () => {
  const { client } = setup();
  for (const [method, url] of [["GET", "/api/head"], ["GET", "/api/log"], ["POST", "/api/commit"], ["GET", "/api/att"], ["GET", "/api/att/" + "a".repeat(64) + "/0"], ["PUT", "/api/att/" + "a".repeat(64) + "/0"], ["GET", "/api/stage/x"], ["POST", "/api/stage/x/part"], ["GET", "/api/usage"], ["GET", "/api/live"], ["POST", "/api/logout"]]) {
    const response = await client.request(url, { method, body: method === "GET" ? undefined : "{}" });
    assert.equal(response.status, 401, `${method} ${url}`);
    assert.equal((await errorOf(response)).code, "LOGIN_REQUIRED");
  }
  const page = await client.request("/");
  assert.equal(page.status, 401);
  const text = await page.text();
  assert.match(text, /type="password"/);
  assert.doesNotMatch(text, /Signed in/);
});

test("without a password set, every login is refused", async () => {
  const { client } = setup({ hash: null });
  const response = await client.login();
  assert.equal(response.status, 503);
  assert.equal((await errorOf(response)).code, "LOGIN_NOT_SET");
  assert.equal(client.cookie, null);
});

test("a wrong password is refused; the right one gives an HttpOnly, Secure session cookie that works", async () => {
  const { client, env } = setup();
  const wrong = await client.login("not the password");
  assert.equal(wrong.status, 401);
  assert.equal(client.cookie, null);
  const right = await client.login();
  assert.equal(right.status, 200);
  const cookie = right.headers.get("set-cookie");
  assert.match(cookie, new RegExp(`^${COOKIE}=[0-9a-f]{64}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=\\d+$`));
  assert.equal((await client.request("/api/head")).status, 200);
  assert.equal((await client.request("/")).status, 200);
  // only the token's SHA-256 is stored
  const stored = env.DB.sqlite.prepare("SELECT token_hash FROM session").all();
  assert.equal(stored.length, 1);
  assert.notEqual(stored[0].token_hash, client.cookie.split("=")[1]);
});

test("a made-up or altered session token is refused", async () => {
  const { client } = await signedIn();
  const real = client.cookie;
  client.cookie = `${COOKIE}=${"0".repeat(64)}`;
  assert.equal((await client.request("/api/head")).status, 401);
  client.cookie = real.slice(0, -1) + (real.endsWith("a") ? "b" : "a");
  assert.equal((await client.request("/api/head")).status, 401);
  client.cookie = `${COOKIE}=not-hex`;
  assert.equal((await client.request("/api/head")).status, 401);
});

test("sign-out ends only that device's session", async () => {
  const { client, fetchLike } = await signedIn();
  const other = makeClient(fetchLike, BASE);
  await other.login();
  const token = client.cookie;
  assert.equal((await client.request("/api/logout", { method: "POST" })).status, 200);
  client.cookie = token; // even if the device kept the old cookie
  assert.equal((await client.request("/api/head")).status, 401);
  assert.equal((await other.request("/api/head")).status, 200);
});

test("an expired session is refused", async () => {
  const { client, env } = await signedIn();
  env.DB.sqlite.exec("UPDATE session SET expires_at = '2020-01-01T00:00:00.000Z'");
  assert.equal((await client.request("/api/head")).status, 401);
});

test("changing the password signs every device out", async () => {
  const { client, env } = await signedIn();
  env.OWNER_PASSWORD_HASH = await hashPassword("a completely new password");
  assert.equal((await client.request("/api/head")).status, 401);
  assert.equal((await client.login()).status, 401);
  assert.equal((await client.login("a completely new password")).status, 200);
});

test("after 10 wrong passwords the login is locked, even for the right one; signed-in devices keep working", async () => {
  const { client, fetchLike } = await signedIn();
  const attacker = makeClient(fetchLike, BASE);
  const results = await Promise.all(Array.from({ length: 14 }, () => attacker.login("guess")));
  assert.ok(results.filter(r => r.status === 401).length <= 10, "at most 10 guesses were checked");
  const locked = await attacker.login();
  assert.equal(locked.status, 429);
  const error = await errorOf(locked);
  assert.equal(error.code, "LOCKED_OUT");
  assert.ok(error.retryAfterSeconds > 0 && error.retryAfterSeconds <= 15 * 60);
  assert.equal(attacker.cookie, null);
  assert.equal((await client.request("/api/head")).status, 200);
});

test("changes need the SelfChat header and a same-site origin (no cross-site form posts)", async () => {
  const { client } = await signedIn();
  const ops = [messageOp(rng)];
  const noHeader = await client.request("/api/commit", { method: "POST", headers: { "x-selfchat": "0" }, json: { ops } });
  assert.equal(noHeader.status, 403);
  const foreign = await client.request("/api/commit", { method: "POST", headers: { origin: "https://evil.example" }, json: { ops } });
  assert.equal(foreign.status, 403);
  const same = await client.request("/api/commit", { method: "POST", headers: { origin: BASE }, json: { ops } });
  assert.equal(same.status, 200);
  assert.equal((await client.head()).seq, 1);
});

// ---- The log ----

test("a change is appended in the PC's exact record format (store.js checksum)", async () => {
  const { client } = await signedIn();
  const first = await (await client.commit([messageOp(rng)], { origin: "phone-1" })).json();
  const second = await (await client.commit([messageOp(rng)], { label: "x" })).json();
  for (const result of [first, second]) {
    const record = JSON.parse(result.line);
    assert.equal(record.hash, pcStore.recordHash(record.prev, record));
    assert.equal(result.line, JSON.stringify(record));
  }
  assert.equal(JSON.parse(second.line).prev, first.hash);
  const all = await client.loadAll();
  assert.equal(all.records.length, 2);
});

test("invalid changes are refused and nothing is stored", async () => {
  const { client, env } = await signedIn();
  for (const ops of [[], [{ op: "put", store: "messages", value: { id: "m" } }], [{ op: "wipe" }], [{ op: "staged", stage: "s", part: 0, ops: [messageOp(rng)] }], [{ op: "stageCommit", stage: "s", parts: 1, partSeqs: [1] }]]) {
    const response = await client.commit(ops);
    assert.equal(response.status, 400, JSON.stringify(ops));
  }
  assert.equal(logRows(env), 0);
});

test("a message over 100 KB is refused with a clear error and nothing is stored; one just under is stored", async () => {
  const { client, env } = await signedIn();
  const big = messageOp(rng, { text: "x".repeat(MAX_RECORD_BYTES) });
  const refused = await client.commit([big], { clientId: "dev:big" });
  assert.equal(refused.status, 413);
  const error = await errorOf(refused);
  assert.equal(error.code, "RECORD_TOO_LARGE");
  assert.equal(error.limit, MAX_RECORD_BYTES);
  assert.match(error.message, /Nothing was saved/);
  assert.equal(logRows(env), 0);
  const fits = messageOp(rng, { text: "y".repeat(MAX_RECORD_BYTES - 1024) });
  assert.equal((await client.commit([fits])).status, 200);
});

test("the same message sent twice (a retry with its change ID) is stored once; a reused ID with other content is refused", async () => {
  const { client, env } = await signedIn();
  const op = messageOp(rng);
  const first = await (await client.commit([op], { clientId: "phone:1" })).json();
  const again = await (await client.commit([op], { clientId: "phone:1" })).json();
  assert.equal(first.duplicate, false);
  assert.equal(again.duplicate, true);
  assert.equal(again.seq, first.seq);
  assert.equal(again.line, first.line);
  const other = await client.commit([messageOp(rng)], { clientId: "phone:1" });
  assert.equal(other.status, 409);
  assert.equal((await errorOf(other)).code, "CLIENT_ID_REUSED");
  assert.equal(logRows(env), 1);
});

test("there is no way to overwrite or shrink the log", async () => {
  const { client, env } = await signedIn();
  await client.commit([messageOp(rng)]);
  const before = env.DB.sqlite.prepare("SELECT seq, line FROM log").all().map(r => ({ ...r }));
  for (const [method, url] of [["PUT", "/api/log"], ["DELETE", "/api/log"], ["POST", "/api/log"], ["DELETE", "/api/commit"], ["PUT", "/api/commit"], ["POST", "/api/reset"], ["DELETE", "/api/att/" + "a".repeat(64)], ["POST", "/api/truncate"]]) {
    const response = await client.request(url, { method, body: "{}" });
    assert.ok([404, 405].includes(response.status), `${method} ${url} -> ${response.status}`);
  }
  // A device cannot choose where its record goes or what it follows.
  const forged = await (await client.request("/api/commit", { method: "POST", json: { seq: 1, prev: "0".repeat(64), hash: "f".repeat(64), ops: [messageOp(rng)] } })).json();
  assert.equal(JSON.parse(forged.line).seq, 2);
  assert.equal(JSON.parse(forged.line).prev, before[0].line.match(/"hash":"([0-9a-f]{64})"/)[1]);
  const after = env.DB.sqlite.prepare("SELECT seq, line FROM log ORDER BY seq").all().map(r => ({ ...r }));
  assert.deepEqual(after.slice(0, 1), before);
});

test("a write that fails half-way (crash in the middle of a save) stores nothing; the retry stores it once", async () => {
  const { client, env } = await signedIn();
  await client.commit([messageOp(rng)]);
  const file = await client.upload(randomBytes(1000, 9));
  const attachment = { op: "attachment", value: { id: "att-1", hash: file.hash, name: "a.png", type: "image/png", size: 1000, addedAt: new Date().toISOString() } };
  const message = messageOp(rng, { imageId: "att-1" });
  // The log row is written first in the transaction; fail the second statement (the attachment index).
  env.DB.fail = sql => /INTO att_ref/.test(sql) ? new Error("D1_ERROR: Network connection lost.") : null;
  const failed = await client.commit([attachment, message], { clientId: "pc:7" });
  assert.equal(failed.status, 503);
  assert.match((await errorOf(failed)).message, /Nothing was saved/);
  assert.equal(logRows(env), 1, "the log row was rolled back with the rest");
  assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM att_ref").get().n, 0);
  env.DB.fail = null;
  const retried = await (await client.commit([attachment, message], { clientId: "pc:7" })).json();
  assert.equal(retried.duplicate, false);
  assert.equal((await (await client.commit([attachment, message], { clientId: "pc:7" })).json()).duplicate, true);
  const { records } = await client.loadAll();
  assert.equal(records.length, 2);
  assert.ok(projectRecords(records).index.messages.has(message.value.id));
});

test("when the free plan's daily cap is hit, a send gets a clear error, nothing is stored, and it goes through after the reset", async () => {
  const { client, env } = await signedIn();
  await client.commit([messageOp(rng)]);
  const headBefore = await client.head();
  env.DB.fail = sql => /^\s*INSERT INTO log/.test(sql) ? new Error("D1_ERROR: Exceeded maximum daily rows written. Limit resets at 00:00 UTC.") : null;
  const op = messageOp(rng);
  const refused = await client.commit([op], { clientId: "phone:cap" });
  assert.equal(refused.status, 503);
  const error = await errorOf(refused);
  assert.equal(error.code, "DAILY_LIMIT");
  assert.match(error.message, /Nothing was saved.*00:00 UTC/);
  // reads fail too when the read cap is hit: a clear error, never an empty log
  env.DB.fail = () => new Error("D1_ERROR: Exceeded maximum daily rows read.");
  const page = await client.request("/api/log?after=0");
  assert.equal(page.status, 503);
  assert.equal((await errorOf(page)).code, "DAILY_LIMIT");
  env.DB.fail = null;
  assert.deepEqual(await client.head(), headBefore);
  assert.equal((await client.commit([op], { clientId: "phone:cap" })).status, 200);
  assert.equal((await client.head()).seq, headBefore.seq + 1);
});

test("log pages stop at 256 KB and always hold at least one record", async () => {
  const { client } = await signedIn();
  for (let i = 0; i < 12; i += 1) await client.commit([messageOp(rng, { text: randomText(rng, 60000, 90000) })]);
  const all = await client.loadAll();
  assert.equal(all.records.length, 12);
  assert.ok(all.biggestPage <= LOG_PAGE_BYTES, `biggest page ${all.biggestPage}`);
  assert.ok(all.pages >= 3);
  const one = await (await client.request("/api/log?after=0&maxBytes=10")).text();
  assert.equal(one.trim().split("\n").length, 1);
});

test("restore from Trash: deleting hides a message, restoring brings it back, and the original line stays in the log", async () => {
  const { client } = await signedIn();
  const message = messageOp(rng, { text: "keep me" });
  await client.commit([message]);
  const trashItem = { id: "trash-1", entityType: "message", entityId: message.value.id, deletedAt: new Date().toISOString(), message: message.value };
  await client.commit([{ op: "delete", store: "messages", id: message.value.id }, { op: "put", store: "trash", value: trashItem }, { op: "tombstone", kind: "message", id: message.value.id, present: true }]);
  let state = projectRecords((await client.loadAll()).records).index;
  assert.equal(state.messages.has(message.value.id), false);
  assert.equal(state.trash.has("trash-1"), true);
  await client.commit([{ op: "put", store: "messages", value: message.value }, { op: "delete", store: "trash", id: "trash-1" }, { op: "tombstone", kind: "message", id: message.value.id, present: false }]);
  const { records } = await client.loadAll();
  state = projectRecords(records).index;
  assert.equal(state.messages.get(message.value.id).text, "keep me");
  assert.equal(state.trash.size, 0);
  assert.ok(records[0].ops[0].value.text === "keep me", "the first record is unchanged");
});

// ---- Staged changes (imports and restores over 100 KB) ----

test("a staged import cut off in the middle shows nothing; resuming stores only the missing parts and commits it all at once", async () => {
  const { client } = await signedIn();
  const ops = importOps(rngFrom(5), 300);
  const cut = await client.stage("import-1", ops, { stopAfter: 2 });
  assert.equal(cut.complete, false);
  assert.ok(cut.parts >= 4, `${cut.parts} parts`);
  let state = projectRecords((await client.loadAll()).records).index;
  assert.equal(state.messages.size, 0, "an unfinished stage never shows");
  assert.equal(state.chats.size, 0);
  const early = await client.request("/api/stage/import-1/commit", { method: "POST", json: { parts: cut.parts } });
  assert.equal(early.status, 409);
  assert.equal((await errorOf(early)).code, "STAGE_INCOMPLETE");
  const status = await (await client.request("/api/stage/import-1")).json();
  assert.deepEqual(status.parts.map(p => p.part), [0, 1]);
  assert.equal(status.committedSeq, null);
  const done = await client.stage("import-1", ops);
  assert.equal(done.complete, true);
  const { records } = await client.loadAll();
  assert.equal(records.filter(r => r.ops[0].op === "staged").length, cut.parts, "each part stored once");
  state = projectRecords(records).index;
  assert.equal(state.messages.size, 300);
  assert.equal(state.chats.size, 13);
  // after the commit, no part can be added or changed
  const late = await client.request("/api/stage/import-1/part", { method: "POST", json: { part: 0, ops: [messageOp(rng)] } });
  assert.equal(late.status, 409);
  // committing again returns the same commit record
  const again = await (await client.request("/api/stage/import-1/commit", { method: "POST", json: { parts: cut.parts, label: "import" } })).json();
  assert.equal(again.duplicate, true);
});

test("a staged part with different content under the same number is refused", async () => {
  const { client } = await signedIn();
  assert.equal((await client.request("/api/stage/s2/part", { method: "POST", json: { part: 0, ops: [messageOp(rng)] } })).status, 200);
  const clash = await client.request("/api/stage/s2/part", { method: "POST", json: { part: 0, ops: [messageOp(rng)] } });
  assert.equal(clash.status, 409);
});

// ---- Attachments ----

test("attachments: chunks are checked, a file exists only when complete, and it downloads byte for byte", async () => {
  const { client } = await signedIn();
  const file = randomBytes(CHUNK_BYTES * 2 + 1234, 4);
  const stored = await client.upload(file);
  const info = await (await client.request(`/api/att/${stored.hash}`)).json();
  assert.equal(info.chunks, 3);
  assert.deepEqual(await client.download(stored.hash), file);
  const other = randomBytes(5000, 5);
  const { sha256Hex } = await import("../src/chain.js");
  const hash = await sha256Hex(other);
  const bad = await client.request(`/api/att/${hash}/0`, { method: "PUT", headers: { "x-chunk-sha256": "0".repeat(64) }, body: other });
  assert.equal(bad.status, 422);
  const missing = await client.request(`/api/att/${hash}/commit`, { method: "POST", json: { size: 5000, chunks: [hash] } });
  assert.equal(missing.status, 422);
  assert.equal((await client.request(`/api/att/${hash}`)).status, 404);
  // a one-chunk file is checked whole: chunk bytes that are fine on their own but are not this file
  const liar = randomBytes(100, 6);
  const liarSha = await sha256Hex(liar);
  assert.equal((await client.request(`/api/att/${hash}/0`, { method: "PUT", headers: { "x-chunk-sha256": liarSha }, body: liar })).status, 200);
  assert.equal((await client.request(`/api/att/${hash}/commit`, { method: "POST", json: { size: 100, chunks: [liarSha] } })).status, 422);
  assert.equal((await client.request(`/api/att/${hash}/0`)).status, 404, "chunks of an unfinished file are not served");
  const tooBig = randomBytes(CHUNK_BYTES + 1, 7);
  assert.equal((await client.request(`/api/att/${hash}/1`, { method: "PUT", headers: { "x-chunk-sha256": await sha256Hex(tooBig) }, body: tooBig })).status, 413);
  const listed = await (await client.request("/api/att")).json();
  assert.deepEqual(listed.files.map(f => f.hash), [stored.hash]);
  const usage = await (await client.request("/api/usage")).json();
  assert.equal(usage.attachmentFiles, 1);
  assert.equal(usage.attachmentBytes, file.length);
  assert.equal(usage.halfFull, false);
});

test("a message can only point at an attachment that is stored (sent means stored, for images too)", async () => {
  const { client, env } = await signedIn();
  const orphan = await client.commit([messageOp(rng, { imageId: "att-x" })]);
  assert.equal(orphan.status, 400);
  assert.equal((await errorOf(orphan)).code, "MISSING_ATTACHMENT");
  const noFile = await client.commit([{ op: "attachment", value: { id: "att-x", hash: "b".repeat(64), name: "x", type: "image/png", size: 10, addedAt: new Date().toISOString() } }]);
  assert.equal(noFile.status, 400);
  assert.equal((await errorOf(noFile)).code, "MISSING_ATTACHMENT_FILE");
  assert.equal(logRows(env), 0);
  const file = await client.upload(randomBytes(3000, 8));
  const attachment = { op: "attachment", value: { id: "att-x", hash: file.hash, name: "x.png", type: "image/png", size: 3000, addedAt: new Date().toISOString() } };
  assert.equal((await client.commit([{ ...attachment, value: { ...attachment.value, size: 2999 } }])).status, 400);
  assert.equal((await client.commit([attachment])).status, 200);
  assert.equal((await client.commit([messageOp(rng, { imageId: "att-x" })])).status, 200);
  // the same attachment ID with other content is refused
  const second = await client.upload(randomBytes(3000, 10));
  const clash = await client.commit([{ ...attachment, value: { ...attachment.value, hash: second.hash } }]);
  assert.equal(clash.status, 409);
  // a staged import may carry attachment records; messages in later parts may use them
  const staged = await client.upload(randomBytes(2000, 11));
  const ops = [{ op: "attachment", value: { id: "att-s", hash: staged.hash, name: "s.png", type: "image/png", size: 2000, addedAt: new Date().toISOString() } }];
  assert.equal((await client.request("/api/stage/st/part", { method: "POST", json: { part: 0, ops } })).status, 200);
  assert.equal((await client.request("/api/stage/st/part", { method: "POST", json: { part: 1, ops: [messageOp(rng, { imageId: "att-s" })] } })).status, 200);
  assert.equal((await client.commit([messageOp(rng, { imageId: "att-s" })])).status, 400, "not usable before the stage commits");
  assert.equal((await client.request("/api/stage/st/commit", { method: "POST", json: { parts: 2 } })).status, 200);
  assert.equal((await client.commit([messageOp(rng, { imageId: "att-s" })])).status, 200);
});
