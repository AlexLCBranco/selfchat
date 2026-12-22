// SelfChat cloud server (SC-22b): the only writer of the log, behind a login.
// Pure request handling with no Cloudflare-only imports, so tests can also run it in Node.
//
// API (every route needs a signed-in session except /api/login; every change also needs the
// "x-selfchat: 1" header and, when the browser sends one, a same-site Origin):
//   POST /api/login {password}           sign in this device (sets an HttpOnly cookie)
//   POST /api/logout                     sign out this device
//   GET  /api/head                       { seq, hash } of the newest record
//   GET  /api/log?after=N[&maxBytes]     records after N as NDJSON, at most 256 KB per page
//   POST /api/commit {ops, clientId?}    append one change of at most 100 KB
//   GET  /api/stage/:id                  parts stored so far for a staged change (to resume)
//   POST /api/stage/:id/part {part, ops} store one part (at most 100 KB); no effect on its own
//   POST /api/stage/:id/commit {parts}   make all parts take effect at once
//   PUT  /api/att/:hash/:idx             store one attachment chunk (header x-chunk-sha256)
//   POST /api/att/:hash/commit {size, chunks}  verify the chunks; then the file exists
//   GET  /api/att/:hash | /api/att/:hash/:idx  file info | one chunk
//   GET  /api/att?after=&limit=          stored files (for the PC copy)
//   GET  /api/usage                      storage use, and whether it is half full
//   GET  /api/live (WebSocket)           { seq } after every append
//   GET  /api/backups                    the copies outside the cloud and how far they have synced
//   GET  /api/ramble?date=YYYY-MM-DD     SC-39: the day's games and bets, read from bettracker with
//                                        the RAMBLE_KEY secret (the key never reaches the browser)
//   GET  /api/reminders                  SC-54: { key } the public key a phone needs for notifications
//   POST /api/reminders/list|add|phone|forget|take   to-do times, and this phone's push address
//                                        (reminders.js; kept by the Durable Object, not in the log)
// Read-only tokens (Authorization: Bearer, for the PC copy and the second backup) may only use
// GET /api/head, /api/log and /api/att..., and POST /api/reader/synced {seq, hash} to say how far
// they have stored the log (checked against the chain). They can never change a record.
// Every other path serves the app to a signed-in device and the sign-in page to anyone else.
// There is no route that changes or removes a stored record.
import { buildRecord, sha256Hex, GENESIS_HASH } from "./chain.js";
import { core, validateChange, validateStageId } from "./ops.js";
import { D1AttachmentStore, StorageError } from "./storage.js";
import * as auth from "./auth.js";
import { publicKey } from "./reminders.js";
import { loginPage, signedInPage } from "./pages.js";
import appCore from "../../app-core.js";
import { MAX_RECORD_BYTES, LOG_PAGE_BYTES, LOG_PAGE_RECORDS, CHUNK_BYTES, MAX_ID } from "./limits.js";

export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const NO_STORE = { "cache-control": "no-store" };
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json; charset=utf-8", ...NO_STORE, ...headers } });
const html = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...NO_STORE, "x-frame-options": "DENY", "referrer-policy": "no-referrer" } });
const encoder = new TextEncoder();

async function readBody(request, maxBytes, what) {
  const declared = Number(request.headers.get("content-length"));
  if (declared > maxBytes) throw new ApiError(413, "RECORD_TOO_LARGE", `${what} is ${declared} bytes; the limit is ${maxBytes} bytes. Nothing was saved.`, { bytes: declared, limit: maxBytes });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > maxBytes) throw new ApiError(413, "RECORD_TOO_LARGE", `${what} is ${bytes.length} bytes; the limit is ${maxBytes} bytes. Nothing was saved.`, { bytes: bytes.length, limit: maxBytes });
  return bytes;
}

async function readJson(request, maxBytes, what) {
  const bytes = await readBody(request, maxBytes, what);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (_) {
    throw new ApiError(400, "BAD_JSON", "The request body is not valid JSON");
  }
}

function invalid(error) {
  return new ApiError(400, "INVALID", error.message);
}

export async function head(db) {
  const row = await db.prepare("SELECT seq, hash FROM log ORDER BY seq DESC LIMIT 1").first();
  return row ? { seq: row.seq, hash: row.hash } : { seq: 0, hash: GENESIS_HASH };
}

const isConstraint = error => /UNIQUE|constraint/i.test(String(error?.message || error));

async function findClient(db, clientId, bodyHash) {
  const row = await db.prepare("SELECT seq, hash, line, body_hash FROM log WHERE client_id = ?").bind(clientId).first();
  if (!row) return null;
  if (row.body_hash !== bodyHash) throw new ApiError(409, "CLIENT_ID_REUSED", "This change ID was already used for a different change. Nothing was saved.");
  return { duplicate: true, seq: row.seq, hash: row.hash, line: row.line };
}

// The single write path. One D1 batch (one transaction): the log row plus its index rows, all or
// nothing. seq is the primary key, so two requests can never take the same place in the chain;
// the loser rebuilds on the new head. A change ID makes a retry return the stored record.
async function appendRecord(env, ctx, { ops, origin = null, label = null, clientId = null, bodyHash, stageId = null, stagePart = null, extra = () => [] }) {
  if (clientId) {
    const existing = await findClient(env.DB, clientId, bodyHash);
    if (existing) return existing;
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const prev = await head(env.DB);
    const { record, line } = await buildRecord({ prevSeq: prev.seq, prevHash: prev.hash, ops, origin, label, at: new Date().toISOString() });
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO log (seq, line, hash, client_id, body_hash, stage_id, stage_part) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(record.seq, line, record.hash, clientId, bodyHash, stageId, stagePart),
        ...extra(record)
      ]);
    } catch (error) {
      if (!isConstraint(error)) throw error;
      if (clientId) {
        const existing = await findClient(env.DB, clientId, bodyHash);
        if (existing) return existing;
      }
      continue;
    }
    if (env.LIVE) ctx?.waitUntil?.(notify(env, record.seq).catch(() => {}));
    return { duplicate: false, seq: record.seq, hash: record.hash, line };
  }
  throw new ApiError(503, "BUSY", "Another change was being saved at the same moment. Nothing was saved; send it again.");
}

function notify(env, seq) {
  return env.LIVE.get(env.LIVE.idFromName("owner")).fetch("https://live/notify", { method: "POST", body: String(seq) });
}

function cleanClientId(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_ID) throw new ApiError(400, "INVALID", "A change ID is a string of at most 200 characters");
  return value;
}

// "Sent means stored" for attachments too: a record may point only at files that exist.
// A staged import may keep references to pictures that were already missing from the backup it
// came from (the PC's import does the same; no message is dropped). Those IDs are remembered in
// att_missing when the import takes effect, so the messages can still be edited and moved.
// Every other new reference needs its file stored first. Returns the missing IDs.
async function checkReferences(env, ops, { stageId = null, allowMissing = false } = {}) {
  const storage = new D1AttachmentStore(env.DB);
  const attachmentOps = ops.filter(op => op.op === "attachment").map(op => op.value);
  if (attachmentOps.length) {
    const hashes = [...new Set(attachmentOps.map(value => value.hash))];
    const files = new Map((await env.DB.prepare("SELECT hash, size FROM att WHERE hash IN (SELECT value FROM json_each(?))").bind(JSON.stringify(hashes)).all()).results.map(row => [row.hash, row.size]));
    for (const value of attachmentOps) {
      if (!files.has(value.hash)) throw new ApiError(400, "MISSING_ATTACHMENT_FILE", `Attachment ${value.id}: its file must be uploaded and committed first. Nothing was saved.`);
      if (files.get(value.hash) !== value.size) throw new ApiError(400, "INVALID", `Attachment ${value.id}: size ${value.size} does not match the stored file (${files.get(value.hash)} bytes)`);
    }
    const ids = attachmentOps.map(value => value.id);
    const known = (await env.DB.prepare("SELECT id, hash FROM att_ref WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all()).results;
    for (const row of known) {
      const value = attachmentOps.find(item => item.id === row.id);
      if (value.hash !== row.hash) throw new ApiError(409, "CONFLICT", `Attachment ${row.id} already exists with different content. Nothing was saved.`);
    }
  }
  const pending = new Set(attachmentOps.map(value => value.id));
  const wanted = new Set();
  ops.forEach(op => {
    if (op.op !== "put" || op.store === "trash") return;
    core.attachmentRefs(op.value).forEach(id => { if (!pending.has(id)) wanted.add(id); });
  });
  if (!wanted.size) return [];
  const list = JSON.stringify([...wanted]);
  const found = new Set((await env.DB.prepare("SELECT id FROM att_ref WHERE id IN (SELECT value FROM json_each(?))").bind(list).all()).results.map(row => row.id));
  (await env.DB.prepare("SELECT id FROM att_missing WHERE id IN (SELECT value FROM json_each(?))").bind(list).all()).results.forEach(row => found.add(row.id));
  if (stageId) (await env.DB.prepare("SELECT id FROM stage_att WHERE stage_id = ? AND id IN (SELECT value FROM json_each(?))").bind(stageId, list).all()).results.forEach(row => found.add(row.id));
  const missing = [...wanted].filter(id => !found.has(id));
  if (missing.length && !allowMissing) throw new ApiError(400, "MISSING_ATTACHMENT", `Attachment ${missing[0]} must be saved before the record that uses it. Nothing was saved.`);
  return missing;
}

const attachmentRows = ops => JSON.stringify(ops.filter(op => op.op === "attachment").map(op => ({ id: op.value.id, hash: op.value.hash })));

async function commitChange(env, ctx, request) {
  const body = await readJson(request, MAX_RECORD_BYTES, "This change");
  try { validateChange(body.ops); } catch (error) { throw invalid(error); }
  const clientId = cleanClientId(body.clientId);
  await checkReferences(env, body.ops);
  const origin = body.origin || null;
  const label = body.label || null;
  const bodyHash = await sha256Hex(JSON.stringify({ ops: body.ops, origin, label }));
  const refs = attachmentRows(body.ops);
  const result = await appendRecord(env, ctx, {
    ops: body.ops, origin, label, clientId, bodyHash,
    extra: () => refs === "[]" ? [] : [env.DB.prepare("INSERT OR IGNORE INTO att_ref (id, hash) SELECT json_extract(value, '$.id'), json_extract(value, '$.hash') FROM json_each(?)").bind(refs)]
  });
  return json(result);
}

async function stageStatus(env, stageId) {
  const stage = await env.DB.prepare("SELECT committed_seq FROM stage WHERE id = ?").bind(stageId).first();
  const parts = (await env.DB.prepare("SELECT stage_part AS part, seq FROM log WHERE stage_id = ? AND stage_part IS NOT NULL ORDER BY stage_part").bind(stageId).all()).results;
  return { stage: stageId, committedSeq: stage?.committed_seq ?? null, parts };
}

async function stagePart(env, ctx, request, stageId) {
  const body = await readJson(request, MAX_RECORD_BYTES, "This part");
  const part = body.part;
  if (!Number.isSafeInteger(part) || part < 0 || part > 100000) throw new ApiError(400, "INVALID", "A part needs a part number");
  try { validateChange(body.ops); } catch (error) { throw invalid(error); }
  const status = await env.DB.prepare("SELECT committed_seq FROM stage WHERE id = ?").bind(stageId).first();
  if (status?.committed_seq) throw new ApiError(409, "STAGE_COMMITTED", "This staged change is already complete; start a new one");
  const missingRefs = JSON.stringify(await checkReferences(env, body.ops, { stageId, allowMissing: true }));
  const ops = [{ op: "staged", stage: stageId, part, ops: body.ops }];
  const label = body.label || null;
  const bodyHash = await sha256Hex(JSON.stringify({ ops, origin: null, label }));
  const refs = attachmentRows(body.ops);
  const result = await appendRecord(env, ctx, {
    ops, label, clientId: `stage:${stageId}:part:${part}`, bodyHash, stageId, stagePart: part,
    extra: () => [
      env.DB.prepare("INSERT OR IGNORE INTO stage (id, created_at) VALUES (?, ?)").bind(stageId, new Date().toISOString()),
      ...(missingRefs === "[]" ? [] : [env.DB.prepare("INSERT OR IGNORE INTO stage_missing (stage_id, id) SELECT ?, value FROM json_each(?)").bind(stageId, missingRefs)]),
      ...(refs === "[]" ? [] : [env.DB.prepare("INSERT OR IGNORE INTO stage_att (stage_id, id, hash) SELECT ?, json_extract(value, '$.id'), json_extract(value, '$.hash') FROM json_each(?)").bind(stageId, refs)])
    ]
  });
  return json(result);
}

async function stageCommit(env, ctx, request, stageId) {
  const body = await readJson(request, 64 * 1024, "This request");
  const parts = body.parts;
  if (!Number.isSafeInteger(parts) || parts < 1) throw new ApiError(400, "INVALID", "Say how many parts the change has");
  const status = await stageStatus(env, stageId);
  const seqs = [];
  const missing = [];
  for (let i = 0; i < parts; i += 1) {
    const row = status.parts.find(item => item.part === i);
    if (row) seqs.push(row.seq); else missing.push(i);
  }
  if (missing.length) throw new ApiError(409, "STAGE_INCOMPLETE", `Parts not stored yet: ${missing.slice(0, 20).join(", ")}. Nothing took effect; send them, then commit again.`, { missing });
  const ops = [{ op: "stageCommit", stage: stageId, parts, partSeqs: seqs }];
  const label = body.label || null;
  const bodyHash = await sha256Hex(JSON.stringify({ ops, origin: null, label }));
  const result = await appendRecord(env, ctx, {
    ops, label, clientId: `stage:${stageId}:commit`, bodyHash,
    extra: record => [
      env.DB.prepare("UPDATE stage SET committed_seq = ? WHERE id = ?").bind(record.seq, stageId),
      env.DB.prepare("INSERT OR IGNORE INTO att_ref (id, hash) SELECT id, hash FROM stage_att WHERE stage_id = ?").bind(stageId),
      env.DB.prepare("INSERT OR IGNORE INTO att_missing (id) SELECT id FROM stage_missing WHERE stage_id = ?").bind(stageId)
    ]
  });
  return json(result);
}

async function logPage(env, url) {
  const after = Math.max(0, Number(url.searchParams.get("after")) || 0);
  const limit = Math.min(LOG_PAGE_RECORDS, Math.max(1, Number(url.searchParams.get("limit")) || LOG_PAGE_RECORDS));
  const maxBytes = Math.min(LOG_PAGE_BYTES, Math.max(1, Number(url.searchParams.get("maxBytes")) || LOG_PAGE_BYTES));
  // A page stops at maxBytes of stored lines, so a page of big records costs no more CPU than a
  // page of small ones. The first record is always included, so a page is never empty while
  // records remain.
  const rows = await env.DB.prepare(
    "SELECT line FROM (SELECT seq, line, SUM(length(CAST(line AS BLOB)) + 1) OVER (ORDER BY seq) AS run FROM (SELECT seq, line FROM log WHERE seq > ?1 ORDER BY seq LIMIT ?2)) WHERE run <= ?3 OR seq = (SELECT MIN(seq) FROM log WHERE seq > ?1) ORDER BY seq"
  ).bind(after, limit, maxBytes).raw();
  const body = rows.length ? `${rows.map(row => row[0]).join("\n")}\n` : "";
  return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", ...NO_STORE } });
}

async function attachmentRoute(env, request, parts, url) {
  const storage = new D1AttachmentStore(env.DB);
  const [hash, second] = [parts[2], parts[3]];
  if (!hash && request.method === "GET") return json({ files: await storage.list({ after: url.searchParams.get("after") || "", limit: Number(url.searchParams.get("limit")) || 500 }) });
  if (request.method === "PUT" && second !== undefined && /^\d+$/.test(second)) {
    const bytes = await readBody(request, CHUNK_BYTES, "This chunk").catch(error => { throw error.code === "RECORD_TOO_LARGE" ? new ApiError(413, "CHUNK_TOO_LARGE", `A chunk is at most ${CHUNK_BYTES} bytes`) : error; });
    return json(await storage.putChunk(hash, Number(second), bytes, request.headers.get("x-chunk-sha256")));
  }
  if (request.method === "POST" && second === "commit") {
    const body = await readJson(request, 64 * 1024, "This request");
    return json(await storage.commit(hash, body.size, body.chunks));
  }
  if (request.method === "GET" && second === undefined) {
    const file = await storage.get(hash);
    return file ? json(file) : json({ error: { code: "NOT_FOUND", message: "Attachment not stored" } }, 404);
  }
  if (request.method === "GET" && /^\d+$/.test(second || "")) {
    const bytes = await storage.getChunk(hash, Number(second));
    if (!bytes) return json({ error: { code: "NOT_FOUND", message: "Attachment not stored" } }, 404);
    return new Response(bytes, { headers: { "content-type": "application/octet-stream", "cache-control": "private, max-age=31536000, immutable" } });
  }
  return null;
}

// D1 errors (including a daily free-plan cap, which fails queries until 00:00 UTC) become a
// clear "nothing was saved" answer. Every write is one transaction, so that is true.
function storageFailure(error) {
  const message = String(error?.message || error);
  if (/exceed|limit|quota/i.test(message)) return new ApiError(503, "DAILY_LIMIT", "The free plan's daily limit is reached. Nothing was saved; it works again after 00:00 UTC.", { detail: message.slice(0, 200) });
  return new ApiError(503, "STORAGE_UNAVAILABLE", "The storage could not be reached. Nothing was saved; try again.", { detail: message.slice(0, 200) });
}

function checkChangeRequest(request, url) {
  if (request.headers.get("x-selfchat") !== "1") throw new ApiError(403, "FORBIDDEN", "Missing SelfChat header");
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) throw new ApiError(403, "FORBIDDEN", "Unexpected origin");
}

async function readerSynced(env, request, name) {
  const body = await readJson(request, 4096, "This request");
  if (!Number.isSafeInteger(body.seq) || body.seq < 0 || typeof body.hash !== "string") throw new ApiError(400, "INVALID", "Say the last stored record: { seq, hash }");
  const row = body.seq === 0 ? { hash: GENESIS_HASH } : await env.DB.prepare("SELECT hash FROM log WHERE seq = ?").bind(body.seq).first();
  if (!row || row.hash !== body.hash) throw new ApiError(409, "CHAIN_MISMATCH", "That record is not in the cloud log; the copy does not match");
  await env.DB.prepare("INSERT INTO reader_status (name, seq, hash, at) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET seq = excluded.seq, hash = excluded.hash, at = excluded.at").bind(name, body.seq, body.hash, new Date().toISOString()).run();
  return json({ ok: true });
}

async function backups(env) {
  const readers = (await env.DB.prepare("SELECT name, seq, at FROM reader_status ORDER BY name").all()).results;
  return { head: await head(env.DB), readers };
}

// A reader token reads the log and the files, and reports its progress; nothing else.
async function readerRoute(request, env, url, parts, name) {
  const method = request.method;
  if (name === false) return json({ error: { code: "BAD_TOKEN", message: "Unknown token" } }, 401);
  if (url.pathname === "/api/head" && method === "GET") return json(await head(env.DB));
  if (url.pathname === "/api/log" && method === "GET") return logPage(env, url);
  if (url.pathname === "/api/reader/synced" && method === "POST") return readerSynced(env, request, name);
  if (parts[1] === "att" && method === "GET") {
    const response = await attachmentRoute(env, request, parts, url);
    if (response) return response;
  }
  return json({ error: { code: "FORBIDDEN", message: "A read-only token cannot do this" } }, 403);
}

// SC-39: the Bets chat's list of a day's games and bets comes from bettracker (BT-105), which opens
// it to SelfChat's key only. The key is a Worker secret (RAMBLE_KEY); it is sent to bettracker and
// to nothing else. Only the fields the chips show are passed on (no stake, money, book or notes).
export const RAMBLE_SOURCE = "https://gauntlet-home.vercel.app/bets/api/ramble";
const RAMBLE_KEY_MIN = 24;

async function rambleList(env, url) {
  const date = url.searchParams.get("date") || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, "INVALID", "date must be YYYY-MM-DD");
  const key = typeof env.RAMBLE_KEY === "string" ? env.RAMBLE_KEY.trim() : "";
  if (key.length < RAMBLE_KEY_MIN) throw new ApiError(503, "RAMBLE_NOT_SET", "The key for reading bettracker is not set in SelfChat yet");
  let response;
  try {
    response = await fetch(`${env.RAMBLE_URL || RAMBLE_SOURCE}?date=${date}`, { headers: { "x-ramble-key": key, accept: "application/json" }, redirect: "manual" });
  } catch (_) {
    throw new ApiError(502, "RAMBLE_UNREACHABLE", "bettracker could not be reached");
  }
  if (response.status === 401) throw new ApiError(502, "RAMBLE_KEY_REFUSED", "bettracker refused SelfChat's key");
  if (!response.ok) throw new ApiError(502, "RAMBLE_UNAVAILABLE", `bettracker answered ${response.status}`);
  const list = appCore.normalizeRambleList(await response.json().catch(() => null));
  if (!list || list.date !== date) throw new ApiError(502, "RAMBLE_UNAVAILABLE", "bettracker's answer could not be read");
  return json(list);
}

// SC-54: to-do reminders live in the Durable Object that also sends the live updates.
const REMINDER_ACTIONS = ["list", "add", "phone", "forget", "take"];
async function reminderAction(env, request, url, action) {
  const body = await readJson(request, 64 * 1024, "This request");
  if (!body || typeof body !== "object") throw new ApiError(400, "INVALID", "Send a JSON object");
  if (!env.LIVE) throw new ApiError(503, "REMINDERS_UNAVAILABLE", "Reminders are not available here");
  const response = await env.LIVE.get(env.LIVE.idFromName("owner")).fetch(`${url.origin}/reminders/${action}`, { method: "POST", body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new ApiError(400, "INVALID", result.message);
  return json(result);
}

async function serveApp(env, request) {
  if (!env.ASSETS) return html(signedInPage());
  const response = await env.ASSETS.fetch(request);
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-cache");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "no-referrer");
  return new Response(response.body, { status: response.status, headers });
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const method = request.method;

  if (parts[0] !== "api") {
    // SC-26: the phone's share menu posts here; the service worker normally answers it on the
    // device. If it did not (not installed yet), nothing is kept: go back to the app.
    if (method === "POST" && url.pathname === "/share-target") return new Response(null, { status: 303, headers: { location: "/?share=failed", ...NO_STORE } });
    if (method !== "GET" && method !== "HEAD") return new Response(null, { status: 405 });
    const session = await auth.currentSession(env, request);
    return session ? serveApp(env, request) : html(loginPage(), 401);
  }

  const reader = await auth.readerName(env, request);
  if (reader !== null) return readerRoute(request, env, url, parts, reader);

  if (method !== "GET" && method !== "HEAD") checkChangeRequest(request, url);

  if (url.pathname === "/api/login" && method === "POST") {
    if (!auth.passwordConfigured(env)) throw new ApiError(503, "LOGIN_NOT_SET", "No password is set for this SelfChat yet");
    const body = await readJson(request, 4096, "This request");
    const attempt = await auth.beginAttempt(env.DB);
    if (attempt.locked) throw new ApiError(429, "LOCKED_OUT", `Too many wrong passwords. Try again in ${Math.ceil(attempt.retryAfterSeconds / 60)} minutes.`, { retryAfterSeconds: attempt.retryAfterSeconds });
    if (!(await auth.checkPassword(env.OWNER_PASSWORD_HASH, body.password))) throw new ApiError(401, "WRONG_PASSWORD", "Wrong password");
    await auth.markSuccess(env.DB, attempt.id);
    const token = await auth.createSession(env, body.device || "");
    return json({ ok: true }, 200, { "set-cookie": auth.sessionCookie(token) });
  }

  const session = await auth.currentSession(env, request);
  if (!session) return json({ error: { code: "LOGIN_REQUIRED", message: "Sign in first" } }, 401, { "set-cookie": auth.clearCookie() });

  if (url.pathname === "/api/logout" && method === "POST") {
    await auth.endSession(env, request);
    return json({ ok: true }, 200, { "set-cookie": auth.clearCookie() });
  }
  if (url.pathname === "/api/head" && method === "GET") return json(await head(env.DB));
  if (url.pathname === "/api/log" && method === "GET") return logPage(env, url);
  if (url.pathname === "/api/commit" && method === "POST") return commitChange(env, ctx, request);
  if (url.pathname === "/api/usage" && method === "GET") return json(await new D1AttachmentStore(env.DB).usage());
  if (url.pathname === "/api/backups" && method === "GET") return json(await backups(env));
  if (url.pathname === "/api/ramble" && method === "GET") return rambleList(env, url);
  if (url.pathname === "/api/reminders" && method === "GET") return json({ key: env.LIVE ? publicKey(env) : null });
  if (parts[1] === "reminders" && parts.length === 3 && method === "POST" && REMINDER_ACTIONS.includes(parts[2])) return reminderAction(env, request, url, parts[2]);
  if (url.pathname === "/api/live" && method === "GET") {
    if (request.headers.get("upgrade") !== "websocket") throw new ApiError(426, "UPGRADE_REQUIRED", "Open this as a WebSocket");
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin) throw new ApiError(403, "FORBIDDEN", "Unexpected origin");
    return env.LIVE.get(env.LIVE.idFromName("owner")).fetch(request);
  }
  if (parts[1] === "stage" && parts[2]) {
    const stageId = decodeURIComponent(parts[2]);
    try { validateStageId(stageId); } catch (error) { throw invalid(error); }
    if (method === "GET" && parts.length === 3) return json(await stageStatus(env, stageId));
    if (method === "POST" && parts[3] === "part") return stagePart(env, ctx, request, stageId);
    if (method === "POST" && parts[3] === "commit") return stageCommit(env, ctx, request, stageId);
  }
  if (parts[1] === "att") {
    const response = await attachmentRoute(env, request, parts, url);
    if (response) return response;
  }
  return json({ error: { code: "NOT_FOUND", message: "Unknown API route" } }, 404);
}

export async function handle(request, env, ctx) {
  try {
    return await route(request, env, ctx);
  } catch (caught) {
    let error = caught;
    if (!(error instanceof ApiError) && !(error instanceof StorageError)) {
      const message = String(error?.message || error);
      if (/D1_|SQLITE|database|storage/i.test(message)) error = storageFailure(error);
      else return json({ error: { code: "SERVER_ERROR", message: `Server error: ${message.slice(0, 200)}. Nothing was saved.` } }, 500);
    }
    return json({ error: { code: error.code, message: error.message, ...(error.extra || {}) } }, error.status);
  }
}
