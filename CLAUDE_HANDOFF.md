# SelfChat handoff

Implementation-continuity record. Keep the states **Implemented**, **Tested**, **Committed**, **Pushed**, **Deployed** separate. Earlier history (v0.9.2–v2.10.0, IndexedDB and SC-20 sync) is in git history of this file (`e80931f`).

## Current state (2026-11-24)

- Branch `storage-rebuild` holds **v3.0.0**: the disk-backed storage rebuild from `REBUILD_SPEC.md` (SC-23). `main` and `https://selfchat-home.vercel.app` remain **v2.10.0**, untouched.
- Owner decisions (2026-11-24): leave the hosted site as-is for now; drop sync; data folder `Documents\SelfChat Data`; backup folder `Documents\SelfChat Backups`; Delete permanently = hide only (text stays in the log); backups at start + hourly if changed; retention newest per day for 30 days + newest 5 today; version 3.0.0.
- The interface was ported, not rewritten. Storage-related text changed: data status panel (data folder, integrity, message count, last backup), "Saved on this PC", Settings copy, backup-folder dialog (path entry replaces the browser folder picker), Delete-permanently wording, recovery-preview wording, error/loading screen replacing the single-tab screen. The pairing dialog and sync section were removed.
- Sending: the text stays in the composer until the server acknowledges the save, then the message appears (previously optimistic).

## Delivery state

- **Implemented:** yes, on `storage-rebuild`.
- **Tested:** yes, `npm test` (unit, integration, crash, import, backup, Playwright end-to-end) and the `node --check` list in `AGENTS.md`, on 2026-11-24. See `BUILT.md` and the final report for counts.
- **Committed / Pushed:** see git; the branch is pushed to `origin/storage-rebuild`. Not merged to `main`.
- **Deployed:** no, and not deployable to Vercel as-is: the app needs the local server.

## Not yet done / next steps

1. Done 2026-11-30: trial import, then real import of `selfchat-backup-2026-11-30.json` into `Documents\SelfChat Data`, both `RESULT: MATCH` (13 chats, 1203 messages, 158 attachments, 1 Trash item). 19 image messages (Nov 5–8) reference pictures that were already absent from the backup; the messages are kept and show "Image unavailable". The server then opened the folder (integrity passed, 159 records), served every chat with no browser errors, and wrote the first verified backup to `Documents\SelfChat Backups`.
2. Owner switches: merge `storage-rebuild` into `main`. Decide then whether to retire the hosted site (needs explicit approval; changing Vercel settings is not covered by standing authorization).
3. Done 2026-11-30 (owner approved): the server starts at Windows sign-in from a hidden Startup shortcut, `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\SelfChat server.lnk` (powershell → `node server.js` in this folder, hidden). Tested by restarting the server through it: integrity passed, 1204 messages. The owner uses `http://127.0.0.1:47832` in a normal Chrome tab alongside their other tabs, not as a standalone app window (changed 2026-12-01: the separate window was inconvenient). If Chrome has it installed as an app, turn off "Open as window" in `chrome://apps` or uninstall it. To undo, delete the shortcut or disable it in Task Manager → Startup apps.
4. The old browser data in IndexedDB at `http://127.0.0.1:47832` is not read or changed by v3.0.0; it stays as a fallback until the owner decides otherwise.

## Known limits

- Power-loss durability relies on `fsync` (Windows `FlushFileBuffers`); process kills are tested automatically, power cuts cannot be.
- Recovery points and startup replay read the whole log; fine for years of personal use, but a snapshot could be added later if startup gets slow (the spec allows one, rebuildable from the log).
- `npm test` needs Playwright's Chromium (`npx playwright install chromium` on a new machine).
