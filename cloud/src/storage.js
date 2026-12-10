// Attachment storage behind one interface (spec item 16), so moving to R2 later is a copy job:
//   putChunk(hash, idx, bytes, chunkSha)  store one chunk after checking its SHA-256
//   commit(hash, size, chunkShas)          verify every chunk is there and matches; then the file exists
//   get(hash) / getChunk(hash, idx)        file info / one chunk's bytes
//   verify(hash)                           re-check the stored metadata of a file
//   list({ after, limit })                 committed files in hash order (for the PC copy, SC-22c)
//   usage()                                bytes stored and whether storage is half full
// For now the only implementation is D1 (owner, 2026-12-10). Chunks are stored as base64 text,
// not BLOBs: D1 passes BLOBs as JSON lists of numbers, about 30 times the CPU (SC-22a).
import { Buffer } from "node:buffer";
import { sha256Hex } from "./chain.js";
import { CHUNK_BYTES, MAX_ATTACHMENT_CHUNKS, D1_DATABASE_BYTES } from "./limits.js";

export class StorageError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const HASH = /^[0-9a-f]{64}$/;

export function checkAddress(hash, idx = 0) {
  if (!HASH.test(hash || "")) throw new StorageError(400, "BAD_ADDRESS", "An attachment is addressed by its SHA-256 (64 lowercase hex characters)");
  if (!Number.isSafeInteger(idx) || idx < 0 || idx >= MAX_ATTACHMENT_CHUNKS) throw new StorageError(400, "BAD_ADDRESS", "Chunk number out of range");
}

export class D1AttachmentStore {
  constructor(db) {
    this.db = db;
  }

  async putChunk(hash, idx, bytes, chunkSha) {
    checkAddress(hash, idx);
    if (bytes.length === 0) throw new StorageError(400, "EMPTY_CHUNK", "A chunk cannot be empty");
    if (bytes.length > CHUNK_BYTES) throw new StorageError(413, "CHUNK_TOO_LARGE", `A chunk is at most ${CHUNK_BYTES} bytes`);
    const actual = await sha256Hex(bytes);
    if (actual !== chunkSha) throw new StorageError(422, "CHUNK_CHECKSUM", "The chunk does not match its SHA-256; nothing was stored");
    const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString("base64");
    await this.db.prepare("INSERT OR IGNORE INTO att_chunk (hash, idx, sha256, size, data) VALUES (?, ?, ?, ?, ?)").bind(hash, idx, actual, bytes.length, data).run();
    const stored = await this.db.prepare("SELECT sha256, size FROM att_chunk WHERE hash = ? AND idx = ?").bind(hash, idx).first();
    if (!stored || stored.sha256 !== actual || stored.size !== bytes.length) throw new StorageError(409, "CHUNK_CONFLICT", "A different chunk is already stored at this place");
    return { idx, sha256: actual, size: bytes.length };
  }

  async commit(hash, size, chunkShas) {
    checkAddress(hash);
    if (!Number.isSafeInteger(size) || size < 1 || !Array.isArray(chunkShas) || chunkShas.length !== Math.ceil(size / CHUNK_BYTES) || chunkShas.length > MAX_ATTACHMENT_CHUNKS) {
      throw new StorageError(400, "BAD_COMMIT", `A file of ${size} bytes has ${Math.ceil(size / CHUNK_BYTES)} chunks of ${CHUNK_BYTES} bytes`);
    }
    const existing = await this.get(hash);
    if (existing) {
      if (existing.size !== size) throw new StorageError(409, "FILE_CONFLICT", "This file is already stored with a different size");
      return existing;
    }
    const rows = (await this.db.prepare("SELECT idx, sha256, size FROM att_chunk WHERE hash = ? ORDER BY idx").bind(hash).all()).results;
    const missing = [];
    chunkShas.forEach((sha, i) => {
      const row = rows.find(r => r.idx === i);
      const expectedSize = i < chunkShas.length - 1 ? CHUNK_BYTES : size - CHUNK_BYTES * (chunkShas.length - 1);
      if (!row || row.sha256 !== sha || row.size !== expectedSize) missing.push(i);
    });
    if (missing.length || rows.length !== chunkShas.length) throw new StorageError(422, "FILE_INCOMPLETE", `Chunks missing or not matching: ${missing.slice(0, 10).join(", ") || "extra chunks stored"}`);
    // A one-chunk file's chunk hash is the file hash, so it is fully verified here. A bigger file
    // is verified whole by the device that downloads it (no request may hash all of it: CPU limit).
    if (rows.length === 1 && rows[0].sha256 !== hash) throw new StorageError(422, "FILE_CHECKSUM", "The file does not match its SHA-256; it was not stored");
    await this.db.prepare("INSERT OR IGNORE INTO att (hash, size, chunks, chunk_shas, created_at) VALUES (?, ?, ?, ?, ?)").bind(hash, size, rows.length, JSON.stringify(chunkShas), new Date().toISOString()).run();
    return this.get(hash);
  }

  async get(hash) {
    checkAddress(hash);
    const row = await this.db.prepare("SELECT hash, size, chunks, chunk_shas FROM att WHERE hash = ?").bind(hash).first();
    return row ? { hash: row.hash, size: row.size, chunks: row.chunks, chunkSize: CHUNK_BYTES, chunkShas: JSON.parse(row.chunk_shas) } : null;
  }

  async getChunk(hash, idx) {
    checkAddress(hash, idx);
    const file = await this.db.prepare("SELECT chunks FROM att WHERE hash = ?").bind(hash).first();
    if (!file || idx >= file.chunks) return null; // chunks of an uncommitted upload are not served
    const row = await this.db.prepare("SELECT data FROM att_chunk WHERE hash = ? AND idx = ?").bind(hash, idx).first();
    if (!row) throw new StorageError(500, "CHUNK_LOST", `Chunk ${idx} of a stored file is missing`);
    return new Uint8Array(Buffer.from(row.data, "base64"));
  }

  async verify(hash) {
    const file = await this.get(hash);
    if (!file) return { ok: false, reason: "not stored" };
    const rows = (await this.db.prepare("SELECT idx, sha256, size FROM att_chunk WHERE hash = ? ORDER BY idx").bind(hash).all()).results;
    const total = rows.reduce((sum, row) => sum + row.size, 0);
    const ok = rows.length === file.chunks && total === file.size && rows.every((row, i) => row.idx === i && row.sha256 === file.chunkShas[i]);
    return ok ? { ok: true } : { ok: false, reason: "chunks do not match the stored file" };
  }

  async list({ after = "", limit = 500 } = {}) {
    const rows = (await this.db.prepare("SELECT hash, size, chunks FROM att WHERE hash > ? ORDER BY hash LIMIT ?").bind(after, Math.min(Math.max(1, limit), 1000)).all()).results;
    return rows.map(row => ({ hash: row.hash, size: row.size, chunks: row.chunks }));
  }

  async usage() {
    const row = await this.db.prepare("SELECT COUNT(*) AS files, COALESCE(SUM(size), 0) AS bytes FROM att").first();
    const result = await this.db.prepare("SELECT 1").run();
    const databaseBytes = Number(result?.meta?.size_after) || null;
    return {
      attachmentFiles: row.files,
      attachmentBytes: row.bytes,
      databaseBytes,
      databaseLimitBytes: D1_DATABASE_BYTES,
      // base64 makes stored files about a third larger; the database size is what counts.
      halfFull: databaseBytes !== null ? databaseBytes >= D1_DATABASE_BYTES / 2 : row.bytes * 4 / 3 >= D1_DATABASE_BYTES / 2
    };
  }
}
