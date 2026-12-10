// Runs the SC-22a workload against the prototype deployed on the owner's Cloudflare
// free plan, with test data only. NOT YET RUN: it needs the Cloudflare account.
// Usage: node real-plan-check.mjs https://selfchat-sc22a-prototype.<subdomain>.workers.dev
// Afterwards read CPU time per request in the dashboard (Workers > the worker > Metrics >
// CPU time, median and P99) or in `npx wrangler tail --format json` (cpuTime per event).
// A request over the limit fails with error 1102 / outcome "exceededCpu"; this script
// counts any such failure.
import { sha256Hex, verifyLines, CHUNK_BYTES } from "./src/core.js";
import { messageOp, importOps, rngFrom } from "./test/data.mjs";

const BASE = process.argv[2];
if (!BASE) throw new Error("give the deployed prototype URL");
const rng = rngFrom(1);
const failures = [];
const post = (url, body) => fetch(`${BASE}${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const check = async (name, response) => {
  if (!response.ok) failures.push(`${name}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
  return response;
};

// 1. Build a log the size of the owner's (import split into ~200 KB records, then 200 messages),
//    plus 1,000 more messages (well under the 100,000 writes/day cap).
let batch = [];
let size = 0;
for (const op of importOps(rngFrom(5))) {
  const n = JSON.stringify(op).length;
  if (size + n > 200 * 1024) { await check("import part", await post("/api/append", { ops: batch, label: "import" })); batch = []; size = 0; }
  batch.push(op);
  size += n;
}
if (batch.length) await check("import part", await post("/api/append", { ops: batch, label: "import" }));
for (let i = 0; i < 1200; i += 1) await check("append", await post("/api/append", { clientId: `check:${i}`, ops: [messageOp(rng, i)] }));

// 2. Load and verify the whole log in pages of 1,000.
let text = "";
for (let after = 0; ;) {
  const page = await (await check("log page", await fetch(`${BASE}/api/log?after=${after}&limit=1000`))).text();
  if (!page) break;
  text += page;
  after = JSON.parse(page.trim().split("\n").pop()).seq;
}
const { records } = await verifyLines(text);
console.log(`log: ${records.length} records verified`);

// 3. Attachments: the owner's largest size and a 3 MB file, through D1; R2 if bound.
for (const bytes of [366 * 1024, 3 * 1024 * 1024]) {
  const file = new Uint8Array(bytes);
  for (let i = 0; i < bytes; i += 65536) crypto.getRandomValues(file.subarray(i, i + 65536));
  const hash = await sha256Hex(file);
  const chunks = [];
  for (let i = 0, idx = 0; i < bytes; i += CHUNK_BYTES, idx += 1) {
    const part = file.subarray(i, i + CHUNK_BYTES);
    const sha = await sha256Hex(part);
    await check("chunk upload", await fetch(`${BASE}/api/att/${hash}/${idx}`, { method: "PUT", headers: { "x-chunk-sha256": sha }, body: part }));
    chunks.push(sha);
  }
  await check("commit", await post(`/api/att/${hash}/commit`, { size: bytes, chunks }));
  const back = new Uint8Array(await (await check("download", await fetch(`${BASE}/api/att/${hash}`))).arrayBuffer());
  if (await sha256Hex(back) !== hash) failures.push(`download ${bytes}: bytes differ`);
  const r2 = await fetch(`${BASE}/api/r2/${hash}`, { method: "PUT", body: file });
  console.log(`R2 upload ${bytes} bytes: HTTP ${r2.status}`);
}

// 4. Live update over a WebSocket.
const socket = new WebSocket(`${BASE.replace(/^http/, "ws")}/api/live`);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
const heard = new Promise(resolve => { socket.onmessage = e => resolve(JSON.parse(e.data)); });
const t = Date.now();
const sent = await (await post("/api/append", { ops: [messageOp(rng, 99999)] })).json();
const got = await Promise.race([heard, new Promise(r => setTimeout(() => r(null), 10000))]);
console.log(got?.seq === sent.seq ? `live update in ${Date.now() - t} ms` : "live update NOT received within 10 s");
socket.close();

console.log(failures.length ? `FAILURES (${failures.length}):\n${failures.join("\n")}` : "no failed requests");
