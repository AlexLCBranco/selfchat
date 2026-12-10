// SC-22a feasibility prototype: cloud server on Cloudflare Workers + D1 + a Durable Object.
// Test data only. No login yet (SC-22b adds it before any real message is uploaded).
import { DurableObject } from "cloudflare:workers";
import { Buffer } from "node:buffer";
import { buildRecord, checkOps, logPage, sha256Hex, GENESIS_HASH, CHUNK_BYTES, MAX_RECORD_BYTES } from "./core.js";

const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_PAGE = 2000;

async function head(db) {
  const row = await db.prepare("SELECT seq, hash FROM log ORDER BY seq DESC LIMIT 1").first();
  return row ? { seq: row.seq, hash: row.hash } : { seq: 0, hash: GENESIS_HASH };
}

async function append(env, ctx, body, bodyBytes) {
  // Above ~300 KB one record no longer fits 10 ms of CPU, so big changes are sent as several records.
  if (bodyBytes > MAX_RECORD_BYTES) return json({ error: `record too large (${bodyBytes} bytes, limit ${MAX_RECORD_BYTES}); split it` }, 413);
  checkOps(body.ops);
  const clientId = typeof body.clientId === "string" && body.clientId ? body.clientId.slice(0, 200) : null;
  if (clientId) {
    // A retry of something already stored returns the stored record: never a duplicate.
    const existing = await env.DB.prepare("SELECT seq, line FROM log WHERE client_id = ?").bind(clientId).first();
    if (existing) return json({ duplicate: true, seq: existing.seq, line: existing.line });
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const prev = await head(env.DB);
    const { record, line } = await buildRecord({ prevSeq: prev.seq, prevHash: prev.hash, ops: body.ops, origin: body.origin, label: body.label, at: new Date().toISOString() });
    try {
      // seq is the primary key, so two writers can never both take the same place in the chain.
      await env.DB.prepare("INSERT INTO log (seq, line, hash, client_id) VALUES (?, ?, ?, ?)").bind(record.seq, line, record.hash, clientId).run();
    } catch (error) {
      if (!/UNIQUE|constraint/i.test(String(error?.message))) throw error;
      if (clientId) {
        const existing = await env.DB.prepare("SELECT seq, line FROM log WHERE client_id = ?").bind(clientId).first();
        if (existing) return json({ duplicate: true, seq: existing.seq, line: existing.line });
      }
      continue; // someone else took this seq: rebuild on the new head
    }
    ctx.waitUntil(notify(env, record.seq));
    return json({ duplicate: false, seq: record.seq, hash: record.hash, line });
  }
  return json({ error: "busy, retry" }, 503);
}

function notify(env, seq) {
  const hub = env.LIVE.get(env.LIVE.idFromName("owner"));
  return hub.fetch("https://live/notify", { method: "POST", body: String(seq) });
}

async function putChunk(env, request, hash, idx) {
  if (!/^[0-9a-f]{64}$/.test(hash) || !Number.isSafeInteger(idx) || idx < 0) return json({ error: "bad attachment address" }, 400);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > CHUNK_BYTES) return json({ error: "chunk too large" }, 413);
  const expected = request.headers.get("x-chunk-sha256");
  const actual = await sha256Hex(bytes);
  if (actual !== expected) return json({ error: "chunk checksum mismatch", actual }, 422);
  await env.DB.prepare("INSERT OR IGNORE INTO att_chunk (hash, idx, sha256, size, data) VALUES (?, ?, ?, ?, ?)").bind(hash, idx, actual, bytes.length, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString("base64")).run();
  const stored = await env.DB.prepare("SELECT sha256, size FROM att_chunk WHERE hash = ? AND idx = ?").bind(hash, idx).first();
  if (stored.sha256 !== actual || stored.size !== bytes.length) return json({ error: "a different chunk is already stored here" }, 409);
  return json({ ok: true, idx, sha256: actual });
}

async function commitAttachment(env, hash, body) {
  const chunks = await env.DB.prepare("SELECT idx, sha256, size FROM att_chunk WHERE hash = ? ORDER BY idx").bind(hash).all();
  const rows = chunks.results;
  const total = rows.reduce((sum, row) => sum + row.size, 0);
  const ok = rows.length === body.chunks.length && rows.every((row, i) => row.idx === i && row.sha256 === body.chunks[i]) && total === body.size;
  // A one-chunk file's chunk hash is the file hash, so it is fully verified here.
  if (!ok || (rows.length === 1 && rows[0].sha256 !== hash)) return json({ error: "attachment incomplete or mismatched", have: rows.length, total }, 422);
  await env.DB.prepare("INSERT OR IGNORE INTO att (hash, size, chunks) VALUES (?, ?, ?)").bind(hash, total, rows.length).run();
  return json({ ok: true, hash, size: total, chunks: rows.length });
}

async function getAttachment(env, hash) {
  const meta = await env.DB.prepare("SELECT size, chunks FROM att WHERE hash = ?").bind(hash).first();
  if (!meta) return json({ error: "not found" }, 404);
  const { readable, writable } = new FixedLengthStream(meta.size);
  const writer = writable.getWriter();
  (async () => {
    for (let i = 0; i < meta.chunks; i += 1) {
      const row = await env.DB.prepare("SELECT data FROM att_chunk WHERE hash = ? AND idx = ?").bind(hash, i).first();
      await writer.write(new Uint8Array(Buffer.from(row.data, "base64")));
    }
    await writer.close();
  })().catch(error => writer.abort(error));
  return new Response(readable, { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
}

// One chunk per request, so the CPU per request does not grow with the file size.
async function getChunk(env, hash, idx) {
  const row = await env.DB.prepare("SELECT data FROM att_chunk WHERE hash = ? AND idx = ?").bind(hash, idx).first();
  if (!row) return json({ error: "not found" }, 404);
  return new Response(Buffer.from(row.data, "base64"), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
}

// R2 variant: the body streams straight through; R2 itself checks the SHA-256.
async function putR2(env, request, hash) {
  if (!env.FILES) return json({ error: "R2 not bound" }, 501);
  try {
    const object = await env.FILES.put(hash, request.body, { sha256: hash });
    return json({ ok: true, size: object.size });
  } catch (error) {
    return json({ error: `R2 refused: ${error.message}` }, 422);
  }
}

async function getR2(env, hash) {
  if (!env.FILES) return json({ error: "R2 not bound" }, 501);
  const object = await env.FILES.get(hash);
  return object ? new Response(object.body, { headers: { "content-type": "application/octet-stream" } }) : json({ error: "not found" }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);
    try {
      if (url.pathname === "/api/head") return json(await head(env.DB));
      if (url.pathname === "/api/append" && request.method === "POST") { const text = await request.text(); return append(env, ctx, JSON.parse(text), text.length); }
      if (url.pathname === "/api/log") {
        const after = Number(url.searchParams.get("after") || 0);
        const limit = Math.min(MAX_PAGE, Number(url.searchParams.get("limit") || 500));
        // maxBytes bounds the page by size, so a page of big records stays as cheap as a page of small ones.
        // The first record is always returned, so a page can never be empty while records remain.
        const maxBytes = Number(url.searchParams.get("maxBytes") || 0);
        const rows = maxBytes
          ? await env.DB.prepare("SELECT line FROM (SELECT seq, line, SUM(length(line)) OVER (ORDER BY seq) AS run FROM (SELECT seq, line FROM log WHERE seq > ?1 ORDER BY seq LIMIT ?2)) WHERE run <= ?3 OR seq = (SELECT MIN(seq) FROM log WHERE seq > ?1) ORDER BY seq").bind(after, limit, maxBytes).raw()
          : await env.DB.prepare("SELECT line FROM log WHERE seq > ? ORDER BY seq LIMIT ?").bind(after, limit).raw();
        return new Response(logPage(rows.map(row => row[0])), { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
      }
      if (url.pathname === "/api/live") return env.LIVE.get(env.LIVE.idFromName("owner")).fetch(request);
      if (parts[0] === "api" && parts[1] === "att" && parts[2]) {
        if (request.method === "PUT" && parts[3] !== undefined) return putChunk(env, request, parts[2], Number(parts[3]));
        if (request.method === "POST" && parts[3] === "commit") return commitAttachment(env, parts[2], await request.json());
        if (request.method === "GET" && parts[3] !== undefined) return getChunk(env, parts[2], Number(parts[3]));
        if (request.method === "GET") return getAttachment(env, parts[2]);
      }
      if (parts[0] === "api" && parts[1] === "r2" && parts[2]) {
        if (request.method === "PUT") return putR2(env, request, parts[2]);
        if (request.method === "GET") return getR2(env, parts[2]);
      }
      return json({ error: "not found" }, 404);
    } catch (error) {
      return json({ error: String(error?.message || error) }, 500);
    }
  }
};

// Live updates: one Durable Object holds the open WebSockets (hibernation API, so an
// idle connection costs nothing) and tells every device the new head after each append.
export class LiveHub extends DurableObject {
  async fetch(request) {
    if (request.headers.get("upgrade") === "websocket") {
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    const seq = await request.text();
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(JSON.stringify({ seq: Number(seq) })); } catch (_) {}
    }
    return new Response("ok");
  }

  webSocketMessage(socket, message) {
    if (message === "ping") socket.send("pong");
  }
}
