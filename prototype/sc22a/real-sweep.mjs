// Size sweep on the real free plan, to find sizes that stay at or under 5 ms CPU.
// Every request carries ?tag=..., so analyze-tail.mjs groups the real CPU times by size.
// Usage: node real-sweep.mjs <url>   (throwaway data only)
import { sha256Hex } from "./src/core.js";
import { messageOp, rngFrom } from "./test/data.mjs";

const BASE = process.argv[2];
const rng = rngFrom(77);
const failures = [];
const go = async (name, promise) => { const r = await promise; if (!r.ok) failures.push(`${name}: ${r.status} ${(await r.text()).slice(0, 150)}`); return r; };

// 1. Appends of growing size.
for (const kb of [1, 25, 50, 100, 150, 200]) {
  for (let n = 0; n < 6; n += 1) {
    const ops = [];
    do ops.push(messageOp(rng, ops.length)); while (JSON.stringify(ops).length < kb * 1024);
    await go(`append ${kb}`, fetch(`${BASE}/api/append?tag=append-${kb}KB`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops }) }));
  }
}

// 2. Full passes over the log with different page bounds.
async function pass(tag, query) {
  let after = 0, pages = 0;
  for (;;) {
    const page = await (await go(tag, fetch(`${BASE}/api/log?tag=${tag}&after=${after}&${query}`))).text();
    if (!page) return pages;
    pages += 1;
    after = JSON.parse(page.trim().split("\n").pop()).seq;
  }
}
for (const limit of [100, 200, 500]) console.log(`limit=${limit}: ${await pass(`page-${limit}rec`, `limit=${limit}`)} pages`);
for (const kb of [64, 128, 256, 512]) console.log(`maxBytes=${kb}K: ${await pass(`page-${kb}KB`, `limit=1000&maxBytes=${kb * 1024}`)} pages`);

// 3. Attachment chunks of several sizes: upload and download one chunk per request.
for (const kb of [128, 256, 512, 1024]) {
  const size = kb * 1024 * 3;
  const file = new Uint8Array(size);
  for (let i = 0; i < size; i += 65536) crypto.getRandomValues(file.subarray(i, i + 65536));
  const hash = await sha256Hex(file);
  const chunks = [];
  for (let i = 0, idx = 0; i < size; i += kb * 1024, idx += 1) {
    const part = file.subarray(i, i + kb * 1024);
    const sha = await sha256Hex(part);
    await go(`put ${kb}`, fetch(`${BASE}/api/att/${hash}/${idx}?tag=put-chunk-${kb}KB`, { method: "PUT", headers: { "x-chunk-sha256": sha }, body: part }));
    chunks.push(sha);
  }
  await go(`commit ${kb}`, fetch(`${BASE}/api/att/${hash}/commit?tag=commit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ size, chunks }) }));
  const parts = [];
  for (let idx = 0; idx < 3; idx += 1) parts.push(new Uint8Array(await (await go(`get ${kb}`, fetch(`${BASE}/api/att/${hash}/${idx}?tag=get-chunk-${kb}KB`))).arrayBuffer()));
  const joined = new Uint8Array(size);
  parts.reduce((offset, p) => { joined.set(p, offset); return offset + p.length; }, 0);
  if (await sha256Hex(joined) !== hash) failures.push(`chunks ${kb} KB: bytes differ`);
}
console.log(failures.length ? `FAILURES:\n${failures.join("\n")}` : "no failed requests; all downloads byte-identical");
