// SC-22d: this device's send queue and copy of the log (device-store.js). Node has no IndexedDB,
// so these run on the in-memory fallback, which uses the same code paths above storage.
const test = require("node:test");
const assert = require("node:assert/strict");
const device = require("../device-store.js");

const GENESIS = "0".repeat(64);
const chain = n => Array.from({ length: n }, (_, i) => ({ seq: i + 1, prev: i ? `h${i}` : GENESIS, hash: `h${i + 1}`, ops: [] }));

test("the device copy is used only as far as it continues the chain from record 1", () => {
  assert.deepEqual(device.continuousPrefix(chain(4)).map(r => r.seq), [1, 2, 3, 4]);
  const gap = chain(5).filter(r => r.seq !== 3);
  assert.deepEqual(device.continuousPrefix(gap).map(r => r.seq), [1, 2], "stops at a missing record");
  const broken = chain(4);
  broken[2] = { ...broken[2], prev: "other" };
  assert.deepEqual(device.continuousPrefix(broken).map(r => r.seq), [1, 2], "stops where the chain breaks");
  assert.deepEqual(device.continuousPrefix(chain(3).reverse()).map(r => r.seq), [1, 2, 3], "order does not matter");
  assert.deepEqual(device.continuousPrefix([]), []);
});

test("a message waits on a lost connection, a sign-out, the daily cap or a server error; anything else is a refusal", () => {
  for (const error of [{ code: "UNREACHABLE" }, { status: 401, code: "LOGIN_REQUIRED" }, { status: 503, code: "DAILY_LIMIT" }, { status: 503, code: "BUSY" }, { status: 500 }, { status: 429 }, new Error("network")]) {
    assert.equal(device.shouldWait(error), true, JSON.stringify(error));
  }
  for (const error of [{ status: 413, code: "RECORD_TOO_LARGE" }, { status: 400, code: "INVALID" }, { status: 409, code: "CLIENT_ID_REUSED" }, { status: 400, code: "MISSING_ATTACHMENT" }]) {
    assert.equal(device.shouldWait(error), false, JSON.stringify(error));
  }
});

function queued(id, files = []) {
  return { id, clientId: `send:${id}`, origin: "tab", ops: [{ op: "put", store: "messages", value: { id, chatId: "c", text: id } }], files, chatId: "c", queuedAt: new Date(Date.now() + Number(id.replace(/\D/g, ""))).toISOString() };
}

test("the queue sends in order, keeps everything after a lost connection, and drops an item only once it is stored", async () => {
  for (const item of await device.outboxAll()) await device.outboxDelete(item.id);
  await device.outboxPut(queued("m1"));
  await device.outboxPut(queued("m2"));
  await device.outboxPut(queued("m3"));
  const sent = [];
  let online = false;
  const commit = async item => {
    if (!online && item.id === "m2") throw Object.assign(new Error("offline"), { code: "UNREACHABLE" });
    sent.push(item.clientId);
    return { seq: sent.length };
  };
  let result = await device.flushOutbox({ uploadFile: async () => ({}), commit });
  assert.equal(result.waiting, true);
  assert.deepEqual(sent, ["send:m1"]);
  assert.deepEqual((await device.outboxAll()).map(item => item.id), ["m2", "m3"], "nothing after the first waiting item is skipped or lost");
  online = true;
  result = await device.flushOutbox({ uploadFile: async () => ({}), commit });
  assert.equal(result.waiting, false);
  assert.deepEqual(sent, ["send:m1", "send:m2", "send:m3"]);
  assert.deepEqual(await device.outboxAll(), []);
});

test("an item whose commit fails after its file is stored keeps both; the retry uses the same change ID", async () => {
  const blob = new Blob(["picture"]);
  await device.outboxPut(queued("p1", [{ id: "a1", hash: "abc", name: "p.png", type: "image/png", size: 7, blob }]));
  const uploads = [];
  const ids = [];
  let fail = true;
  const options = {
    uploadFile: async b => { uploads.push(b); return { hash: "abc", size: 7 }; },
    commit: async item => { ids.push(item.clientId); if (fail) throw Object.assign(new Error("lost"), { code: "UNREACHABLE" }); return {}; }
  };
  assert.equal((await device.flushOutbox(options)).waiting, true);
  assert.equal((await device.outboxAll()).length, 1);
  fail = false;
  assert.equal((await device.flushOutbox(options)).waiting, false);
  assert.deepEqual(ids, ["send:p1", "send:p1"], "the same change ID, so the cloud stores it once");
  assert.equal(uploads.length, 2, "the file upload is repeated (the cloud keeps one copy by checksum)");
  assert.deepEqual(await device.outboxAll(), []);
});

test("a refused item is kept, marked refused, and not sent again; a file that changed on the device is refused", async () => {
  await device.outboxPut(queued("r1"));
  await device.outboxPut(queued("r2", [{ id: "a2", hash: "expected", name: "f", type: "text/plain", size: 1, blob: new Blob(["x"]) }]));
  const refused = [];
  const result = await device.flushOutbox({
    uploadFile: async () => ({ hash: "different" }),
    commit: async item => { throw Object.assign(new Error("too big"), { status: 413, code: "RECORD_TOO_LARGE" }); },
    onRefused: item => refused.push([item.id, item.refused.code])
  });
  assert.equal(result.waiting, false);
  assert.deepEqual(refused, [["r1", "RECORD_TOO_LARGE"], ["r2", "FILE_CHANGED"]]);
  const left = await device.outboxAll();
  assert.deepEqual(left.map(item => [item.id, Boolean(item.refused)]), [["r1", true], ["r2", true]], "kept until the app gives the content back");
  let calls = 0;
  await device.flushOutbox({ uploadFile: async () => { calls += 1; return {}; }, commit: async () => { calls += 1; } });
  assert.equal(calls, 0, "refused items are not sent again");
  for (const item of left) await device.outboxDelete(item.id);
});

test("shared text becomes one composer text: the text, then the link if the text does not have it", () => {
  assert.equal(device.shareText({ title: "Page", text: "look", url: "https://x.example/a" }), "look\nhttps://x.example/a");
  assert.equal(device.shareText({ text: "see https://x.example/a", url: "https://x.example/a" }), "see https://x.example/a");
  assert.equal(device.shareText({ title: "Only a title" }), "Only a title");
  assert.equal(device.shareText({ url: "https://x.example" }), "https://x.example");
  assert.equal(device.shareText({}), "");
});
