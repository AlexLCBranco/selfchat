// Estimates the Worker-side CPU of each request type by running the same JS work in
// Node (same V8 engine and BoringSSL hashing as workerd) and timing it with
// process.cpuUsage. Time D1 and R2 spend on their own machines is not Worker CPU and is
// excluded; turning their replies into JS values is Worker CPU and is included
// (simulated as JSON parsing, the worst case).
// This is an estimate on this PC. The proof on the free plan itself is `deploy-measure`.
import { buildRecord, logPage, sha256Hex, verifyLines, GENESIS_HASH, CHUNK_BYTES } from "./src/core.js";
import { buildChain, messageOp, importOps, rngFrom } from "./test/data.mjs";

const LIMIT_MS = 10;
const results = [];

async function measure(name, fn, { runs = 30 } = {}) {
  for (let i = 0; i < 3; i += 1) await fn(); // warm up like a reused isolate... then also report the first (cold) run
  const samples = [];
  // process.cpuUsage ticks in 15.6 ms steps on Windows, so time with the high-resolution
  // clock instead. Every step is CPU-bound with no I/O, so elapsed time >= CPU time.
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    await fn();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  const p50 = samples[Math.floor(samples.length / 2)];
  const max = samples[samples.length - 1];
  results.push({ name, "p50 ms": p50.toFixed(2), "max ms": max.toFixed(2), fits: max < LIMIT_MS ? "yes" : "NO" });
}

const rng = rngFrom(3);
const { lines: ownerLines, head: ownerHead } = await buildChain({ small: 200 });
const { lines: tenXLines } = await buildChain({ small: 12000, seed: 9 });
const importLine = ownerLines[0];
console.log(`owner-size log: ${ownerLines.length} records, ${(ownerLines.join("\n").length / 1e6).toFixed(2)} MB; import line ${(importLine.length / 1e6).toFixed(2)} MB`);
console.log(`10x log: ${tenXLines.length} records, ${(tenXLines.join("\n").length / 1e6).toFixed(2)} MB`);

// Append one message: parse body, read head (D1 reply), build + hash record, D1 insert params, reply.
await measure("append one message", async () => {
  const body = JSON.stringify({ clientId: "dev-1:42", ops: [messageOp(rng, 1)] });
  const parsed = JSON.parse(body);
  JSON.parse(JSON.stringify({ results: [{ seq: ownerHead.seq, hash: ownerHead.hash }] }));
  const { record, line } = await buildRecord({ prevSeq: ownerHead.seq, prevHash: ownerHead.hash, ops: parsed.ops, at: new Date().toISOString() });
  JSON.stringify({ params: [record.seq, line, record.hash, parsed.clientId] });
  JSON.stringify({ seq: record.seq, hash: record.hash, line });
});

// Migration-size record sent as ops (rebuilds the JSON): the worst single append.
const importBody = JSON.stringify({ ops: importOps(rngFrom(5)) });
await measure("append import-size record (1.7 MB) as ops", async () => {
  const parsed = JSON.parse(importBody);
  const { record, line } = await buildRecord({ prevSeq: 0, prevHash: GENESIS_HASH, ops: parsed.ops, at: new Date().toISOString() });
  JSON.stringify({ params: [record.seq, line, record.hash] });
}, { runs: 10 });

// Same record copied up as its existing line: the server checks the hash on the string,
// without parsing it (prev and hash are the last two keys of every store.js line).
await measure("verify import-size line by string (1.7 MB)", async () => {
  const cut = importLine.lastIndexOf(',"prev":');
  const tail = JSON.parse(`{${importLine.slice(cut + 1)}`);
  const hash = await sha256Hex(`${tail.prev}|${importLine.slice(0, cut)}}`);
  if (hash !== tail.hash) throw new Error("slice verification failed");
}, { runs: 10 });

for (const size of [200, 500, 1000, 2000]) {
  const page = tenXLines.slice(5000, 5000 + size);
  const d1Reply = JSON.stringify({ results: page.map(line => [line]) });
  await measure(`load log page of ${size} records (~${(page.join("").length / 1e6).toFixed(2)} MB)`, async () => {
    const rows = JSON.parse(d1Reply).results;
    new TextEncoder().encode(logPage(rows.map(row => row[0])));
  }, { runs: 10 });
}

// The page holding the import line alone.
await measure("load the page holding the import line", async () => {
  const rows = JSON.parse(JSON.stringify({ results: [[importLine]] })).results;
  new TextEncoder().encode(logPage(rows.map(row => row[0])));
}, { runs: 10 });

for (const kb of [366, 1024]) {
  const chunk = crypto.getRandomValues(new Uint8Array(kb * 1024 > 65536 ? 65536 : kb * 1024));
  const bytes = new Uint8Array(Math.min(kb * 1024, CHUNK_BYTES));
  for (let i = 0; i < bytes.length; i += chunk.length) bytes.set(chunk.subarray(0, Math.min(chunk.length, bytes.length - i)), i);
  const expected = await sha256Hex(bytes);
  await measure(`upload attachment chunk ${kb} KB (D1)`, async () => {
    const copy = bytes.slice();
    if (await sha256Hex(copy) !== expected) throw new Error("hash");
  }, { runs: 15 });
  const asNumbers = JSON.stringify({ results: [{ data: Array.from(bytes) }] });
  await measure(`download attachment chunk ${kb} KB (D1, worst-case reply as number array)`, async () => {
    const row = JSON.parse(asNumbers).results[0];
    Uint8Array.from(row.data);
  }, { runs: 10 });
}

// D1's wire format sends BLOB parameters as JSON arrays of numbers too (miniflare d1
// database.worker.js convertParams/convertRows mirror it), so uploads pay that as well.
{
  const bytes = new Uint8Array(366 * 1024);
  for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
  await measure("upload chunk 366 KB (D1 BLOB, incl. number-array params)", async () => {
    await sha256Hex(bytes);
    JSON.stringify({ params: [Array.from(bytes)] });
  }, { runs: 10 });
}

// Alternative: store each chunk as base64 TEXT (strings cross the wire cheaply).
// Buffer is available in Workers with the nodejs_compat flag and decodes natively.
for (const kb of [256, 366, 512, 1024]) {
  const bytes = new Uint8Array(kb * 1024);
  for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
  const b64 = Buffer.from(bytes).toString("base64");
  const reply = JSON.stringify({ results: [[b64]] });
  await measure(`upload chunk ${kb} KB as base64 TEXT (hash + encode + params)`, async () => {
    await sha256Hex(bytes);
    JSON.stringify({ params: [Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString("base64")] });
  }, { runs: 10 });
  await measure(`download chunk ${kb} KB as base64 TEXT (parse reply + decode)`, async () => {
    const text = JSON.parse(reply).results[0][0];
    Buffer.from(text, "base64");
  }, { runs: 10 });
}

// Largest single record that fits: append (parse ops, rebuild, hash) and read it back.
for (const kb of [50, 100, 200, 300, 500]) {
  const r = rngFrom(kb);
  const ops = [];
  while (JSON.stringify(ops).length < kb * 1024) ops.push(messageOp(r, ops.length));
  const body = JSON.stringify({ ops });
  const { line } = await buildRecord({ prevSeq: 0, prevHash: GENESIS_HASH, ops, at: new Date().toISOString() });
  const reply = JSON.stringify({ results: [[line]] });
  await measure(`append one ${kb} KB record (e.g. a big restore)`, async () => {
    const parsed = JSON.parse(body);
    const built = await buildRecord({ prevSeq: 0, prevHash: GENESIS_HASH, ops: parsed.ops, at: new Date().toISOString() });
    JSON.stringify({ params: [1, built.line, built.record.hash] });
  }, { runs: 10 });
  await measure(`read back one ${kb} KB record`, async () => {
    new TextEncoder().encode(logPage(JSON.parse(reply).results.map(row => row[0])));
  }, { runs: 10 });
}

await measure("upload/download via R2 (body streams through, R2 checks SHA-256)", async () => {
  JSON.stringify({ ok: true, size: 366 * 1024 });
});

// Client side, not Worker CPU: listed so the cost of full verification on the device is known.
const clientStart = performance.now();
const all = tenXLines.join("\n") + "\n";
const verified = await verifyLines(all);
console.log(`\nclient: verify + parse the whole 10x log (${verified.records.length} records) on this PC: ${(performance.now() - clientStart).toFixed(0)} ms (device CPU, not Worker CPU)`);

console.log(`\nWorker CPU per request, estimated on this PC (limit ${LIMIT_MS} ms):`);
console.table(results);
