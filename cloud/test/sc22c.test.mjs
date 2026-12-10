// SC-22c additions to the cloud server: read-only tokens, backup status, the app served behind
// the login, and imports that keep pictures already missing from their backup. In-process, over
// the D1 stand-in; throwaway data only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../src/app.js";
import { hashPassword } from "../src/auth.js";
import { sha256Hex } from "../src/chain.js";
import { createD1 } from "./d1-node.mjs";
import { makeClient, PASSWORD, messageOp, rngFrom, randomBytes } from "./client.mjs";

const BASE = "https://selfchat.test";
const rng = rngFrom(22);
const passwordHash = await hashPassword(PASSWORD);
const TOKEN = "ab".repeat(32);

async function setup() {
  const assets = { fetch: async request => new Response(`app:${new URL(request.url).pathname}`, { headers: { "content-type": "text/html", "cache-control": "max-age=600" } }) };
  const env = { DB: createD1(), OWNER_PASSWORD_HASH: passwordHash, READER_TOKENS: JSON.stringify({ "pc-copy": await sha256Hex(TOKEN) }), ASSETS: assets };
  const fetchLike = (url, init) => handle(new Request(url, init), env, { waitUntil() {} });
  const owner = makeClient(fetchLike, BASE);
  assert.equal((await owner.login()).status, 200);
  const reader = (token = TOKEN) => (path, init = {}) => fetchLike(`${BASE}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers || {}) } });
  return { env, fetchLike, owner, reader };
}

test("a read-only token reads the log and files, and can change nothing", async () => {
  const { owner, reader } = await setup();
  const file = await owner.upload(randomBytes(1000, 5));
  await owner.commit([{ op: "attachment", value: { id: "pic-1", hash: file.hash, size: file.size, name: "p.png", type: "image/png" } }]);
  const sent = await (await owner.commit([messageOp(rng, { imageId: "pic-1" })])).json();
  const read = reader();
  assert.equal((await (await read("/api/head")).json()).seq, sent.seq);
  assert.equal((await (await read("/api/log?after=0")).text()).trim().split("\n").length, 2);
  assert.equal((await (await read("/api/att")).json()).files[0].hash, file.hash);
  assert.equal((await read(`/api/att/${file.hash}/0`)).status, 200);
  for (const [method, path, body] of [["POST", "/api/commit", JSON.stringify({ ops: [messageOp(rng)] })], ["POST", "/api/stage/x/part", "{}"], ["PUT", `/api/att/${"c".repeat(64)}/0`, "x"], ["POST", "/api/logout", "{}"], ["GET", "/api/backups"], ["GET", "/"]]) {
    const response = await read(path, { method, body, headers: { "x-selfchat": "1", "content-type": "application/json" } });
    assert.notEqual(response.status, 200, `${method} ${path}`);
  }
  assert.equal((await (await read("/api/log")).text()).trim().split("\n").length, 2, "nothing was added");
  assert.equal((await reader("cd".repeat(32))("/api/head")).status, 401, "an unknown token is refused");
  assert.equal((await reader("not-a-token")("/api/head")).status, 401);
});

test("a reader reports how far it has stored the log; the claim is checked against the chain", async () => {
  const { owner, reader } = await setup();
  const sent = await (await owner.commit([messageOp(rng)])).json();
  const read = reader();
  const post = body => read("/api/reader/synced", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
  assert.equal((await post({ seq: sent.seq, hash: "0".repeat(64) })).status, 409);
  assert.deepEqual((await (await owner.request("/api/backups")).json()).readers, []);
  assert.equal((await post({ seq: sent.seq, hash: sent.hash })).status, 200);
  const status = await (await owner.request("/api/backups")).json();
  assert.equal(status.head.seq, sent.seq);
  assert.equal(status.readers[0].name, "pc-copy");
  assert.equal(status.readers[0].seq, sent.seq);
  assert.ok(Date.parse(status.readers[0].at));
});

test("the app is served only to a signed-in device; everyone else gets the sign-in page", async () => {
  const { owner, fetchLike } = await setup();
  const anonymous = await fetchLike(`${BASE}/app.js`);
  assert.equal(anonymous.status, 401);
  assert.match(await anonymous.text(), /Sign in/);
  const served = await owner.request("/app.js");
  assert.equal(served.status, 200);
  assert.equal(await served.text(), "app:/app.js");
  assert.equal(served.headers.get("cache-control"), "no-cache");
});

test("a staged import keeps pictures already missing from its backup; later edits of those messages work; new sends still need the file", async () => {
  const { owner } = await setup();
  const broken = messageOp(rng, { imageId: "lost-picture" });
  const staged = await owner.stage("import-1", [broken, messageOp(rng)]);
  assert.equal(staged.complete, true);
  const edited = { ...broken, value: { ...broken.value, text: "edited later" } };
  assert.equal((await owner.commit([edited])).status, 200, "an edit of an imported message is accepted");
  const fresh = await owner.commit([messageOp(rng, { imageId: "another-missing" })]);
  assert.equal(fresh.status, 400);
  assert.equal((await fresh.json()).error.code, "MISSING_ATTACHMENT");
  const notCommitted = messageOp(rng, { imageId: "never-committed" });
  assert.equal((await owner.request("/api/stage/import-2/part", { method: "POST", json: { part: 0, ops: [notCommitted] } })).status, 200);
  const status = await (await owner.request("/api/stage/import-2")).json();
  assert.equal(status.committedSeq, null);
  assert.equal((await owner.commit([messageOp(rng, { imageId: "never-committed" })])).status, 400, "a stage that never took effect allows nothing");
});
