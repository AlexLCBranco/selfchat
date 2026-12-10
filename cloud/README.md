# SelfChat cloud server (SC-22b)

The cloud server from the SC-22 spec (`FEATURE_BACKLOG.md`): a Cloudflare Worker that is the only writer of SelfChat's checksum-chained log (D1), stores attachments (D1, base64 text in 256 KB chunks), sends live updates (one Durable Object), and serves nothing without a login. **Not deployed, and the app does not use it yet.** Tested only with throwaway data, on this PC. Switch-over is SC-22c.

## Run the tests

```powershell
npm install
npm test
```

- `test/server.test.mjs` (22 tests) runs the request handler in Node over a D1 stand-in (Node's built-in SQLite), so faults can be injected: a write failing half-way through, the daily cap.
- `test/e2e.test.mjs` (8 tests) runs in the local Cloudflare runtime (`wrangler dev`: workerd, local D1, the Durable Object), in a temp folder deleted afterwards, and kills the runtime in the middle of saves.

## Settings (from SC-22a, `prototype/sc22a/README.md`)

| | |
|---|---|
| One change, or one staged part | at most 100 KB (owner, 2026-12-10); bigger is refused with `RECORD_TOO_LARGE` and nothing is stored |
| Log page | at most 256 KB (always at least one record) |
| Attachment chunk | 256 KB, one per request; at most ~49 MB per file |
| Session | 180 days after last use; HttpOnly, Secure cookie; only the token's SHA-256 is stored |
| Wrong passwords | 10 per 15 minutes for the whole account, then login is locked (signed-in devices keep working) |
| Password hash | PBKDF2-SHA-256, 5,000 iterations (~2 ms CPU here; 10,000 took ~4 ms). Low because of the 10 ms CPU limit; the lockout is what stops guessing |

## API

Listed at the top of `src/app.js`. Every route needs a session except `/api/login`; every change also needs the header `x-selfchat: 1` and, when the browser sends one, a same-site `Origin`. No route changes or removes a stored record.

- **Sends** (`POST /api/commit`) take the PC's operations (`store-core.js` validates them) plus an optional change ID made on the device. A retry with the same ID returns the stored record; the same ID with other content is refused. The answer is the stored log line, which hashes exactly like `store.js`.
- **Big changes** (imports, restores over 100 KB) go in staged parts: `POST /api/stage/:id/part` stores one part as a log record `{ op: "staged", stage, part, ops }` that has no effect; `POST /api/stage/:id/commit` appends `{ op: "stageCommit", stage, parts, partSeqs }`, which makes them all take effect at once. `GET /api/stage/:id` lists the stored parts so a cut-off upload resumes. Replay rule: `src/ops.js` (`applyRecord`).
- **Attachments**: `PUT /api/att/:hash/:idx` (with `x-chunk-sha256`), then `POST /api/att/:hash/commit`; the file exists only once every chunk is stored and matches. A one-chunk file is checked whole on the server; a bigger one is checked whole by the device that downloads it. A record may name an attachment only once its file exists, and a message may point only at an attachment record that is in effect. All access goes through `src/storage.js` (one interface; D1 is the only implementation, so moving to R2 later is a copy job).
- **Errors** from D1 (including a daily free-plan cap) come back as 503 with "Nothing was saved": every write is one D1 transaction.

## Set up for real (SC-22c, needs the owner's approval; not done)

1. `npx wrangler d1 create selfchat`, and put the ID in `wrangler.jsonc`.
2. `npx wrangler d1 migrations apply selfchat --remote`
3. `npm run hash-password` (the owner types the password; it is never written down), then `npx wrangler secret put OWNER_PASSWORD_HASH` and paste the result.
4. `npx wrangler deploy`

## Not covered here

- CPU on Cloudflare's own machines for the new parts (login, reference checks, staged commits): not deployed, so not measured. SC-22a measured the same kinds of requests at 3 ms or less.
- The app (SC-22c): serving it from here, clock-then-tick sends, the close-tab warning, the PC copy, store-core.js learning the staged operations, removing Empty Trash.
- The phone (SC-22d): offline queue, offline reading, install.
