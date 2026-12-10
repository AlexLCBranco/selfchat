// SC-22c stop gate: runs logins and a staged import the size of the owner's log against a
// THROWAWAY deployment (own Worker and own D1 database, deleted afterwards). Synthetic data only.
// Real CPU per request is read from `wrangler tail --format json` with analyze-tail.mjs.
// Usage: node scripts/gate-check.mjs https://selfchat-gate.<subdomain>.workers.dev <password>
import { makeClient, splitOps, rngFrom, randomText, randomBytes } from "../test/client.mjs";
import { sha256Hex } from "../src/chain.js";

const [BASE, PASSWORD] = process.argv.slice(2);
if (!BASE || !PASSWORD) throw new Error("usage: gate-check.mjs <url> <throwaway password>");
const failures = [];
const rng = rngFrom(22);
const ok = async (name, response, expected = 200) => {
  if (response.status !== expected) failures.push(`${name}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
  return response;
};

// 1. Logins: 3 wrong passwords (well under the lockout), then 30 good ones.
const client = makeClient(fetch, BASE);
for (let i = 0; i < 3; i += 1) await ok("wrong login", await client.login("wrong-password-for-gate"), 401);
for (let i = 0; i < 30; i += 1) await ok("login", await client.login(PASSWORD));
console.log("logins done");

// 2. Attachments the shape of the owner's (276 files; small, since their CPU was measured in SC-22a).
const attachmentOps = [];
for (let i = 0; i < 276; i += 1) {
  const bytes = randomBytes(2048, 1000 + i);
  const { hash, size } = await client.upload(bytes);
  attachmentOps.push({ op: "attachment", value: { id: `img-${i}`, hash, size, name: `photo-${i}.png`, type: "image/png" } });
}
console.log("attachments done");

// 3. A staged import the size of the owner's log (1.7 MB): attachment records first, then 14
//    chats and 2,100 messages, a fifth with pictures.
const ops = [...attachmentOps];
for (let i = 0; i < 14; i += 1) ops.push({ op: "put", store: "chats", value: { id: `chat-${i}`, name: `Chat ${i}`, emoji: "💬", createdAt: "2026-11-01T00:00:00.000Z" } });
for (let i = 0; i < 2100; i += 1) {
  const value = { id: `msg-${i}`, chatId: `chat-${i % 14}`, text: randomText(rng, 400, 1000), createdAt: new Date(Date.UTC(2026, 10, 1) + i * 60000).toISOString(), editedAt: null };
  if (i % 5 === 0) value.imageId = `img-${(i / 5) % 276}`;
  ops.push({ op: "put", store: "messages", value });
}
const bytes = Buffer.byteLength(JSON.stringify(ops));
console.log(`import: ${ops.length} operations, ${bytes} bytes`);
const partBytes = Number(process.env.PART_BYTES || 0) || undefined;
const parts = splitOps(ops, partBytes);
console.log(`parts: ${parts.length}; attachment records per part: ${parts.map(p => p.filter(op => op.op === "attachment").length).join(",")}`);
const staged = await client.stage(`gate-${Date.now()}`, ops, { partBytes });
if (!staged.complete) failures.push("stage did not complete");

// 4. Load the whole log back, a few ordinary sends, head.
const loaded = await client.loadAll();
console.log(`log: ${loaded.records.length} records verified in ${loaded.pages} pages`);
for (let i = 0; i < 30; i += 1) await ok("send", await client.commit([{ op: "put", store: "messages", value: { id: `send-${i}`, chatId: "chat-0", text: randomText(rng), createdAt: new Date().toISOString(), editedAt: null } }], { clientId: `gate-send-${Date.now()}-${i}` }));
await ok("head", await client.request("/api/head"));
// 5. The biggest allowed single message (~95 KB), a few times.
for (let i = 0; i < 5; i += 1) await ok("big send", await client.commit([{ op: "put", store: "messages", value: { id: `big-${Date.now()}-${i}`, chatId: "chat-0", text: randomText(rng, 95000, 96000), createdAt: new Date().toISOString(), editedAt: null } }]));
const digest = await sha256Hex(JSON.stringify(ops));
console.log(`import digest ${digest.slice(0, 12)}`);
console.log(failures.length ? `FAILURES (${failures.length}):\n${failures.join("\n")}` : "no failed requests");
