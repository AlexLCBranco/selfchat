// SC-54: the reminder rules of the cloud (cloud/src/reminders.js) in Node, with a fake clock, fake
// storage and a fake push service. The real runtime and the real app: reminders-e2e.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Reminders, publicKey } from "../src/reminders.js";

const T0 = Date.parse("2026-12-22T12:00:00Z");
const MIN = 60000;
const PHONE = "https://fcm.googleapis.com/fcm/send/phone-1";
const PHONE2 = "https://web.push.apple.com/phone-2";
const pair = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const PUSH_KEY = JSON.stringify(pair.privateKey.export({ format: "jwk" }));

function setup({ answer = () => 201, env = { PUSH_KEY } } = {}) {
  const s = { time: T0, sent: [], data: new Map(), alarmAt: null };
  const storage = {
    get: async key => structuredClone(s.data.get(key)),
    put: async (key, value) => { s.data.set(key, structuredClone(value)); },
    setAlarm: async at => { s.alarmAt = at; },
    deleteAlarm: async () => { s.alarmAt = null; }
  };
  s.make = () => new Reminders({ storage, env, now: () => s.time, fetch: async (url, init) => {
    s.sent.push({ url, init, time: s.time });
    const status = await answer(url, s.sent.length);
    return new Response(null, { status });
  } });
  s.do = (action, body) => s.make().handle(action, body, "https://selfchat.test");
  // Runs every alarm up to `time`, as the runtime does.
  s.until = async time => {
    while (s.alarmAt !== null && s.alarmAt <= time) {
      s.time = Math.max(s.time, s.alarmAt);
      s.alarmAt = null;
      await s.make().alarm();
    }
    s.time = time;
  };
  return s;
}
const at = minutes => new Date(T0 + minutes * MIN).toISOString();
const item = (id, minutes, text = id) => ({ id, at: at(minutes), text });

test("each to-do rings once at its time, and the push carries no text", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 5, reminders: [item("b", 30, "secret B"), item("a", 10, "secret A")] });
  assert.equal(s.alarmAt, T0 + 10 * MIN);
  await s.until(T0 + 60 * MIN);
  assert.deepEqual(s.sent.map(push => push.time), [T0 + 10 * MIN, T0 + 30 * MIN]);
  assert.equal(s.alarmAt, null);
  for (const { url, init } of s.sent) {
    assert.equal(url, PHONE);
    assert.equal(init.body, undefined);
    assert.doesNotMatch(JSON.stringify(init), /secret/);
  }
  assert.deepEqual(await s.do("take", { endpoint: PHONE }), { items: [{ id: "a", text: "secret A" }, { id: "b", text: "secret B" }], again: { id: "b", text: "secret B" } });
  assert.deepEqual((await s.do("take", { endpoint: PHONE })).items, [], "shown once");
});

test("the push is signed for that push service with SelfChat's key", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 1, reminders: [item("a", 1)] });
  await s.until(T0 + 2 * MIN);
  const [, token, key] = s.sent[0].init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, publicKey({ PUSH_KEY }));
  assert.equal(Buffer.from(key, "base64url").length, 65);
  const [head, claims, signature] = token.split(".");
  assert.ok(crypto.verify("sha256", Buffer.from(`${head}.${claims}`), { key: pair.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  const read = JSON.parse(Buffer.from(claims, "base64url"));
  assert.equal(read.aud, "https://fcm.googleapis.com");
  assert.equal(read.sub, "https://selfchat.test");
  assert.ok(read.exp * 1000 > s.time && read.exp * 1000 <= T0 + 24 * 3600000);
});

test("ticked, moved or snoozed before its time: it does not ring at the old one", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 1, reminders: [item("ticked", 10), item("moved", 10)] });
  await s.do("list", { seq: 2, reminders: [item("moved", 40)] });
  await s.until(T0 + 30 * MIN);
  assert.equal(s.sent.length, 0);
  await s.until(T0 + 41 * MIN);
  assert.equal(s.sent.length, 1);
});

test("a device that is behind cannot bring an old list back", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 9, reminders: [] });
  assert.deepEqual(await s.do("list", { seq: 8, reminders: [item("old", 10)] }), { ok: true, behind: true });
  await s.do("add", { seq: 9, reminder: item("old", 10) });
  await s.until(T0 + 20 * MIN);
  assert.equal(s.sent.length, 0);
});

test("the same list sent again, also right at the time, neither loses nor repeats a ring; past times do not ring", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 1, reminders: [item("a", 10), item("past", -5)] });
  s.time = T0 + 10 * MIN + 500; // its alarm has not run yet
  await s.do("list", { seq: 2, reminders: [item("a", 10), item("past", -5)] });
  await s.until(T0 + 11 * MIN);
  assert.equal(s.sent.length, 1);
  await s.do("list", { seq: 3, reminders: [item("a", 10), item("past", -5)] });
  await s.until(T0 + 60 * MIN);
  assert.equal(s.sent.length, 1);
  assert.deepEqual((await s.do("take", { endpoint: PHONE })).items.map(i => i.id), ["a"]);
});

test("a to-do stored by the service worker while SelfChat is closed is added to the list", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 3, reminders: [item("a", 10)] });
  await s.do("add", { seq: 4, reminder: item("closed", 5) });
  await s.until(T0 + 12 * MIN);
  assert.deepEqual((await s.do("take", { endpoint: PHONE })).items.map(i => i.id), ["closed", "a"]);
});

test("a failed push is tried again and then given up; a phone that is gone is forgotten", async () => {
  const s = setup({ answer: url => url === PHONE2 ? 410 : s.sent.filter(push => push.url === PHONE).length < 3 ? 503 : 201 });
  await s.do("phone", { endpoint: PHONE });
  await s.do("phone", { endpoint: PHONE2 });
  await s.do("list", { seq: 1, reminders: [item("a", 1)] });
  await s.until(T0 + 600 * MIN);
  assert.deepEqual(s.sent.filter(push => push.url === PHONE).map(push => (push.time - T0) / MIN), [1, 2, 7]);
  assert.equal(s.sent.filter(push => push.url === PHONE2).length, 1);
  assert.deepEqual(s.data.get("phones").map(phone => phone.endpoint), [PHONE]);

  const never = setup({ answer: () => { throw new Error("offline"); } });
  await never.do("phone", { endpoint: PHONE });
  await never.do("list", { seq: 1, reminders: [item("a", 1)] });
  await never.until(T0 + 6000 * MIN);
  assert.equal(never.sent.length, 5);
  assert.equal(never.alarmAt, null);
});

test("a new phone is not told of what rang before; a removed one no longer rings", async () => {
  const s = setup();
  await s.do("phone", { endpoint: PHONE });
  await s.do("list", { seq: 1, reminders: [item("a", 1), item("b", 20)] });
  await s.until(T0 + 5 * MIN);
  await s.do("phone", { endpoint: PHONE2 });
  assert.deepEqual((await s.do("take", { endpoint: PHONE2 })).items, []);
  await s.do("forget", { endpoint: PHONE });
  await s.until(T0 + 30 * MIN);
  assert.deepEqual(s.sent.map(push => push.url), [PHONE, PHONE2]);
});

test("only a known browser's push address is accepted, and bad lists are refused", async () => {
  const s = setup();
  for (const endpoint of ["http://fcm.googleapis.com/x", "https://example.com/x", "https://fcm.googleapis.com.example.com/x", "https://fcm.googleapis.com:8443/x", "nonsense", undefined]) {
    await assert.rejects(s.do("phone", { endpoint }), { invalid: true });
  }
  for (const body of [{}, { seq: -1, reminders: [] }, { seq: 1, reminders: [{ id: "a", at: "soon", text: "" }] }, { seq: 1, reminders: Array(101).fill(item("a", 1)) }]) {
    await assert.rejects(s.do("list", body), { invalid: true });
  }
  assert.equal(publicKey({}), null);
});
