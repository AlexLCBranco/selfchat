// One owner, no sign-up (spec item 3). The password is never stored: the Worker secret
// OWNER_PASSWORD_HASH holds "pbkdf2-sha256$<iterations>$<salt hex>$<hash hex>" made by
// hash-password.mjs. Without that secret every login is refused.
// A signed-in device holds a random session token in an HttpOnly cookie; D1 keeps only its
// SHA-256. Changing the password signs every device out (sessions are tied to the hash).
// Failed logins are limited for the whole account, so guessing is impractical even though the
// iteration count is kept low to fit the free plan's CPU limit.
import { hex, sha256Hex } from "./chain.js";
import { SESSION_DAYS, LOGIN_WINDOW_MS, LOGIN_MAX_FAILURES } from "./limits.js";

export const COOKIE = "__Host-selfchat_session";
export const DEFAULT_ITERATIONS = 5000; // ~2 ms CPU on the PC used for SC-22a; 10,000 took ~4 ms

const encoder = new TextEncoder();
const DAY = 24 * 60 * 60 * 1000;

function fromHex(text) {
  const bytes = new Uint8Array(text.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}

export async function hashPassword(password, { iterations = DEFAULT_ITERATIONS, salt = crypto.getRandomValues(new Uint8Array(16)) } = {}) {
  return `pbkdf2-sha256$${iterations}$${hex(salt)}$${await pbkdf2(password, salt, iterations)}`;
}

function parseHash(stored) {
  const match = /^pbkdf2-sha256\$(\d{1,7})\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(String(stored || "").trim());
  return match ? { iterations: Number(match[1]), salt: fromHex(match[2]), hash: match[3] } : null;
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function checkPassword(stored, password) {
  const parsed = parseHash(stored);
  if (!parsed || typeof password !== "string" || !password || password.length > 1000) return false;
  return sameText(await pbkdf2(password, parsed.salt, parsed.iterations), parsed.hash);
}

export function passwordConfigured(env) {
  return Boolean(parseHash(env.OWNER_PASSWORD_HASH));
}

async function passwordTag(env) {
  return (await sha256Hex(String(env.OWNER_PASSWORD_HASH || "").trim())).slice(0, 32);
}

// Read-only tokens (SC-22c) for the PC copy and the second backup. The Worker secret
// READER_TOKENS is JSON { "<name>": "<SHA-256 of the token>" }; the tokens themselves are kept only
// by the readers. Returns the reader's name, null when no token was sent, false for a wrong one.
export async function readerName(env, request) {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer ([0-9a-f]{64})$/.exec(header.trim());
  if (!match) return false;
  let tokens = {};
  try { tokens = JSON.parse(env.READER_TOKENS || "{}") || {}; } catch (_) {}
  const tokenHash = await sha256Hex(match[1]);
  for (const [name, hash] of Object.entries(tokens)) if (typeof hash === "string" && sameText(tokenHash, hash)) return name;
  return false;
}

export function readCookie(request, name = COOKIE) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

export function sessionCookie(token, maxAgeSeconds = SESSION_DAYS * 24 * 60 * 60) {
  return `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

export const clearCookie = () => sessionCookie("", 0);

// Every attempt is written as a failure before the password is checked, so a burst of guesses
// sent in parallel is counted too. More than LOGIN_MAX_FAILURES failures in the window locks the
// account's login (devices already signed in keep working) until the oldest one ages out.
export async function beginAttempt(db, now = Date.now()) {
  const row = await db.prepare("INSERT INTO login_attempt (at, ok) VALUES (?, 0) RETURNING id").bind(new Date(now).toISOString()).first();
  const since = new Date(now - LOGIN_WINDOW_MS).toISOString();
  const count = await db.prepare("SELECT COUNT(*) AS failures, MIN(at) AS oldest FROM login_attempt WHERE ok = 0 AND at > ?").bind(since).first();
  if (count.failures <= LOGIN_MAX_FAILURES) return { id: row.id, locked: false };
  return { id: row.id, locked: true, retryAfterSeconds: Math.max(1, Math.ceil((Date.parse(count.oldest) + LOGIN_WINDOW_MS - now) / 1000)) };
}

export async function markSuccess(db, id, now = Date.now()) {
  await db.batch([
    db.prepare("UPDATE login_attempt SET ok = 1 WHERE id = ?").bind(id),
    db.prepare("DELETE FROM login_attempt WHERE at < ?").bind(new Date(now - DAY).toISOString())
  ]);
}

export async function createSession(env, label = "", now = Date.now()) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO session (token_hash, pw_tag, label, created_at, last_seen, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(await sha256Hex(token), await passwordTag(env), String(label).slice(0, 100), new Date(now).toISOString(), new Date(now).toISOString(), new Date(now + SESSION_DAYS * DAY).toISOString())
    .run();
  return token;
}

// Returns the session row, or null. Extends a session at most once a day (one write per day).
export async function currentSession(env, request, now = Date.now()) {
  const token = readCookie(request);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare("SELECT token_hash, pw_tag, last_seen, expires_at FROM session WHERE token_hash = ?").bind(tokenHash).first();
  if (!row || Date.parse(row.expires_at) <= now || row.pw_tag !== await passwordTag(env) || !passwordConfigured(env)) return null;
  if (now - Date.parse(row.last_seen) > DAY) {
    await env.DB.prepare("UPDATE session SET last_seen = ?, expires_at = ? WHERE token_hash = ?").bind(new Date(now).toISOString(), new Date(now + SESSION_DAYS * DAY).toISOString(), tokenHash).run();
  }
  return row;
}

export async function endSession(env, request) {
  const token = readCookie(request);
  if (token && /^[0-9a-f]{64}$/.test(token)) await env.DB.prepare("DELETE FROM session WHERE token_hash = ?").bind(await sha256Hex(token)).run();
}
