# SelfChat

SelfChat v3.16.0 is a private message stream organized into multiple chats containing only you, at <https://selfchat.alexlcb.workers.dev> (signed in with your password).

It supports fast text entry, a derived chronological All Messages view with per-chat visibility controls, chat-specific notes, a two-chat desktop split view, pinned and manually ordered chats, titled/tagged/duplicated messages, direct message links, named section dividers with one-click copy of everything below a divider, starred and permanently pinned messages, collapsible long messages, fenced code blocks with copy controls, media/link/file galleries, type and date-filtered search, keyboard chat switching, custom chat avatars, replies with quoted context, images, stickers, generic file attachments, File Explorer-style message selection and drag-to-move, recoverable Trash, daily recovery points, dated automatic backups, and backup import/export. It has no recipients, other users, AI replies or analytics.

Settings → Keyboard shortcuts (or `?` when you are not typing) lists every shortcut.

Backlog batches (SC-30–SC-34): the divider button next to Send starts a batch; every message after it is numbered. Tap an item's project chip to give it a project (Settings → Backlog projects edits the list on that device); tap its kind chip to move it from Build (not shown) to Idea, then Question, then back. "Copy batch" copies the numbered list under the line "new feature backlog batch" and in the same click saves the batch's pictures (img 1, img 2, ...) to Downloads (SC-63); With a folder chosen in Settings → Batches folder (SC-66, Chrome on the PC), Copy batch instead writes a new folder in it, `<YYYY-MM-DD HHmm>`, with the pictures and the copied text as `batch.txt`. "Save pictures" saves only the pictures, to Downloads. Each line of the list starts with its project, then its kind: "7. [Gauntlet] [question] ...". Build writes nothing. "Paste receipt" on the divider takes Claude chat's answer: only its block starting "RECEIPT 2026-12-10" with lines like "14 → calendarkit CK-55, footykit FK-113" or "4 → not recorded: question" is read; each item then shows what it became; a line may end with " | " and a short note ("7 → bettracker BT-205 | Option A: a header line per rung"), which shows under the item's tags; and the divider says how many are accounted for. Under each divider the batch says "Open", or "Sent 14 Dec" once Copy batch was used, and how many items are new since ("3 new since sent"); one click on "Sent 14 Dec" marks it open again.

Several pictures (SC-40): pictures pasted, dropped or picked together, with or without text, are one message, drawn as a grid; click one to open it full size and use the arrows to go through them.

Chat powers (SC-42): the batch tools above live in the Backlog chat only (chat menu → Make Backlog chat; the chat that already had the dividers is it from the start). The Bets chat (SC-39), the To-do chat (SC-53) and the Ladders chat (SC-60) are the other powers.

To-do chat (SC-53): right-click a chat (on the phone: its ⌄ button) → Make To-do chat. Every message there has a tick box (not dividers, stickers or replies). Ticked ones go under their day's "Done" fold; open ones from earlier days are kept together under "Open" at the bottom, and the chat list shows how many are open. Ticks also work without a connection.

To-do times (SC-54): a time written in a to-do ("at 4ish pm", "tomorrow", "friday 10am") shows as a clock chip; click it to change or remove it, or use "Remind me" in the menu of one without a time. At its time the item is marked "Due" and goes to the top of "Open". Settings → "Ring for to-dos on this device" makes that phone or computer show a notification at the time, also with SelfChat closed. The menu also has Snooze (later today, tomorrow, next week) and Repeat (every day, every week).

Stickers on pictures (SC-41): with pictures waiting to send, pick a sticker and it goes on them; on a picture message already sent, its menu has Add sticker, Change sticker and Remove sticker.

Passwords and keys (SC-35): a message, caption or edit that looks like a password or key (a GitHub, Cloudflare or similar token, or one long word of mixed letters and digits) asks first: "This looks like a password or key. Save it as a message?" "Don't save" (also Enter or Escape) keeps the text where it was and saves nothing, not even as a draft; "Save anyway" saves it unchanged. The check runs on the device only.

Rambles (SC-39): right-click a chat (on the phone: its ⌄ button) → Make Bets chat. Above its typing box, one row of today's games that have a bet in bettracker (the day ends at 05:00); tap one and every message you send is tied to it, until you tap it again. Under it, its bets: tap one to tie messages to that bet only. Each tied message shows a small tag; tap the tag, or "show" on a chip, to see only that game's or bet's messages (a bet's view also shows its game's own messages, marked). bettracker's 💬 links open those views (`?ramble=bet:<id>`, `?ramble=game:<date>:<game>`). ⟳ refreshes the list; offline the chips are the last list fetched. The list is read by SelfChat's cloud server with its own key (`RAMBLE_KEY`), which never reaches the browser.

Ladders (SC-60): chat menu → Make Ladders chat. The same row then shows bettracker's ladders, the ones alive and the ones that ended today, each with its rung. The one that is on ties every message you send, until 05:00. A message's tag shows all of that ladder's messages; its menu has Open ladder (bettracker), Open board (the whiteboard) and Change ladder. bettracker's Chat links open that view (`?ramble=ladder:<id>`), also for a ladder that is over. A chat is the Bets chat or the Ladders chat, not both.

The layout follows the window: two panes when wide, one pane with a back arrow under 700px, and split view from 1000px.

## On the phone (SC-22d)

- **Install:** open the address in Chrome (Android) or Safari (iPhone), sign in, then "Install app" / "Add to Home Screen". It opens in the last chat with the composer focused.
- **No connection:** SelfChat opens from the copy kept on the phone (read-only). New messages, pictures, files and stickers still send: they show a clock, wait on the phone (also when the app is closed and reopened) and send by themselves when the connection returns. Edits, moves, deletes and pins need a connection. Each waiting message has its own change ID, so it can never be stored twice.
- **Ticks (SC-29):** a yellow clock while a message waits to be stored in the cloud; once stored, the yellow double "seen" tick. No other tick.
- **Share to SelfChat** (Android, installed app): share a link, text, photo or file from any app, pick a chat, and it lands in the composer ready to send. iPhones do not offer this for web apps.
- Tap a picture waiting above the typing box to see it big before sending (a click on the PC does the same).
- In the picture viewer, swipe left or right for the next or previous picture of the chat, swipe down to close, pinch to zoom.
- Long-press a message for its menu; tap a chat's ⌄ button for the chat's menu (a long press on a chat moves it).
- Signing out removes the phone's copy of your chats; messages still waiting stay and send after signing in again.

## Use

Open <https://selfchat.alexlcb.workers.dev> and sign in. Any number of tabs and devices can be open; they all show the same data and update live.

On this PC the read-only copy starts at sign-in (Startup shortcut `SelfChat server`, running `node server.js --copy`); `Start SelfChat.cmd` starts it by hand and opens the cloud address. The copy is readable at <http://127.0.0.1:47832> even without internet, but cannot change anything.

## Where the data lives

- **Cloud (source of truth):** the `cloud/` server on Cloudflare (Worker + D1), the only writer. See `cloud/README.md`.
- **PC copy:** `Documents\SelfChat Cloud Copy` (`log.jsonl`, `attachments\`, `cloud-copy.json` with its read-only token), backups in `Documents\SelfChat Cloud Copy Backups`. It only grows.
- **Second backup:** private GitHub repo `AlexLCBranco/selfchat-backup`, every 3 hours, never rewritten.
- **`Documents\SelfChat Data`:** the pre-cloud folder, frozen at the switch-over (2026-12-10, 3,786 records). Nothing writes to it; it is the way back.

## How saving works

- Every change (a message, edit, move, delete, chat change, attachment) is one record appended to the cloud log. A new message shows at once with a clock and gets its tick when the server confirms it stored it; closing the tab while a clock shows asks first. A send the server refuses goes back to the composer with the reason.
- The log is never rewritten. Each line carries a SHA-256 checksum chained to the previous line. On every start the whole chain is checked, and the result, the data folder, the message count and the last backup time are shown in the status panel under the chat list.
- Deletes are explicit records made only by a user action. Saving never turns "missing from the screen" into a delete.
- Attachments are written, flushed and re-read for verification before the message that uses them is accepted.
- If the data folder exists but cannot be read, or the checksum chain is broken, SelfChat shows a blocking error screen with the reason and the folder path. It never shows an empty or default chat list in that case. The built-in NBA / Claude-Codex / Soccer chats appear only when the data folder did not exist, and the status panel then says a new data folder was created and where.
- Trash keeps everything until restored: there is no Delete permanently or Empty Trash.
- Recovery points come from the log: the state at the start of each active day (30 days) and the state just before each restore.

## Backups

- A dated file (`SelfChat backup YYYY-MM-DD HH-MM-SS.json`) is written when the server starts (if anything changed since the last one) and at most once an hour while there are changes. Existing backup files are never modified.
- After writing, the file is re-read and its counts and attachment hashes are compared with the live data; a failure shows in the status panel.
- Retention: the newest backup of each of the last 30 days plus the newest 5 from today. Only files with SelfChat's backup name are ever deleted.
- Settings → Export backup downloads the same format on demand. Backups use the existing SelfChat JSON format (schemaVersion 4, attachments as data URLs).

## Importing a backup

From Settings → Import backup, or from a terminal:

```powershell
node import-backup.js "C:\path\to\selfchat-backup.json"
```

Add `--data "C:\some\folder"` to import into a different data folder (for a trial run), or `--dry-run` to see the counts without writing. Import merges by stable ID and never deletes. It prints the number of chats, messages, attachments and Trash items in the backup and in the store, and ends with `RESULT: MATCH` when every item in the backup is in the store.

## Tests

```powershell
npm test
```

Runs the unit, integration, crash (server killed mid-write), import, backup and Playwright end-to-end tests against throwaway data folders.

## Project files

- `AGENTS.md` — durable instructions; `DECISIONS.md` — decisions; `BUILT.md` — what is built; `FEATURE_BACKLOG.md` — what is planned; `IDEAS.md` — unplanned ideas; `CLAUDE_HANDOFF.md` — continuity notes
- `index.html`, `styles.css`, `app.js`, `app-core.js` — interface and application behavior
- `server.js` — local server and HTTP API; `store.js` — append-only log store; `store-core.js` — shared change operations; `transfer.js` — import/export; `backup.js` — dated backups and retention; `import-backup.js` — import command
- `storage-core.js` — pure state normalization used by the interface
- `service-worker.js`, `service-worker-core.js`, `manifest.webmanifest`, `icon.svg`, `icon-*.png` — installable app shell (never caches data), share target and background send
- `device-store.js` — this device's copy of the log (offline reading), checked files, the send queue (clock) and shared items; `scripts/make-icons.js` draws the PNG icons
- `cloud-client.js` — the app's side of the cloud server
- `tests/` — all automated tests

## The hosted site

`selfchat-home.vercel.app` (the old browser-storage version, v2.10.0) was retired on 2026-12-10 after its data was compared with the cloud; see `DECISIONS.md`.
