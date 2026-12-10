// SC-22b settings, from the SC-22a measurements on the real free plan (prototype/sc22a/README.md)
// and the owner's decisions of 2026-12-10. Aim: every request at 5 ms CPU or less.

export const MAX_RECORD_BYTES = 100 * 1024; // one change (or one staged part) per request; owner's cap
export const LOG_PAGE_BYTES = 256 * 1024; // a log page stops at this many bytes (max 3 ms measured)
export const LOG_PAGE_RECORDS = 2000;
export const CHUNK_BYTES = 256 * 1024; // attachment chunk, one per request (max 3 ms measured)
export const MAX_ATTACHMENT_CHUNKS = 49 * 4; // ~49 MB: what fits the 50 queries per request of a commit with room to spare
export const D1_DATABASE_BYTES = 500 * 1000 * 1000; // D1 free plan, per database
export const SESSION_DAYS = 180; // a device stays signed in this long after its last use
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 10; // per window, for the whole account (one owner)
export const MAX_ID = 200;
