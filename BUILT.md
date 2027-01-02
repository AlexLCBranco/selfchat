# Built — SelfChat

Shipped work only, newest first. Planned work is in `FEATURE_BACKLOG.md`, never here; unplanned ideas are in `IDEAS.md`.
Entries before 2026-11-24 were backfilled from the old status table in `FEATURE_BACKLOG.md`.

## 2027-01-01
- SC-66 — Copy batch saves its pictures in a batches folder (v3.36.0)
  Pick a folder once in Settings → Batches folder; each Copy batch then makes a new folder in it, named by day and time, with the pictures and batch.txt, and the message at the bottom names it.
- SC-65 — Smaller screens and split screen (v3.35.0)
  Every kind of chat fits in the small monitor, in half screens and in the big window: long chat names end in "…", the batch buttons stay on one row, and the search bar's × stays beside the words.

## 2026-12-29
- SC-64 — "Edit message" is the second to last item of a message's menu (v3.34.1)
  In a message's menu "Edit message" now sits right above "Delete"; everything else is where it was.
- SC-63 — Copy batch starts with "new feature backlog batch" and saves the pictures in the same click (v3.34.0)
  One click on "Copy batch" copies the list under that first line and saves the batch's pictures (img 1, img 2, …) to Downloads, all of them also when there are more than ten.

## 2026-12-28
- SC-62 — "Edit message" in place of "Edit caption" (v3.33.1)
  The line in a message's menu reads "Edit message" on every kind of message, with or without a picture.
- SC-61 — "Move message": pinned chats first (v3.33.0)
  The "Move to" list shows the chats in the order of your chat list, pinned ones first with a 📌, and leaves out the chat the message is in; the split view and "share to SelfChat" lists show the 📌 too.
- SC-60 — A Ladders chat: messages tied to a ladder (v3.32.0)
  Make a chat the Ladders chat and your ladders show above the typing box; the one that is on ties every message you send, a message's tag shows all of that ladder's messages, and its menu opens the ladder in bettracker or its board.

## 2026-12-27
- SC-59 — Copy buttons show that they worked (v3.31.0)
  A click on any copy button turns it into a green tick with a small pop for about a second; a copy that fails shakes the button once and shows the error message.

## 2026-12-24
- SC-58 — A receipt line can carry a short note, shown under the item (v3.30.0)
  What stands after " | " on a line of a pasted receipt shows in small text under that item's tags; a newer receipt replaces or clears it, and "Copy batch" never copies it.
- SC-57 — Click a picture waiting to be sent to see it big (v3.29.0)
  A click on a picture above the typing box opens it full size, with arrows (or a swipe) through the other waiting pictures; closing it goes back to your caption, and a file that is not a picture shows its full name and size.

## 2026-12-23
- SC-56 — Phone: the chat glitches when a message is sent (v3.28.1)
  Tapping Send no longer closes and reopens the keyboard, the newest message stays in view when the keyboard opens, and typing without a connection no longer redraws the whole chat.
- SC-55 — Phone: swipe between pictures in the viewer (v3.28.0)
  On a touch screen a swipe left or right in the full-size viewer goes through every picture of the chat, a swipe down closes it, and while zoomed in a swipe moves the picture instead.

### Internal
- Full checks that wait stand in line, first come first served; a session the build runner started goes first (`scripts/full-check.mjs`, backlogkit BL-77)
- Only one full check runs on the PC at a time: a second one waits its turn (`scripts/full-check.mjs`, backlogkit BL-76)

## 2026-12-22
- Fix — the chat menu can be opened on the phone (v3.27.1)
  Every chat in the list has a ⌄ button on touch screens (pin, move, Make To-do chat and the rest); a long press there picks the chat up to move it instead of opening the menu.
- SC-54 — To-do chat: reminders, snooze and repeating items (v3.27.0)
  A time written in a to-do shows as a clock chip you can change or remove, the item is "Due" at that time, its menu has Snooze and Repeat, and a device with Settings → "Ring for to-dos on this device" turned on gets a notification, also with SelfChat closed.
- SC-53 — To-do chat: a third chat power, with tick boxes, an open count and open items kept together (v3.25.0)
  Chat menu → "Make To-do chat": every message there gets a tick box (not dividers, stickers or replies); ticked ones go grey under their day's "Done" fold, open ones from earlier days wait together under "Open" at the bottom, and the chat list shows "3 open"; ticking also works without a connection.
- Fix — no more false "The cloud returned less than this device saw" (v3.24.1)
  SelfChat no longer blocks itself when a message is stored at the same moment it checks the cloud's log; a log that really is shorter or different still blocks.
- SC-52 — Bets chat: change the game or bet of the selected messages from the selection bar (v3.24.0)
  With messages selected in the Bets chat, the bar at the top has a "Game / bet" button before "Move": pick a game or bet once and all of them get it, then the selection ends; without a connection the button is greyed out.

## 2026-12-19
- SC-51 — A chat's day turns at 06:00, not at midnight (v3.23.0)
  A message sent before 06:00 now sits under the day before, in every day line, "Today"/"Yesterday", the chat list, the date filter and "Sent 14 Dec", for old messages too; the time on the message stays the real one.

## 2026-12-18
- SC-50 — The quoted message in a reply is not cut after a few words (v3.22.0)
  The message a reply quotes now shows up to 3 lines, as wide as the bubble allows, and only then ends with "…" after a whole word (hover it to read it all); a short quote stays one line. The same in the "Replying to" box above the typing box, on the PC and the phone, for old replies too; a click on the quote still jumps to the message.
- SC-49 — A line of dashes becomes a divider (v3.21.0)
  A message that is only a row of 3 or more dashes is sent as a divider instead of a text: in the Backlog chat a batch divider (numbering starts again after it), in every other chat the plain line, on the PC and the phone, also when it waits offline. Dashes with anything else, or under a picture, stay an ordinary message; dash-only messages sent before stay as they were.

## 2026-12-17
- SC-48 — Fix: the time and tick on a message with a picture and text (v3.20.1)
  On a picture with text under it, the time and tick (or the clock) now sit at the bottom right on the text's last line when there is room, and on a line of their own only when the last line is full, without the dark box; before, they always dropped below the text with an empty strip under a short caption, and on a caption whose last line was long or full they covered the end of the text. A picture without text keeps its time on the picture.
- SC-47 — Bets chat: the games row scrolls sideways so no game stays hidden (v3.20.0)
  When the Bets chat's games row (or the bets row under it) has more chips than fit, small ‹ › arrows show at the side where chips are hidden; the mouse wheel over the row moves it sideways, it can be dragged with the mouse, and on the phone it swipes, with a thin bar while it moves. The game you turn on, and the one that is on when the chat opens, is brought fully into view. The reload button stays at the left and the row is no taller than before.
- SC-46 — Bets chat: change a message's game or bet after it is sent (v3.19.0)
  In the Bets chat, a click on a message's game or bet tag (or "Change game / bet" in its menu, "Add game / bet" when it has none, also on the phone) opens that day's games and bets: pick a game, or a game and one of its bets, and Save, or None to remove the tag; the message moves to the new game's or bet's view at once, with no "edited" mark. Several selected messages change together; texts, pictures and stickers alike. The tag's old job, showing only that game's or bet's messages, is the picker's "Show" button. It needs a connection, like every edit.

## 2026-12-16
- SC-45 — The ticks never cover a message's game tag (v3.18.2)
  In the Bets chat a message's game or bet tag now sits beside the time and tick (or the clock) instead of under them, on texts, pictures and stickers, on the desktop and the phone; a very long game name is cut with "…" and the time goes on the line below. The same fix keeps the time off the project and kind chips in the Backlog chat.
- SC-44 — The copy button never covers the time and the ticks (v3.18.1)
  Hovering a message shows its copy and menu buttons just left of the bubble instead of on top of it, so they never sit on the time, the tick or the text, in any message, at any window size and on the phone; a picture's copy-text button sits left of its text the same way. Bubbles stay the size they were.

## 2026-12-15
- SC-43 — Bets chat: every NBA game of the day in the games row (v3.18.0)
  The Bets chat's games row now lists the day's games with a bet first, then every other NBA game of the day in tip-off order as quieter outlined chips, and a message can be tied to any of them.
- SC-42 — Chat powers: the batch tools belong to the Backlog chat only (v3.17.0)
  The divider button, numbering, project and kind chips, Copy batch, Save pictures, Paste receipt and the sent / open row are now only in the Backlog chat; every other chat loses the divider button and its typing box is that much wider. The chat that already holds the batch dividers is the Backlog chat without doing anything; the chat menu has "Make Backlog chat" / "Not the Backlog chat", next to the Bets chat's entry. A divider left in another chat shows as a plain line.
- SC-41 — Stickers on messages with pictures (v3.16.0)
  With pictures waiting to send, picking a sticker puts it on them (it shows in the tray with an × to take it off) instead of sending it as its own message; the message arrives with the sticker on the corner of its pictures. A picture message already sent gets one from its menu: Add sticker, Change sticker, Remove sticker. The sticker stays through caption edits, Trash and restore, on the PC and the phone. Adding one afterwards needs a connection, like every edit; sending pictures with a sticker also works offline.
- SC-40 — Several pictures in one message (v3.15.0)
  Pictures pasted, dropped or picked together, with or without text, now arrive as one message: two side by side, three or more as a tiled block, each opening full size (the viewer's arrows walk through them, "2 of 3"). One clock and one tick for the whole message, and it is stored all or nothing, also from the offline queue. Reply, copy text, Trash and restore act on the whole message; in a batch each picture keeps its own "img n" and Save pictures keeps their order. Older messages stay as they were.

## 2026-12-14
- SC-39 — Rambles: a Bets chat that ties each message to a game or a bet (v3.14.0)
  One chat can be made the Bets chat (right-click or long-press it). Above its typing box: one row of today's games that have a bet in bettracker (the day ends at 05:00), and under the game that is on, its bets. Tap a game and every message sent is tied to it until it is tapped again; tap a bet to tie messages to that bet only. Each tied message shows a small tag; tapping it, or "show" on a chip, shows only that game's or bet's messages in time order (a bet's view also shows its game's own messages, marked). bettracker's links open those views. On the phone the chips are one row that scrolls sideways. The list is read by SelfChat's cloud server with its own key, which never reaches the browser; offline the chips are the last list fetched and tied messages queue like any other. Other chats load none of it.
- SC-38 — Copy the text of a message that also has a big picture (v3.13.0)
  A picture with text under it has a copy button right beside the text. It stays visible while the mouse is anywhere on the message, also over the picture, and copies the text only (the picture keeps its own copy button). On the phone the message menu says "Copy text".
- SC-37 — The SelfChat logo where the "S" was (v3.12.0)
  The top of the chat list shows the SelfChat app icon (the yellow square with the blue chat bubble) instead of the green circle with "S", same size and place, on the PC and the phone.
- SC-35 — A warning before a password or key is saved as a message (v3.11.0)
  When a message, a picture's or file's caption, or an edit looks like a password or key (GitHub, GitLab, OpenAI/Anthropic, Stripe, AWS, Google, Slack, npm and Hugging Face keys, JWTs, private key blocks, or a long word of letters and digits that keep switching, such as a Cloudflare token), SelfChat asks first: "This looks like a password or key. Save it as a message?" "Don't save" has the focus, so Enter or Escape keep the text in the composer (or the edit box) and nothing is saved; "Save anyway" saves it unchanged. Checked on the device, also offline; shared text asks when it is sent. Ordinary messages, links, hashtags, IDs like BT-88, numbers, file names and code send exactly as before. A draft that looks like a key stays on the device and is not saved to the cloud as a draft.
- SC-34 — A batch says whether it was sent (v3.10.0)
  Under each batch divider: "Open", or "Sent 14 Dec" once "Copy batch" was used, and "3 new since sent" when items were written after the last copy. One click on "Sent 14 Dec" marks the batch open again; the copy's toast has Undo, which puts back what it said before. With a receipt (SC-33) it is one row: "Sent 14 Dec · 1 new since sent · 22 accounted for". Stored on the divider, so it shows on every device, after reload and offline (marking needs a connection; offline Copy batch still copies and says it was not marked).
- SC-33 — The receipt comes back: each item shows what it became (v3.9.0)
  "Paste receipt" on a batch divider takes Claude chat's answer and reads only its RECEIPT block ("RECEIPT 2026-12-10", then "1 → bettracker BT-88", "14 → calendarkit CK-55, footykit FK-113", "4 → not recorded: question"). Each numbered item then shows small tags (CK-55, I-11, or the reason, such as "question"), and the divider says "22 sent · 22 accounted for" or which numbers have no line ("3 not accounted for"); items written after the receipt count as not accounted for. A newer receipt replaces the tags. A text that is not a receipt changes nothing and says so. Nothing is fetched. Stored on the messages, so the tags show on every device, after reload and offline (reading a receipt needs a connection, like every edit).
- SC-32 — A kind chip on each backlog item: build, idea or question (v3.8.0)
  Next to the project chip, every numbered item has a kind chip. Build is the start value and is not shown (an empty "+ Kind" appears on hover, always on the phone); one tap makes it Idea, the next Question, the next Build again. "Copy batch" writes it after the project: "7. [Gauntlet] [question] ..."; Build writes nothing. Stored on the message, so it shows on every device, after reload and offline (setting it needs a connection, like every edit).
- SC-31 — A project chip on each backlog item (v3.7.0)
  Every numbered item of a batch has a small chip: tap it, tap a project (BetTracker, BacklogKit, FootyKit, CalendarKit, Gauntlet, StatMuse Builder, SelfChat, RotationKit, other), done; the one used last is offered first, "No project" clears it, the message menu has "Set project" too. "Copy batch" starts the line with it: "3. [Gauntlet] ..."; no chip, no prefix. Settings → Backlog projects edits the list (kept on that device). The chip is stored on the message, so it shows on every device, after reload and offline.
- SC-30 — Batch dividers that number what comes after them (v3.6.0)
  A divider button next to Send puts a line across the chat. Every message after it shows its item number (1, 2, 3, ...), every picture its own "img 1", "img 2", ..., restarting at the next divider; a reply to an item of the same batch shares its number; pictures sent together are one item. "Copy batch" on the divider copies the numbered list ready to paste into Claude chat ("2. caption (img 1) follow-up"), "Save pictures" downloads them as img 1, img 2, .... Numbers are worked out from the order, so deleting or moving renumbers. The divider is a message: works offline, deletes to Trash. Old typed dash lines turn into a divider from their menu. Also fixed: a restored oldest message of a short chat did not show until reload (from v3.4.3).
- SC-29 — Ticks: a yellow clock or a yellow seen tick (v3.5.0)
  A message shows a yellow clock until the cloud has stored it, then the yellow double "seen" tick, on desktop and phone, for text, pictures, files and stickers. No grey or single tick any more: this replaces SC-27's one tick / two ticks.
- SC-36 — SelfChat is laggy: measured, then fixed (v3.4.3)
  A chat now draws only its newest 120 messages and adds older ones (40 at a time) as you scroll up, like WhatsApp; a search match, reply quote or search result further back is drawn when you go to it. Bubbles off screen skip layout. Measured on a copy of the owner's data (NBA, 2,298 messages, 271 pictures), PC / phone-speed CPU: opening NBA 0.55 s → 0.03 s / 1.5–2.4 s → 0.15 s; a key 56 ms → 16 ms / 184 ms → 16 ms; send 58 ms → 13 ms / 264 ms → 40 ms; slow frames while scrolling up 0 → 0 / 38 → 5.
- Fix — fast message search in long chats (v3.4.2)
  Every key typed in message search redrew the whole chat (3–5 s a key in the 2,290-message NBA chat). Search now redraws only the bubbles it changes (~0.2 s), and opening a long chat went from 2.9 s to 0.7 s.

## 2026-12-10
- Fix — SelfChat opens without waiting for the cloud (v3.4.1)
  Opening waited for three round trips to the cloud before showing anything (about 3 s from Brazil). It now shows the phone's or PC's own copy at once and catches up in the background; app files come from the device cache. Present since v3.3.0.
- SC-22 — SelfChat on the phone, cloud source of truth (v3.3.0 switch-over, v3.4.0 phone)
  The cloud server on Cloudflare is the only writer behind one password; the PC keeps a read-only copy and a private GitHub repo a second backup. v3.4.0 (SC-22d): new messages, pictures, files and stickers wait on the device with a clock when there is no connection (also across closing the app) and send by themselves when it returns, each stored exactly once; the app opens from the device's copy (offline reading, fast start); installable with PNG icons; phone layout (16px fields, keyboard resizes the page, long-press menus).
- SC-26 — Share to SelfChat (v3.4.0)
  From any Android app's share menu: pick a chat, the text lands in the composer and the files in the file tray, ready to send. Android only (installed web app); iPhones do not offer web share targets.
- SC-27 — Safety ticks (v3.4.0)
  Clock = only on this device; one tick = stored in the cloud; two ticks = also in the PC copy or the second backup.
- SC-28 — Opens ready to type (v3.4.0)
  Opening SelfChat lands in the last chat with the composer focused, also when that chat was made just before closing.

## 2026-12-07
- SC-18 — Named timeline sections (v3.2.0)
  Dividers inside a chat, named or unnamed. Add one at the end (Chat options) or above a message (message menu); click it to name or rename; × deletes it with Undo. "Copy everything below" copies every message under the divider, up to the next divider or the end, as plain text in order. Dividers are stored on the chat (`sections`), so messages are never changed. Not shown in All Messages; read-only in the split pane.
- SC-25 — Keyboard shortcut list and saner bindings (v3.2.0)
  Settings → Keyboard shortcuts, or `?` when not typing, lists every shortcut. Alt+P pins or unpins the open chat (replaces Ctrl+Alt+Shift+P). Alt+1–9 opens a chat; Ctrl+1–9 is no longer advertised because Chrome keeps it for its own tabs.
- Fix — an edit left open while something else was saved is no longer lost (v3.1.1)
  With the inline edit box open, any other save (another tab, a draft) made the box edit a discarded copy: the screen showed the edit, the disk kept the old text. The edit now applies to the live record. Present since v3.0.0.
- SC-24 — Layout adapts to any window size (v3.1.0)
  No 860px floor. Wide: two panes with a fluid sidebar (280–390px). Under 700px: one pane at a time, chat list full width, back arrow in the conversation header. Split view shows from 1000px and collapses to the one conversation below that (the choice is kept). Search bar and selection bar wrap; code blocks, file cards, inline edit, dialogs and the image viewer shrink. Tested at 360, 500, 700, 900, 1100, 1400 and 1920px.

## 2026-11-24
- SC-23 — Disk-backed storage rebuild (v3.0.0; merged into `main` on 2026-12-07)
  The local server is the only writer: every change is a checksum-chained line appended to `Documents\SelfChat Data\log.jsonl` and flushed before it is acknowledged; attachments are hash-named verified files; deletes are explicit; a broken or unreadable data folder shows a blocking error screen, never empty chats; any number of tabs with live updates; dated, verified, never-overwritten backups; import of the existing backup format with matching counts. Cross-device sync (SC-20 foundations) removed.

## Before 2026-11-24 (browser-storage versions)
- SC-20 foundations — local sync substrate, encryption, pairing, attachment packages, key rotation, erasure propagation (v2.5.0–v2.10.0; removed in v3.0.0)
- v2.4.0 — installable manifest, offline app shell, install entry point
- SC-19 — File Explorer-style message selection and drag-to-move (v2.3.1)
- SC-11 — Chat-specific notes; SC-15 — Split chat view (v2.0.0)
- SC-8 — Rename messages; SC-9 — Direct links to messages; SC-10 — Duplicate messages; SC-17 — Optional message tags (v1.7.0)
- SC-12 — Collapse long messages; SC-13 — Code blocks with copy buttons (v1.6.0)
- SC-6 — Media and file gallery; SC-7 — Search by message type; SC-14 — Filter by date range (v1.5.0)
- SC-4 — Star messages; SC-5 — Pin messages (v1.4.0)
- SC-3 — Manually reorder chats; SC-16 — Keyboard chat switcher (v1.3.0)
- SC-2 — Pin favorite chats (v1.2.0)
- SC-1 — Custom chat avatars (v1.1.0)
