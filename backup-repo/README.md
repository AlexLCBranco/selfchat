# SelfChat second backup

A private copy of everything in the SelfChat cloud, kept in this repository by a GitHub Actions job. It is the second backup, next to the PC copy: if the cloud is lost or damaged, the full history is here.

**Keep this repository private.** It holds every message and attachment.

## What it does

Every hour (at :23, plus on demand from the Actions tab) `.github/workflows/backup.yml` runs `node backup.mjs`, which:

1. Reads this copy's `log.jsonl` and checks its whole checksum chain.
2. Asks the cloud for its newest record. If the cloud's log is **shorter** than this copy, or its record at this copy's last position has a **different checksum**, it stops with an error and changes nothing.
3. Downloads the new records page by page and checks every one continues the chain (`seq + 1`, `prev` = the last hash, `hash` = SHA-256 of `prev|record`). Only then are they appended to `log.jsonl`; the existing bytes are never rewritten.
4. Downloads every file in `attachments/` that this copy does not have yet, chunk by chunk, checking each chunk's SHA-256 and the whole file's SHA-256 (its name). A file is written (through a temp name, then renamed) only if it matches.
5. Checks that every attachment the log names (including inside staged parts of imports) has its file, and writes `status.json` (`seq`, `hash`, `at` of the newest record, number of files, missing attachments).

If anything new arrived, the job commits it as `SelfChat backup <seq> <UTC time>` and does a plain `git push` (never a force-push, never a history rewrite). After the push succeeds, `node backup.mjs --confirm` tells SelfChat how far this copy has synced, so the app can show it.

**It never deletes or changes a stored record or file.** Deleting a message in SelfChat adds a record to the log; the backup only grows. If any step fails (cloud unreachable, a log that does not match, a file that fails its checksum, a missing attachment), the run fails, nothing is committed, and GitHub emails the repository owner (the default for failed workflow runs).

## Secrets (Settings > Secrets and variables > Actions)

| Name | Value |
|---|---|
| `SELFCHAT_URL` | The SelfChat cloud address, e.g. `https://selfchat.example.workers.dev` |
| `SELFCHAT_BACKUP_TOKEN` | The read-only backup token (64 hex characters). Only its SHA-256 is stored in the cloud's `READER_TOKENS` secret, under the name `github-backup`. It can read the log and files and report progress; it cannot change anything. |

## Restore

`log.jsonl`, `attachments/` and `selfchat-data.json` together are exactly the PC data-folder format that SelfChat's `store.js` opens. To restore:

1. Clone this repository (or download it as a ZIP).
2. Copy `log.jsonl`, `selfchat-data.json` and the `attachments` folder into a new, empty folder.
3. Start SelfChat with that folder as its data folder. It checks the whole chain on open.

(`status.json`, `backup.mjs`, this README and `.github/` are not part of the data; leave them out.)

## Limits

- GitHub runs scheduled workflows on a best-effort basis: under load a run may start late or be skipped. The next run catches up with everything. Use "Run workflow" on the Actions tab for an immediate copy.
- Each run uses a minute or so of the private repository's free Actions minutes (timeout 10 minutes).
- GitHub repositories work best under a few GB; attachments are stored as plain files.

## Run it by hand

```sh
SELFCHAT_URL=... SELFCHAT_BACKUP_TOKEN=... node backup.mjs
```

Node 22 or later, no dependencies. Exit code 0 means everything new was copied and verified; anything else means the run refused or failed, with the reason printed.
