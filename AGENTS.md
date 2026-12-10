# SelfChat repository instructions

## Purpose

SelfChat is a WhatsApp-like app for the desktop and the phone where every chat contains only the user. Chats separate topics such as NBA, AI tools, and soccer without creating any possibility of messaging another person.

Before changing the project, read `README.md`, `DECISIONS.md`, `FEATURE_BACKLOG.md`, and `CLAUDE_HANDOFF.md`. Treat live source as authoritative for implemented behavior, `DECISIONS.md` as authoritative for durable product and architecture decisions, `FEATURE_BACKLOG.md` as authoritative for milestone status and remaining work, and `CLAUDE_HANDOFF.md` as authoritative for implementation continuity. Do not infer project state from prior chat memory.

## Product invariants

- SelfChat never has recipients, contacts, shared chats, or social features.
- Since the SC-22 switch-over (2026-12-10) user messages live in the owner's cloud server (`cloud/`: Cloudflare Worker `selfchat` + D1, `https://selfchat.alexlcb.workers.dev`), behind the owner's one password; it is the only writer. Message content goes nowhere else except the two read-only copies: the PC copy (`Documents\SelfChat Cloud Copy`, `node server.js --copy`) and the private GitHub repo `AlexLCBranco/selfchat-backup` (every 3 hours). `Documents\SelfChat Data` is the frozen pre-cloud folder and the way back: nothing writes to it.
- Durability comes first: a change is saved only once the cloud server has stored it (only the tick means stored; a refused send goes back to the composer); never show a blank or default state when data exists or cannot be read; deletes are explicit user actions, never derived from a difference.
- Preserve the fast loop: open a chat, type, press Enter, see the message.
- Desktop and phone are both first-class (owner, SC-22). The phone work is SC-22d.
- Do not add AI responses, more accounts or users, two-writer sync, analytics, notifications, audio, or video without an explicit request. Images, stickers, and generic file attachments are established features.
- Prefer small improvements driven by observed use over speculative feature expansion.
- WhatsApp Desktop is the interaction baseline for familiar chat behaviors. When adding or changing messages, media, composer actions, search, menus, or keyboard flows, implement the ordinary expected interaction—not only a visual resemblance—and proactively check adjacent basic affordances before handoff.

## Technical shape

- The app is buildless HTML, CSS, and JavaScript.
- `index.html` owns the page structure.
- `styles.css` owns the visual system and desktop layout.
- `app.js` owns browser interaction, chat/message behavior, search, and the client side of saving (explicit operations sent to the server, live updates over server-sent events).
- `app-core.js` owns testable app behavior such as text sending (saved before shown), reply resolution, attachment-message construction, Trash undo, and selected-message copy formatting.
- `device-store.js` owns what one device keeps for itself (IndexedDB, shared by the page and the service worker): its copy of verified log records and files (offline reading, never a source of truth, never uploaded), the send queue (messages with a clock; each keeps its change ID and leaves only once the cloud confirms it), and shared items (SC-26).
- `cloud/` is the cloud server (see `cloud/README.md`): the only writer of the log, behind the login; it serves the app from `cloud/public/` (`npm run copy-app`). `cloud-client.js` is the app's side of it.
- `server.js` is the local server (127.0.0.1 only); since the switch-over it runs as the read-only PC copy (`--copy`, `pc-copy.js`), started at sign-in by the Startup shortcut. Without `--copy` it would write to its data folder: do not run it that way on `Documents\SelfChat Data`.
- `store.js` owns the append-only, checksum-chained log (`log.jsonl`), hash-named attachment files, the integrity check, the single-writer lock, and recovery points derived from the log.
- `store-core.js` owns the change operations shared by the server and the browser; `operationsForChange` refuses removals that no user action declared.
- `transfer.js` owns export and import of the JSON backup format; `backup.js` owns dated, verified, never-overwritten backups and retention; `import-backup.js` is the import command.
- `storage-core.js` owns pure state normalization used by the interface.
- `service-worker.js` and `manifest.webmanifest` provide the installable app shell, the share target and background send of the queue; `/api/` requests are never cached.
- The cloud server is the only source of truth. The browser keeps no authoritative copy. The PC copy keeps its own dated backups in `Documents\SelfChat Cloud Copy Backups`.

## Verification

For every code change, run at least:

```powershell
node --check app.js
node --check app-core.js
node --check server.js
node --check store.js
node --check store-core.js
node --check transfer.js
node --check backup.js
node --check import-backup.js
node --check storage-core.js
node --check service-worker.js
node --check cloud-client.js
node --check pc-copy.js
node --check device-store.js
npm test
cd cloud; npm test
```

For behavior changes, run `node server.js`, exercise the changed flow in a browser, check persistence after reload when relevant, and inspect browser errors. Report only checks that actually ran.

Before handing off a familiar WhatsApp-like interaction, perform a brief parity pass for obvious click, keyboard, close/cancel, preview, and reload behavior so the user does not have to identify basic usability omissions.

## Reporting

- Include the current visible SelfChat version in every implementation or verification report to the user.
- Read the version from the live source rather than relying on prior chat memory.
- After every application change, include a clickable link to the deployed SelfChat version. Clearly say when a change has not been deployed yet; do not present the production link as containing an undeployed build.
- Clearly distinguish whether work is implemented, tested, committed, pushed, and deployed. Never imply that one state guarantees another.

## Context maintenance

- After every implementation milestone, update `FEATURE_BACKLOG.md` with completed milestones and remaining work.
- After every implementation milestone, update `CLAUDE_HANDOFF.md` with implementation results, checks that actually ran, blockers, and next steps.
- Record material architectural decisions in `DECISIONS.md`; also update it for material product, privacy, storage, or deployment decisions.
- Keep recorded decisions concise and include the reason.
- If a new request contradicts an existing decision, flag the conflict and record the replacement after the user decides.
- Keep temporary narration out of durable context, but preserve the implementation facts needed for another Codex or ChatGPT session to continue without manual transfer.

## External actions

For an explicitly authorized development task or milestone, proceed autonomously through implementation, testing, debugging, documentation, and routine Git synchronization. Do not request repeated approval for routine steps already covered by the task, do not pause between independently necessary technical steps, and do not require separate confirmation for ordinary commits or pushes. After the work is complete and verified, automatically commit and push the approved implementation and its updated backlog, handoff, and applicable decisions to the existing SelfChat GitHub repository.

This standing authorization covers routine development, GitHub synchronization, and code deploys to production. Production is the Cloudflare Worker `selfchat` (`https://selfchat.alexlcb.workers.dev`, from `cloud/`: `npm run copy-app`, then `npx wrangler deploy`). The old Vercel site (`selfchat-home.vercel.app`) was retired on 2026-12-10. It does not authorize new features or work outside the user's approved scope. Never claim GitHub is synchronized unless the push succeeds and the remote branch is verified at the pushed commit. Keep Git commits, pushes, deployments, and production verification as separate reported states.

After an explicitly authorized development task is complete, automatically deploy its code to the Cloudflare Worker without requesting separate deployment approval only when all required tests pass (root `npm test` and `cd cloud; npm test`), existing functionality and user data are preserved, no unresolved critical defects remain, and the deployment stays within the approved feature or milestone scope. Verify the production deployment and report its status. If deployment fails, report the failure and preserve the last working production version.

The standing deploy permission covers code only. Ask the owner first, every time, for: D1 migrations (`wrangler d1 migrations apply`), any script or command that changes stored data (for example `cloud/scripts/migrate.mjs upload`, imports, direct D1 writes), and any secret change (`wrangler secret put`/`delete`, GitHub repo secrets, reader tokens).

Require explicit approval for destructive or irreversible operations; changes that may erase, corrupt, or incompatibly migrate existing user data; authentication, encryption, security, or privacy-boundary changes; enabling cloud synchronization or transmitting existing message content; new infrastructure, credentials, paid services, or unexpected costs; material architectural changes; new remote repositories; and work outside the authorized feature or milestone. For these exceptions, complete safe local work and report the approval needed instead of deploying automatically. Respect Codex's actual permission and sandbox restrictions and never attempt to bypass them.
