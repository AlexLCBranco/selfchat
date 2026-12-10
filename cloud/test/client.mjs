// Test client: what a device does, over any fetch-like function (real HTTP or in-process).
import { sha256Hex, verifyLines } from "../src/chain.js";
import { CHUNK_BYTES, STAGE_PART_BYTES } from "../src/limits.js";

export const PASSWORD = "throwaway-test-password-1";

export function makeClient(fetchLike, base) {
  const client = {
    cookie: null,
    async request(url, init = {}) {
      const headers = new Headers(init.headers || {});
      if (client.cookie) headers.set("cookie", client.cookie);
      if (init.method && init.method !== "GET" && !headers.has("x-selfchat")) headers.set("x-selfchat", "1");
      if (init.json !== undefined) {
        headers.set("content-type", "application/json");
        init = { ...init, body: JSON.stringify(init.json) };
      }
      const response = await fetchLike(`${base}${url}`, { ...init, headers });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) {
        const value = setCookie.split(";")[0];
        client.cookie = value.endsWith("=") ? null : value;
      }
      return response;
    },
    async login(password = PASSWORD) {
      return client.request("/api/login", { method: "POST", json: { password, device: "test" } });
    },
    async commit(ops, extra = {}) {
      return client.request("/api/commit", { method: "POST", json: { ops, ...extra } });
    },
    async head() {
      return (await client.request("/api/head")).json();
    },
    async loadAll() {
      let text = "";
      let after = 0;
      let pages = 0;
      let biggestPage = 0;
      for (;;) {
        const response = await client.request(`/api/log?after=${after}`);
        if (response.status !== 200) throw new Error(`log page: ${response.status} ${await response.text()}`);
        const page = await response.text();
        if (!page) break;
        pages += 1;
        biggestPage = Math.max(biggestPage, Buffer.byteLength(page));
        text += page;
        after = JSON.parse(page.slice(page.lastIndexOf("\n", page.length - 2) + 1)).seq;
      }
      const verified = await verifyLines(text);
      return { ...verified, pages, biggestPage };
    },
    // Uploads a file in 256 KB chunks and commits it; returns { hash, size }.
    async upload(bytes) {
      const hash = await sha256Hex(bytes);
      const chunks = [];
      for (let i = 0, idx = 0; i < bytes.length; i += CHUNK_BYTES, idx += 1) {
        const part = bytes.subarray(i, i + CHUNK_BYTES);
        const sha = await sha256Hex(part);
        const response = await client.request(`/api/att/${hash}/${idx}`, { method: "PUT", headers: { "x-chunk-sha256": sha }, body: part });
        if (response.status !== 200) throw new Error(`chunk ${idx}: ${response.status} ${await response.text()}`);
        chunks.push(sha);
      }
      const response = await client.request(`/api/att/${hash}/commit`, { method: "POST", json: { size: bytes.length, chunks } });
      if (response.status !== 200) throw new Error(`commit: ${response.status} ${await response.text()}`);
      return { hash, size: bytes.length };
    },
    async download(hash) {
      const info = await (await client.request(`/api/att/${hash}`)).json();
      const out = new Uint8Array(info.size);
      for (let idx = 0; idx < info.chunks; idx += 1) {
        const chunk = new Uint8Array(await (await client.request(`/api/att/${hash}/${idx}`)).arrayBuffer());
        out.set(chunk, idx * info.chunkSize);
      }
      if (await sha256Hex(out) !== hash) throw new Error("downloaded file does not match its SHA-256");
      return out;
    },
    // Sends ops in staged parts of at most 100 KB. `stopAfter` simulates a cut connection.
    async stage(stageId, ops, { stopAfter = Infinity, label = "import", partBytes } = {}) {
      const parts = splitOps(ops, partBytes);
      const status = await (await client.request(`/api/stage/${stageId}`)).json();
      const stored = new Set(status.parts.map(item => item.part));
      let sent = 0;
      for (let i = 0; i < parts.length; i += 1) {
        if (stored.has(i)) continue; // resume: this part is already stored
        if (sent >= stopAfter) return { parts: parts.length, complete: false };
        const response = await client.request(`/api/stage/${stageId}/part`, { method: "POST", json: { part: i, ops: parts[i], label } });
        if (response.status !== 200) throw new Error(`part ${i}: ${response.status} ${await response.text()}`);
        sent += 1;
      }
      const response = await client.request(`/api/stage/${stageId}/commit`, { method: "POST", json: { parts: parts.length, label } });
      if (response.status !== 200) throw new Error(`stage commit: ${response.status} ${await response.text()}`);
      return { parts: parts.length, complete: true, result: await response.json() };
    }
  };
  return client;
}

// Splits operations into staged parts of at most STAGE_PART_BYTES (well under the 100 KB cap).
export function splitOps(ops, limit = STAGE_PART_BYTES - 1024) {
  const parts = [];
  let current = [];
  let size = 0;
  for (const op of ops) {
    const opSize = Buffer.byteLength(JSON.stringify(op)) + 1;
    if (current.length && size + opSize > limit) { parts.push(current); current = []; size = 0; }
    current.push(op);
    size += opSize;
  }
  if (current.length) parts.push(current);
  return parts;
}

// Synthetic messages (no real data is read).
const WORDS = "the a lebron curry goal match model prompt claude codex tactics transfer rumor season draft note idea fix build deploy test chart pass shot defense coach".split(" ");

export function rngFrom(seed = 1) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function randomText(rng, min = 40, max = 400) {
  const length = min + Math.floor(rng() * (max - min));
  let out = "";
  while (out.length < length) out += `${WORDS[Math.floor(rng() * WORDS.length)]} `;
  return out.trim();
}

let counter = 0;
export function messageOp(rng, { chatId = "unsorted", text = randomText(rng), ...rest } = {}) {
  counter += 1;
  return { op: "put", store: "messages", value: { id: `msg-${Date.now().toString(36)}-${counter}-${Math.floor(rng() * 1e9).toString(36)}`, chatId, text, createdAt: new Date().toISOString(), editedAt: null, ...rest } };
}

export function importOps(rng, count = 1200) {
  const ops = [];
  for (let i = 0; i < 13; i += 1) ops.push({ op: "put", store: "chats", value: { id: `chat-${i}`, name: `Chat ${i}`, emoji: "💬", createdAt: "2026-11-01T00:00:00.000Z" } });
  for (let i = 0; i < count; i += 1) ops.push(messageOp(rng, { chatId: `chat-${i % 13}`, text: randomText(rng, 600, 2000) }));
  return ops;
}

export function randomBytes(size, seed = 1) {
  const rng = rngFrom(seed);
  const out = new Uint8Array(size);
  for (let i = 0; i < size; i += 1) out[i] = Math.floor(rng() * 256);
  return out;
}
