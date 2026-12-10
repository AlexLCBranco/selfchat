# SC-22c handoff: finish the deploy, migration and backups

For a fresh chat. Everything here is already decided by the owner; do not ask again. Read `AGENTS.md`, `DECISIONS.md` (the 2026-12-10 SC-22c entry), the "SC-22 spec" in `FEATURE_BACKLOG.md`, `CLAUDE_HANDOFF.md` (SC-22c section) and `cloud/README.md` first.

**Stop rule:** after step 7, STOP and show the owner the verification results. Do NOT switch anything, do NOT change the Windows Startup shortcut, do NOT merge `sc22c` into `main`, do NOT retire the Vercel site (`selfchat-home.vercel.app`) until the owner says yes. Do not start SC-22d.

## Where things are

- Branch `sc22c`, commit `c8b22f0` (pushed to `origin/sc22c`, verified), plus this file. Worktree: `C:\Users\alexc\Documents\Codex\SelfChat-sc22c`.
- `main` (folder `C:\Users\alexc\Documents\Codex\SelfChat`) is still v3.2.0 and is what the owner's PC runs (server at `http://127.0.0.1:47832`, started at sign-in by `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\SelfChat server.lnk`). Leave it alone.
- `node_modules` in the worktree are junctions to the main checkout's (`node_modules`, `cloud\node_modules`). If they are missing in a new checkout: `npm install` at the root and in `cloud\`.
- Wrangler is signed in to the owner's Cloudflare account (OAuth). The workers.dev subdomain is now **`alexlcb`** (renamed by the owner 2026-12-10). The address is **`https://selfchat.alexlcb.workers.dev`**.

## State

**Built and tested (in `c8b22f0`):**
- Cloud server (`cloud/src/`): read-only tokens (`Authorization: Bearer`), `POST /api/reader/synced`, `GET /api/backups`, the app served from `cloud/public/` to signed-in devices only, `preview_urls: false`, migration `cloud/migrations/0002_readers.sql`, staged imports may keep references to pictures missing from their backup (`att_missing`).
- App v3.3.0: `cloud-client.js` + cloud mode in `app.js` (clock-then-tick text sends, close-tab warning, shorter-log guard, backup age warning: PC copy 7 days, second backup 1 day), Empty Trash and Delete permanently removed everywhere.
- PC: `store-core.js` (`validateRecordOps`, `recordEffect` for staged parts), `store.js` (`appendVerbatim`, read-only mode), `pc-copy.js`, `server.js --copy`.
- Second backup: `backup-repo/` (`backup.mjs`, `.github/workflows/backup.yml`, `README.md`, `.gitattributes`, `.gitignore`).
- Scripts: `cloud/scripts/gate-check.mjs`, `analyze-tail.mjs`, `copy-app.mjs`, `migrate.mjs`.
- Tests: root `npm test` 112/112; `cd cloud; npm test` 48/48; `npm audit` in `cloud/` 0; `node --check` list from `AGENTS.md` plus `cloud-client.js` and `pc-copy.js`.
- Stop gate passed on the real free plan (throwaway Worker/D1 deleted). Migration dry run in local workerd with a temp copy of the owner's data: MATCH (see "Result to match").

**Not done:** real deploy, real migration and verification, PC copy against the real cloud, GitHub repo and its first run, owner's password, switch-over (owner's yes), merge to `main`, `AGENTS.md`/`README.md` invariant updates (at switch-over).

## Decisions and limits that matter

- **10 ms CPU per request** is the free plan's hard limit; aim 5 ms. Gate result: logins max 6 ms; **staged import parts at most 20 KB** (`STAGE_PART_BYTES` in `cloud/src/limits.js`, `cloud-client.js`, `cloud/test/client.mjs`), max 7 ms. The server still accepts one change up to 100 KB (the per-message cap).
- **`Documents\SelfChat Data` stays untouched** as the way back. The migration only reads it (no lock, no writes).
- **The PC copy lives in `Documents\SelfChat Cloud Copy`**, its backups in `Documents\SelfChat Cloud Copy Backups`. It only grows: a shorter or different cloud log changes nothing and shows a warning.
- **Trash never deletes.** No Empty Trash, no Delete permanently; deleting a message never removes its file.
- Migration replays every PC record in order (history kept). Change IDs `migrate:pc:<seq>` make a re-run safe; origin is `pc#<seq> <time>`. The 329 KB import record (PC #159) goes as staged parts. Cloud head after migration = 3,688 if the PC log is still 3,670 records (more if the owner kept using the PC; that is fine, the script reads the log as it is).
- Second backup: private GitHub repo, every 3 hours (changed from hourly 2026-12-10: first run 63 s), read-only token, never deletes or rewrites history (no force-push).
- D1 location: `enam` (no South American location exists).

## Secrets and tokens (no values in any file in the repo)

| What | Where it lives | Who knows the value |
|---|---|---|
| Owner's password | Only its PBKDF2 hash, in Worker secret `OWNER_PASSWORD_HASH` | The owner only, once set in step 8 |
| Temporary migration password | Generated in the scratchpad during step 3; its hash in `OWNER_PASSWORD_HASH` until step 8 replaces it (that signs it out) | Nobody after step 8; delete the scratchpad file |
| `READER_TOKENS` | Worker secret: JSON `{ "pc-copy": "<SHA-256 of token>", "github-backup": "<SHA-256 of token>" }` | Hashes only |
| PC copy token | `Documents\SelfChat Cloud Copy\cloud-copy.json` (`{ "url": ..., "token": ... }`), plain text on the owner's PC | That file only |
| GitHub backup token | Repo secret `SELFCHAT_BACKUP_TOKEN` in `AlexLCBranco/selfchat-backup`; URL in secret `SELFCHAT_URL` | GitHub secret only |

Generate tokens as 64 hex characters (32 random bytes). Never echo a token or password to the chat or a log; pipe values straight into `wrangler secret put`, `gh secret set` and the config file.

## Remaining steps, in order

Work in `C:\Users\alexc\Documents\Codex\SelfChat-sc22c\cloud` unless noted. Use a scratchpad folder for temp files. On Windows, stop `wrangler dev`/`tail` with `taskkill /pid <pid> /T /F` or `workerd` keeps running.

### 1. Create the real database and wire it in

```
npx wrangler d1 create selfchat --location enam
```
Put the printed `database_id` into `cloud/wrangler.jsonc` (replace `00000000-0000-0000-0000-000000000000`). Then:
```
CI=1 npx wrangler d1 migrations apply selfchat --remote
```
Expect `0001_init.sql` and `0002_readers.sql` applied.

### 2. Reader tokens

Generate two tokens (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), keep them in scratchpad files, and put the hashes in the Worker:
```
node -e "const c=require('crypto');const h=t=>c.createHash('sha256').update(t).digest('hex');console.log(JSON.stringify({'pc-copy':h(PC_TOKEN),'github-backup':h(GH_TOKEN)}))" | npx wrangler secret put READER_TOKENS
```
(read the two tokens from the scratchpad files inside the node one-liner; do not print them.)

### 3. Temporary migration password

Generate a random password into a scratchpad file, then:
```
node -e "import('./src/auth.js').then(async a=>console.log(await a.hashPassword(PASSWORD)))" | npx wrangler secret put OWNER_PASSWORD_HASH
```
This lets the migration sign in. Step 8 replaces it with the owner's password, which signs every session out.

### 4. Deploy

```
npm run copy-app
npx wrangler deploy
```
Check: `curl -s -o /dev/null -w "%{http_code}" https://selfchat.alexlcb.workers.dev/` gives `401` (sign-in page), and `/api/head` gives `401`. Optional: short CPU look with `npx wrangler tail selfchat --format json` + `node scripts/analyze-tail.mjs <file> 10` during step 5; nothing should be over 10 ms except rare cold starts.

### 5. Real migration (reads `Documents\SelfChat Data` only)

```
SELFCHAT_PASSWORD=<temp password> node scripts/migrate.mjs upload "C:\Users\alexc\Documents\SelfChat Data" https://selfchat.alexlcb.workers.dev
```
Takes a while (about 3,700 requests from Brazil; run in the background). If it is cut off, run the same command again: nothing is stored twice. The owner's PC server may keep running; the script reads the log as it is at that moment.

### 6. Verification

```
SELFCHAT_PASSWORD=<temp password> node scripts/migrate.mjs verify "C:\Users\alexc\Documents\SelfChat Data" https://selfchat.alexlcb.workers.dev <scratchpad>\report.json
```
It compares message by message (chats, Trash, stickers, drafts, settings, attachment records), downloads every file from the cloud and checks its SHA-256 against the PC file, and lists every message that points to an attachment with whether the file exists. It must print `RESULT: MATCH`.

**Result to match (dry run 2026-12-10, PC log 3,670 records):** 2,077 messages (2,077 matching), 14 chats, 1 Trash item, 272/272 attachment files verified, 294 messages pointing to attachments, 19 of them with no file (`missingOnPcToo: 19`; all from the Nov 30 import, missing on the PC too). If the owner sent more messages since, counts can be higher, but every PC record must match and the 19 must be the only missing files. Any other mismatch: stop and report.

Also open the app once headlessly (Playwright from `C:\Users\alexc\Documents\Codex\SelfChat\node_modules\playwright`) with the temp password: 14 chats, no page errors except the sign-in page's first 401.

### 7. PC copy and second backup

**PC copy** (does not touch the Startup shortcut or `Documents\SelfChat Data`): create `Documents\SelfChat Cloud Copy\cloud-copy.json` with `{ "url": "https://selfchat.alexlcb.workers.dev", "token": "<pc-copy token>" }` (write it with Node from the scratchpad file). Then run once from the worktree root on a free port, e.g.:
```
SELFCHAT_PORT=47899 node server.js --copy
```
(`SELFCHAT_PORT` is read in `server.js`; the copy server must not use 47832, the owner's live server). Wait for the first pull, check `/api/status` shows `readOnly: true` and `copy.ok: true` with `seq` = cloud head and `missingFiles` 0 (attachments) apart from the 19 known references, then stop it. `GET /api/backups` (as the owner) should list `pc-copy`.

**GitHub backup repo:**
```
gh repo create AlexLCBranco/selfchat-backup --private --description "SelfChat second backup (hourly, append-only)"
```
Clone it to a scratchpad folder, copy the contents of `backup-repo/` into it (including `.github`, `.gitattributes`, `.gitignore`), commit "Backup job", and before pushing set the secrets:
```
gh secret set SELFCHAT_URL --repo AlexLCBranco/selfchat-backup --body https://selfchat.alexlcb.workers.dev
gh secret set SELFCHAT_BACKUP_TOKEN --repo AlexLCBranco/selfchat-backup < <github token file>
```
Push to `main`, then run it once: `gh workflow run backup.yml --repo AlexLCBranco/selfchat-backup`, watch with `gh run watch`. Expect a commit "SelfChat backup <seq> <time>" with `log.jsonl`, `attachments/` (272 files), `status.json` (19 missing references), `selfchat-data.json`, and `github-backup` in `GET /api/backups`. If the run fails, report the log; do not force anything.

Afterwards the app's data panel should show both "PC copy" and "Second backup" synced with no age warning.

### 8. Ask the owner to set the password, then stop

Ask the owner to run, in `C:\Users\alexc\Documents\Codex\SelfChat-sc22c\cloud`:
```
npm run hash-password
npx wrangler secret put OWNER_PASSWORD_HASH
```
(they type the password; it is never written down; paste the printed hash when asked). This signs out the temporary password. Delete the scratchpad password and token files.

Then STOP and show the owner: the verification summary, the 19 known missing pictures (message IDs and dates from `report.json`), PC copy and backup status, and the address. Ask for the switch-over yes. Do not switch anything before it.

### After the owner's yes (not part of this handoff's work unless they say so)

Merge `sc22c` into `main`, update `AGENTS.md`/`README.md` invariants (cloud source of truth, accounts/login, phone), point the Startup shortcut at the PC copy (`node server.js --copy`), retire the Vercel site, then SC-22d.

## Reporting rules (from `AGENTS.md` and the owner)

Report implemented, tested, committed, pushed, deployed and verified as separate states; give the visible version (v3.3.0 on the branch, v3.2.0 on the owner's PC); report every failed or noisy command; end with "Needs your attention". Update `FEATURE_BACKLOG.md` and `CLAUDE_HANDOFF.md` after the milestone.
