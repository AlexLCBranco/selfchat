"use strict";
// The PC copy of the cloud log (SC-22, spec item 7). A pull reads the cloud with a read-only
// token, appends the new log lines verbatim (store.appendVerbatim checks the chain), downloads
// every attachment file the copy lacks (each chunk and the whole file are checked against
// their SHA-256 before anything is written), then tells the cloud how far it has stored.
// The copy only grows: if the cloud's log is shorter than the copy's, or differs from it, the
// pull changes nothing and returns a warning.

const crypto = require("crypto");

const REQUEST_TIMEOUT_MS = 60 * 1000;

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function cleanBase(url) {
  const parsed = new URL(url);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) throw new Error("The cloud address must start with https://");
  return parsed.origin;
}

// Reads { url, token } for a copy: the copy folder's cloud-copy.json, else the given values.
function validConfig(value) {
  if (!value || typeof value.url !== "string" || typeof value.token !== "string") return null;
  if (!/^[0-9a-f]{64}$/.test(value.token.trim())) throw new Error("The read-only token must be 64 hex characters");
  return { url: cleanBase(value.url.trim()), token: value.token.trim() };
}

function pageLines(page) {
  return page.replace(/\n$/, "").split("\n");
}

// A dropped connection or a timeout ends the pull (the next one continues); anything else that
// goes wrong with one file is reported for that file and the pull moves on.
function isNetworkError(error) {
  return ["TypeError", "TimeoutError", "AbortError"].includes(error?.name);
}

async function pullOnce({ url, token, store, fetchImpl = globalThis.fetch, now = () => new Date() }) {
  const at = now().toISOString();
  const base = cleanBase(url);
  const startSeq = store.seq;
  const result = { ok: false, at, seq: store.seq, newRecords: 0, newFiles: 0, warning: null, error: null, fileErrors: [], missingFiles: [], synced: false };

  async function call(route, init = {}) {
    const response = await fetchImpl(`${base}${route}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, ...(init.headers || {}) },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    if (!response.ok) {
      let detail = "";
      try { detail = (await response.json())?.error?.message || ""; } catch (_) {}
      const error = new Error(`The cloud answered ${response.status} for ${route.split("?")[0]}${detail ? `: ${detail}` : ""}`);
      error.status = response.status;
      throw error;
    }
    return response;
  }

  try {
    const head = await (await call("/api/head")).json();
    if (!Number.isSafeInteger(head?.seq) || typeof head.hash !== "string") throw new Error("The cloud's newest record could not be read");
    if (head.seq < store.seq) {
      result.warning = `The cloud log has ${head.seq} records but this copy has ${store.seq}. The copy was kept as it is and nothing was changed.`;
      return result;
    }
    if (store.seq > 0) {
      let cloudHash = head.seq === store.seq ? head.hash : null;
      if (cloudHash === null) {
        const page = await (await call(`/api/log?after=${store.seq - 1}&limit=1`)).text();
        const first = page ? JSON.parse(page.split("\n")[0]) : null;
        cloudHash = first?.seq === store.seq ? first.hash : null;
      }
      if (cloudHash !== store.lastHash) {
        result.warning = `The cloud's record ${store.seq} differs from this copy's. The copy was kept as it is and nothing was changed.`;
        return result;
      }
    }

    // New records, page by page. Each page is written and flushed before the next is fetched,
    // so a pull cut off midway leaves a valid prefix that the next pull continues.
    for (;;) {
      const page = await (await call(`/api/log?after=${store.seq}`)).text();
      if (!page) break;
      const appended = store.appendVerbatim(pageLines(page));
      if (!appended.length) break;
      result.newRecords += appended.length;
      result.seq = store.seq;
    }

    // Attachment files the copy does not have yet.
    let after = "";
    for (;;) {
      const { files } = await (await call(`/api/att?after=${after}&limit=500`)).json();
      if (!Array.isArray(files) || !files.length) break;
      for (const file of files) {
        if (store.hasAttachmentFile(file.hash, file.size)) continue;
        try {
          const buffer = await downloadFile(call, file.hash);
          store.storeAttachmentFile(file.hash, buffer);
          result.newFiles += 1;
        } catch (error) {
          if (isNetworkError(error)) throw error;
          result.fileErrors.push({ hash: file.hash, message: error.message });
        }
      }
      after = files[files.length - 1].hash;
    }

    result.missingFiles = store.missingAttachmentFiles();
    result.seq = store.seq;
    if (result.fileErrors.length) {
      result.error = `${result.fileErrors.length} attachment file(s) could not be stored: ${result.fileErrors[0].message}`;
      return result;
    }
    await call("/api/reader/synced", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seq: store.seq, hash: store.lastHash }) });
    result.synced = true;
    result.ok = true;
    return result;
  } catch (error) {
    result.error = error.message || String(error);
    result.seq = store.seq;
    result.newRecords = store.seq - startSeq;
    result.missingFiles = store.missingAttachmentFiles();
    return result;
  }
}

// Downloads one file chunk by chunk, checking each chunk and then the whole file.
async function downloadFile(call, hash) {
  const info = await (await call(`/api/att/${hash}`)).json();
  if (info?.hash !== hash || !Number.isSafeInteger(info.size) || !Number.isSafeInteger(info.chunks) || !Array.isArray(info.chunkShas) || info.chunkShas.length !== info.chunks) {
    throw new Error(`Attachment file ${hash}: the cloud's description of it is invalid`);
  }
  const parts = [];
  let total = 0;
  for (let idx = 0; idx < info.chunks; idx += 1) {
    const chunk = Buffer.from(await (await call(`/api/att/${hash}/${idx}`)).arrayBuffer());
    if (sha256(chunk) !== info.chunkShas[idx]) throw new Error(`Attachment file ${hash}: chunk ${idx} does not match its SHA-256; the file was not written`);
    parts.push(chunk);
    total += chunk.length;
  }
  const buffer = Buffer.concat(parts, total);
  if (buffer.length !== info.size) throw new Error(`Attachment file ${hash}: ${buffer.length} bytes received, ${info.size} expected; the file was not written`);
  if (sha256(buffer) !== hash) throw new Error(`Attachment file ${hash} does not match its SHA-256; the file was not written`);
  return buffer;
}

module.exports = { pullOnce, validConfig, cleanBase, downloadFile };
