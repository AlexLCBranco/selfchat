# SelfChat handoff

Implementation-continuity record. Keep the states **Implemented**, **Tested**, **Committed**, **Pushed**, **Deployed** separate. Earlier history (v0.9.2–v2.10.0, IndexedDB and SC-20 sync) is in git history of this file (`e80931f`).

## Current state (2026-12-07)

- `main` holds **v3.2.0** (SC-18 sections and SC-25 shortcuts on top of v3.1.1): the disk-backed storage rebuild from `REBUILD_SPEC.md` (SC-23, v3.0.0) plus the responsive layout (SC-24, v3.1.0). `storage-rebuild` was merged into `main` on 2026-12-07 and `main` is the only line. `https://selfchat-home.vercel.app` is untouched and not updated by pushes; on 2026-12-07 it showed v2.9.0.
- Owner decisions (2026-11-24): leave the hosted site as-is for now; drop sync; data folder `Documents\SelfChat Data`; backup folder `Documents\SelfChat Backups`; Delete permanently = hide only (text stays in the log); backups at start + hourly if changed; retention newest per day for 30 days + newest 5 today; version 3.0.0.
- The interface was ported, not rewritten. Storage-related text changed: data status panel (data folder, integrity, message count, last backup), "Saved on this PC", Settings copy, backup-folder dialog (path entry replaces the browser folder picker), Delete-permanently wording, recovery-preview wording, error/loading screen replacing the single-tab screen. The pairing dialog and sync section were removed.
- Sending: the text stays in the composer until the server acknowledges the save, then the message appears (previously optimistic).

## SC-22a feasibility prototype (2026-12-09, app unchanged at v3.2.0)

- **Implemented:** `prototype/sc22a/` with its own `package.json` (wrangler 4.172.1). `src/core.js` builds records with the same hash as `store.js`; `src/worker.js` has append (device ID dedupe, seq primary key against races, 256 KB cap), paged log load, D1 attachment chunks as base64 text, an R2 variant, and a `LiveHub` Durable Object for WebSocket live updates. Not part of the app; no login; never deployed.
- **No real data used.** The owner's data folder was measured by file size only (log 1.67 MB; 270 attachments, 10.4 MB, largest 366 KB).
- **Tested:** `npm test` in `prototype/sc22a` 10/10 (local workerd via `wrangler dev`, throwaway temp folder, deleted after); `npm run measure` (CPU estimates on this PC). Results and the list of what is not proven are in `prototype/sc22a/README.md`.
- **Findings that change the SC-22 design** (owner to accept): records capped at 256 KB, so migration splits the import record and large restores are no longer one step; D1 attachments as base64 text. R2 card requirement unconfirmed.
- **Real free plan (2026-12-10):** the owner signed wrangler in (OAuth). Deployed with throwaway data and without R2 (not enabled, code 10042); ran `real-plan-check.mjs` and `real-sweep.mjs` (no failed requests); real CPU read from `wrangler tail` with `analyze-tail.mjs`. Results and recommended settings are in the README. Then deleted the Worker (URL 404, API code 10007) and the D1 database (`d1 list` shows none). Side effect: wrangler registered the account's workers.dev subdomain as `selfchat-sc22a-prototype` on first deploy; it remains (Workers > Settings in the dashboard to change it).
- Test-harness notes: local D1 enforces the 100 KB SQL statement limit; on Windows, killing `wrangler dev` leaves `workerd` running unless the process tree is killed (`taskkill /T`).

## SC-22b cloud server, storage and login (2026-12-10, app unchanged at v3.2.0)

- **Owner decisions recorded first** (`DECISIONS.md`, spec): attachments in D1 only, R2 unused, R2 card check dropped; new messages show at once with a clock and get a tick when stored, desktop and phone, with a warning when a tab closes while a clock is showing (built in SC-22c/SC-22d, not here).
- **Implemented:** `cloud/` (own `package.json`, wrangler 4.172.1): `src/app.js` (routes, single write path `appendRecord`), `src/auth.js` (login, sessions, lockout), `src/storage.js` (attachment interface, D1 implementation), `src/ops.js` (validation via `store-core.js`; staged-change replay), `src/chain.js`, `src/pages.js` (dark sign-in page), `src/index.js` (entry + `LiveHub` Durable Object), `migrations/0001_init.sql`, `hash-password.mjs`. Settings from SC-22a: 100 KB records/parts, 256 KB log pages, 256 KB chunks one per request.
- **Tested:** `cd cloud; npm test` 30/30 (22 in-process over a Node-SQLite D1 stand-in with fault injection; 8 end-to-end in local workerd, including killing it mid-save: all confirmed sends survived, chain verified, retries stored each once). Root `npm test` 104/104 and the `node --check` list, unchanged app. `npm audit` in `cloud/`: 0 vulnerabilities. No `workerd` left running.
- **Not deployed;** no Cloudflare resources were created; no real data was read. Steps for a real deploy are in `cloud/README.md` and need the owner's approval (SC-22c).
- **Not measured:** CPU of login, reference checks and stage commits on Cloudflare's machines (PBKDF2 at 5,000 iterations ~2 ms on this PC).
- **Next (SC-22c, owner's go needed):** serve the app from the Worker (gated by the session); teach `store-core.js` the `staged`/`stageCommit` ops; switch the app's client to the cloud API with clock-then-tick and the close-tab warning; PC copy, second backup, migration verified message by message, switch-over with the owner's approval.

## SC-22c switch-over (2026-12-10, done, v3.3.0 on `main`)

- **Owner said yes.** PC server (pid from the old Startup shortcut) stopped; PC log frozen at 3,786 records. Catch-up upload run by the owner in a terminal (password typed there, never stored): 3,786 records replayed, 1 new file, cloud head 3,804. Verify: RESULT: MATCH (2,088/2,088 messages, 14 chats, 1 Trash, 275/275 files, 297 messages with attachments, 19 missing on the PC too).
- `sc22c` merged into `main` (fast-forward). `AGENTS.md`/`README.md` invariants updated (cloud source of truth, one owner login, desktop and phone). `Start SelfChat.cmd` starts `server.js --copy` and opens the cloud address.
- Startup shortcut `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\SelfChat server.lnk` now runs `node server.js --copy` in the main folder (changed from the owner's own PowerShell, outside the desktop app's file virtualization).
- `Documents\SelfChat Data` is untouched apart from what its own server wrote before it was stopped (its `.lock` from that server remains). Never run `node server.js` without `--copy` on it.
- **Old Vercel site compared with the cloud (2026-12-10), not retired.** Its data is in Chrome's IndexedDB at `selfchat-home.vercel.app` (`selfchat-unified-v1`: 13 chats, 1,203 messages, 162 attachments, 1 Trash item), read from the site's manifest page so the old app did not start. All 1,203 messages match the cloud field for field (per-chat and per-day fingerprints); chats, the Trash item and every older store (`selfchat-images-v1`, `selfchat-data-v1` in localStorage, snapshots, legacy backups) are covered. **Only there:** 4 pictures (attachment ids `1cdee21a`, `2e136bfc`, `2e25b6e5`, `8a0a6d52`) of 4 messages deleted on the old site on 2026-11-24 19:51 UTC (nba "NOPE", nba "5 assists for castle in the quarter…", two soccer pictures without caption), plus those messages' records in its operation log. The 19 known missing pictures are missing there too. Owner's rule: retire only if nothing is only there, so it stays until the owner decides about these 4.
- **Checks asked by the owner (2026-12-10):** login lockout is 10 wrong passwords per 15 minutes for the account (`cloud/src/limits.js`, `auth.beginAttempt`, 429 `LOCKED_OUT`; tested in `cloud/test/server.test.mjs`). No token or password value is in any branch's history (searched all refs and the backup repo for the PC token; only scratchpad paths ever held the temp password and GitHub token). The 19 missing pictures: 15 nba, 3 ai, 1 soccer.
- `AGENTS.md`: production is the Worker; standing permission covers code deploys only (not migrations, data-changing scripts or secrets).
- Worktree `SelfChat-sc22c` removed (its `node_modules` junctions unlinked first); branch `sc22c` kept at `631a6fa`. Scratchpad temp files deleted.
- **Vercel site retired (2026-12-10, owner's yes, without those 4 pictures):** project `swift-oxygen-23pz0zc` deleted with `vercel project rm`; local `.vercel/` removed.
- **Next:** SC-22d (phone).

## SC-22c migration, PC copy, second backup (2026-12-10, branch `sc22c`, v3.3.0)

- **Owner decisions recorded first** in `DECISIONS.md` and the spec (stop gate, address `selfchat.alexlcb.workers.dev`, GitHub second backup, PC copy in a new folder, switch-over only on the owner's yes).
- **Stop gate (real free plan, throwaway Worker `selfchat-gate` + D1 `selfchat-gate`, both deleted; URL 404, `d1 list` empty):** logins max 6 ms; ~96 KB staged parts up to 20 ms, so parts are now 20 KB (max 7 ms over 3 runs); one 17 ms cold-start on a tiny send. Tools: `cloud/scripts/gate-check.mjs`, `analyze-tail.mjs`.
- **Implemented:** cloud: read-only tokens, `/api/reader/synced`, `/api/backups`, app served from `public/` behind the login (`npm run copy-app`), `preview_urls: false`, migration `0002_readers.sql` (`reader_status`, `stage_missing`, `att_missing`). PC: `store-core.js` `validateRecordOps`/`recordEffect` (staged parts), `store.js` replay + `appendVerbatim` + read-only mode, `pc-copy.js`, `server.js --copy` (folder `Documents\SelfChat Cloud Copy`, refuses writes with `READ_ONLY`). App: `cloud-client.js`; `app.js` cloud mode (`<html data-backend="cloud">`): reads and verifies the log, live updates over WebSocket, clock-then-tick text sends with `send:<id>` change IDs, close-tab warning, refusal back to the composer (too long offers a file), shorter-log guard (localStorage head), backup age warning (PC copy 7 days, second backup 1 day), cloud export/import/recovery, sign out; Empty Trash and Delete permanently removed everywhere. Second backup: `backup-repo/` (job, workflow, README). Migration: `cloud/scripts/migrate.mjs`.
- **Tested:** root `npm test` 112/112 (incl. `tests/pc-copy.test.js` 8; e2e parity test now asserts no erase action); `cloud npm test` 48/48 (incl. `sc22c.test.mjs` 4, `backup-job.test.mjs` 6, `app-cloud.test.mjs` 8 with Playwright in local workerd); `node --check` list + `cloud-client.js`, `pc-copy.js`; `npm audit` in `cloud/`: 0. Migration dry run in local workerd with a temp copy of the owner's folder: RESULT: MATCH (2,077 messages, 14 chats, 1 Trash item, 272/272 files byte-identical; 294 messages point at attachments, 19 of them missing since the Nov 30 import, missing on the PC too); a re-run added nothing; the app showed the data with no errors. Temp copy deleted.
- **Deployed and migrated (2026-12-10):** D1 `selfchat` (enam, id in `cloud/wrangler.jsonc`), migrations 0001+0002 applied, Worker `selfchat` at `https://selfchat.alexlcb.workers.dev` (/ and /api/head give 401 without login). Secrets `READER_TOKENS` (pc-copy, github-backup) and a temporary `OWNER_PASSWORD_HASH` (temp password in the session scratchpad only). The first upload read 3,672 PC records; the owner kept using the PC, so verify found 7 newer messages missing; a re-run (3,761 records, 2 new files) then gave **RESULT: MATCH**: 2,085/2,085 messages, 14/14 chats, 1/1 Trash, 0 custom stickers, drafts/settings/deleted ids equal, 278 attachment records, 274/274 files SHA-256 verified, 296 messages point at attachments, 19 with no file (missing on the PC too, Nov 5–8 import). Cloud head 3,779. CPU (wrangler tail, 8,994 requests): one commit at 33 ms (cold start, served), everything else 6 ms or less. Headless app: 14 chats, v3.3.0, only the sign-in 401.
- **PC copy:** `Documents\SelfChat Cloud Copy\cloud-copy.json` written; one run of `SELFCHAT_PORT=47899 node server.js --copy`: readOnly, copy.ok, seq 3,779, 274 files, 0 missing, verified backup in `Documents\SelfChat Cloud Copy Backups`; stopped afterwards. Not started at sign-in (Startup shortcut unchanged).
- **Second backup:** private repo `AlexLCBranco/selfchat-backup`, secrets `SELFCHAT_URL`, `SELFCHAT_BACKUP_TOKEN`. First run (manual) succeeded in 63 s (copy step 49 s), commit "SelfChat backup 3779 …", 274 files, 0 missing. Over 1 minute, so per the owner the schedule is now every 3 hours (`23 */3 * * *`). `/api/backups` lists `github-backup` and `pc-copy` at 3,779.
- **Owner's password set (2026-12-10)** with `npm run hash-password` (now shows a dot per character) and `wrangler secret put`; the temporary password is refused (401) and its scratchpad file and the token files are deleted.
- **Not done yet:** final catch-up upload + verify just before switch-over if the PC was used since, switch-over (owner's yes), merge to `main`, AGENTS/README invariants (at switch-over). Phone (SC-22d) not started.
- **Notes:** `main` still runs v3.2.0 on this PC; the worktree `..\SelfChat-sc22c` holds the branch. On Windows, kill `wrangler dev` with `taskkill /T` or `workerd` stays.

## SC-24 responsive layout (v3.1.0, 2026-12-07)

- **Implemented:** `styles.css` (fluid columns, breakpoints at 999px for split view, 699px for one pane, 479px for small extras), `index.html` (`#backToChatsButton`), `app.js` (`showConversationPane` / `showChatListPane`; the `chat-list-open` class on `.app` only matters under 700px).
- The conversation is the default pane in a narrow window, so load, resize and the fast send loop behave as in a wide window. The hidden pane uses `visibility: hidden` in the same grid cell, not `display: none`, so the chat keeps its scroll position.
- Bubble widths come from `--bubble-max` on `.message`; code blocks and file cards set a `min-width` on the bubble relative to it instead of fixed `vw` minimums.
- Ctrl+K shows the chat list and focuses the filter; Escape there returns to the conversation. The chat notes button hides under 480px (still in Chat options). The keyboard hint line hides under 700px.
- **Tested:** `npm test` 96/96 (5 new in `tests/layout.test.js`, which fail on v3.0.0), the `node --check` list, and screenshots at 360–1400px from a throwaway data folder.
- **Not automated:** how it feels while dragging the window edge. Dragging a selection onto a sidebar chat is not possible in one-pane mode; Move from the menu still works.
- **Deployed:** not applicable (local app). The server on this PC serves this folder, so a page reload shows v3.1.0.

## SC-18 sections and SC-25 shortcuts (v3.2.0, 2026-12-07)

- **SC-18 implemented:** `app-core.js` (`chatSections`, `addSection`, `renameSection`, `removeSection`, `sectionTimeBefore`, `buildTimeline`, `messagesBelowSection`, `sectionCopyText`); `app.js` (`refreshDayDividers` now places date separators and section dividers after the message elements are rendered; `changeSections` saves; entry points: Chat options → "Add section divider at end", message menu → "Add section above", the divider's own buttons); `index.html` (`#sectionDialog`); `styles.css` (`.section-divider`).
- A new divider is unnamed and needs no dialog, so it costs one click. Copy uses the same plain text as copying selected messages.
- **SC-25 implemented:** `#shortcutsDialog`, Settings → Keyboard shortcuts, `?` when not typing; Alt+P and Alt+1–9 in the document `keydown` handler in `app.js`; the hint line under the composer.
- **Tested:** `tests/sections-shortcuts.test.js` (4 end-to-end tests, including every listed shortcut) and 2 unit tests in `tests/app-core.test.js`.
- **Not automated, and why:** whether Chrome passes Ctrl+1–9 to a page in a normal tab. Playwright and browser-extension key presses go straight to the page and skip the browser's own shortcuts. One owner check is listed in `FEATURE_BACKLOG.md`.
- **Next approved item:** SC-22 (mobile) only, and it needs a new design from the owner before work starts. SC-21 (Windows install) was dropped by the owner on 2026-12-07; see `DECISIONS.md`.

## Fix: inline edit lost when another change arrives (v3.1.1, 2026-12-07)

- **Cause:** `commitChanges` and `scheduleRemoteRender` run `state = normalizeState(state)`, which deep-copies every record. `startInlineMessageEdit` kept the message object from when the box opened, so after any other save it edited a discarded copy: no operation was sent, but the screen was updated. Present since v3.0.0.
- **Fix:** the submit handler looks the message up by id in the current `state`. Rule for new code: never keep a record object across an `await` or a user pause; keep its id.
- **Test:** `an edit left open while another change arrives is still saved` in `tests/e2e.test.js` (fails on v3.1.0).
- Also on 2026-12-07 the test suite was made stable under parallel runs (own port block per test process, waits on conditions instead of fixed times); 20 consecutive full runs passed.

## Delivery state

- **Implemented:** yes, on `main` (`storage-rebuild` was merged into it on 2026-12-07; `main` is the only line).
- **Tested:** yes, `npm test` (unit, integration, crash, import, backup, Playwright end-to-end) and the `node --check` list in `AGENTS.md`, on 2026-11-24 and again on 2026-12-07. See `BUILT.md` and the final report for counts.
- **Committed / Pushed:** see git; `main` is pushed to `origin/main`.
- **Deployed:** no, and not deployable to Vercel as-is: the app needs the local server.

## Not yet done / next steps

1. Done 2026-11-30: trial import, then real import of `selfchat-backup-2026-11-30.json` into `Documents\SelfChat Data`, both `RESULT: MATCH` (13 chats, 1203 messages, 158 attachments, 1 Trash item). 19 image messages (Nov 5–8) reference pictures that were already absent from the backup; the messages are kept and show "Image unavailable". The server then opened the folder (integrity passed, 159 records), served every chat with no browser errors, and wrote the first verified backup to `Documents\SelfChat Backups`.
2. Done 2026-12-07: `storage-rebuild` merged into `main`. Still open: whether to retire the hosted site (needs explicit approval; changing Vercel settings is not covered by standing authorization).
3. Done 2026-11-30 (owner approved): the server starts at Windows sign-in from a hidden Startup shortcut, `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\SelfChat server.lnk` (powershell → `node server.js` in this folder, hidden). Tested by restarting the server through it: integrity passed, 1204 messages. The owner uses `http://127.0.0.1:47832` in a normal Chrome tab alongside their other tabs, not as a standalone app window (changed 2026-12-01: the separate window was inconvenient). If Chrome has it installed as an app, turn off "Open as window" in `chrome://apps` or uninstall it. To undo, delete the shortcut or disable it in Task Manager → Startup apps.
4. The old browser data in IndexedDB at `http://127.0.0.1:47832` is not read or changed by v3.0.0; it stays as a fallback until the owner decides otherwise.

## Known limits

- Power-loss durability relies on `fsync` (Windows `FlushFileBuffers`); process kills are tested automatically, power cuts cannot be.
- Recovery points and startup replay read the whole log; fine for years of personal use, but a snapshot could be added later if startup gets slow (the spec allows one, rebuildable from the log).
- `npm test` needs Playwright's Chromium (`npx playwright install chromium` on a new machine).
