# SC-22a — feasibility prototype (test data only)

A small Cloudflare Worker that does the parts of the SC-22 cloud server that could break the free plan: the checksum-chained log in D1, loading it in pages, attachments, and live updates through a Durable Object. It has no login and is not part of the app. It was deployed once to the owner's free plan on 2026-12-10 with throwaway data for the real-plan check below, then deleted.

No real data is used. The owner's folder was only measured by file size, without being opened (2026-12-09): `log.jsonl` 1.67 MB; 270 attachment files, 10.4 MB in total, the largest 366 KB.

## Run

```powershell
npm install
npm test          # end to end in the local Cloudflare runtime (workerd, local D1/R2/Durable Objects), throwaway data
npm run measure   # Worker-side CPU per request type, estimated on this PC
```

On the real free plan, after the owner creates the account: create the D1 database, put its ID in `wrangler.jsonc`, apply `schema.sql`, run `npx wrangler deploy`, then `node real-plan-check.mjs <url>` and read CPU time in the dashboard. Run on 2026-12-10, together with `real-sweep.mjs`; results below.

## Findings (2026-12-09)

Limits re-checked in Cloudflare's docs: Workers Free 10 ms CPU per request and 100,000 requests/day; D1 Free 10 databases of up to 500 MB each (5 GB per account), 5 million rows read and 100,000 rows written per day, enforced since 2026-09-01; 50 queries per request; 100 KB per SQL statement; 2 MB per row. Durable Objects are on the free plan (SQLite-backed only).

Worker CPU, estimated on this PC (`npm run measure`, worst of 10–30 runs; limit 10 ms):

| Request | Worst | Fits |
|---|---|---|
| Send one message (append to the chain) | 0.2–0.6 ms | yes |
| Load 1,000 log records (0.57 MB) | 6–8 ms | yes |
| Load 500 log records | 2–3 ms | yes |
| One record of up to 300 KB (append / read back) | 3.8 / 1.1 ms | yes |
| One record of 500 KB (append) | 12.5 ms | **no** |
| The owner's import as one 1.7 MB record (append / read back) | 90–105 / 27 ms | **no** |
| Attachment chunk up to 1 MB stored as base64 text (upload / download) | 4.9 / 1.1 ms | yes |
| Attachment chunk 366 KB stored as a D1 BLOB (upload / download) | 150 / 16 ms | **no** |
| Attachment through R2 (bytes stream through, R2 checks the SHA-256) | ~0 ms | yes |

Searching runs on the device, on the loaded log, as it does today, so it costs the Worker nothing. Verifying the whole of a 12,000-record log took 0.9–2.1 s on this PC; the phone should keep its copy and load only new records.

What had to change to fit, now in the prototype:
1. **No record over 256 KB.** The server refuses a bigger append with a clear error and stores nothing. The owner's 1.7 MB import record goes up as 9 records (tested). A big restore must also be sent in parts, so it is no longer one all-or-nothing step (open question for SC-22b).
2. **Attachments in D1 are stored as base64 text in 1 MB chunks**, not as BLOBs: D1 passes BLOBs as JSON lists of numbers, which costs about 30 times more CPU. Each chunk's SHA-256 is checked on upload; a one-chunk file (all of the owner's today) is checked whole on the server. Bigger files are checked whole by the device that downloads them. With 50 queries per request, a D1 attachment can be at most about 49 MB, and base64 makes stored files 33% larger.

Live updates: a WebSocket to one Durable Object (hibernation API, so idle connections cost nothing) reached the other device 20–28 ms after a send, locally. No polling needed.

End-to-end tests (`npm test`, 10/10 pass): a 10x log (12,000 records plus the split import) loads in pages and verifies from the first record; search finds a message; new records match the PC's `store.js` hash byte for byte; a retried send with the same device ID is stored once; 25 parallel sends never fork the chain; attachments round-trip byte for byte through D1 and R2; corrupted and missing chunks are refused; R2 refuses bytes whose SHA-256 does not match; the live update arrives.

Not proven yet:
- **The numbers on Cloudflare's own machines.** These are estimates from this PC; Cloudflare's CPU may be slower. The tightest normal case is a 1,000-record page (8 ms worst); pages of 500 (3 ms) leave room.
- **Whether R2 needs a payment card.** Cloudflare's own docs do not say; a third-party setup guide and a 2025 status incident say a card is asked for when R2 is first enabled. The D1 path works without R2.
- Whether the 10 ms limit also applies to Durable Objects on the free plan (the hub does almost no work, so this matters only if the log moves into a Durable Object).

## Real free plan (2026-12-10, owner's account, throwaway data, deployment deleted afterwards)

Deployed without R2 (R2 is not enabled on the account: "Please enable R2 through the Cloudflare Dashboard", code 10042). CPU per request read from `wrangler tail` (`cpuTime`, whole milliseconds; tail samples under load, so counts are lower than requests sent), summarised with `analyze-tail.mjs`. `real-plan-check.mjs` and `real-sweep.mjs` both ended with no failed requests; no request was stopped for CPU (every outcome "ok"), and every download was byte-identical.

| Request | Samples | p50 | p99 | Max | Within 5 ms? |
|---|---|---|---|---|---|
| Send one message | 1,099 | 2 | 5 | 7 | 99.5% (6 at 6–7 ms) |
| Append 100 / 150 / 200 KB record | 3 / 2 / 4 (+9 import parts) | 4 / 4 / 6 | | 6 / 4 / 12 | no for 200 KB |
| Log page, 1,000 records (includes import parts) | 3 | 2 | | 25 | **no** |
| Log page, 100 / 200 / 500 records | 4 / 3 / 2 | 1 / 1 / 16 | | 16 / 15 / 16 | **no** (a page holding import parts) |
| Log page bounded to 64 / 128 / 256 / 512 KB | 12 / 8 / 7 / 5 | 1 | | 1 / 3 / 3 / 5 | yes |
| Attachment chunk upload 128 / 256 / 512 / 1024 KB | 1 / 1 / 2 / 3 | | | 1 / 2 / 3 / 7 | yes up to 512 KB |
| Attachment chunk download 128 / 256 / 512 / 1024 KB (one chunk per request) | 1 / 3 / 2 / 3 | | | 0 / 3 / 5 / 4 | yes up to 1 MB |
| Whole 3 MB file in one request (3 chunks) | 2 | 24 | | 24 | **no** |
| Live-update hub (Durable Object) | 617 | 0 | | 1 | yes |

Live update over the real internet: 462 ms from the start of the send. A send took about 0.5 s end to end from Brazil (p50 wall time 542 ms; D1 has no South American location).

Changes made to the prototype for these numbers: `/api/log` takes `maxBytes` (a page stops at that many bytes, always at least one record); `GET /api/att/:hash/:idx` returns one chunk.

Recommended settings for SC-22b: log pages bounded to 256 KB (max 3 ms); attachment chunks of 256 KB, one per request (max 3 ms); import and restore parts of at most 100 KB. A single message at the 256 KB cap would take an estimated 8–12 ms (not measured; extrapolated from 200 KB): within the 10 ms limit at most, but above the 5 ms aim (the owner lowered the cap to 100 KB on 2026-12-10; this prototype still uses 256 KB). Ordinary sends sit at 2 ms with rare 6–7 ms spikes that do not depend on size.
