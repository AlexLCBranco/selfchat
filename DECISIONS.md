# SelfChat decisions

This file records material decisions that future chats must preserve unless the user explicitly replaces them.

## 2026-11-04 — Initial product

- SelfChat imitates the familiar two-column WhatsApp desktop layout.
- Every chat contains only the user; chats exist to separate topics, not people.
- The initial examples are NBA, Claude / Codex, and Soccer.
- The primary experience is desktop and keyboard-first.

Reason: the user already rambles to himself in WhatsApp Desktop and wants the same low-friction interaction without any risk of sending a message to another person.

## 2026-11-04 — Version 0.1 scope

**Superseded for media and attachments by the 2026-11-05 image decisions and the 2026-11-13 v1.0 interaction decision.** The historical v0.1 scope remains recorded below.

Version 0.1 includes chat creation, renaming and deletion; text message creation, editing and deletion; current-chat search; local persistence; and JSON backup/restore.

Version 0.1 excludes other users, AI replies, accounts, cloud sync, voice notes, images, reactions, reminders, analytics, and elaborate organization.

Reason: real usage should generate improvement ideas organically. The first version should remain small enough to evaluate honestly.

## 2026-11-04 — Local-first storage

**Superseded by the 2026-11-13 unified local database decision.** `selfchat-data-v1` remains only a legacy migration and rollback source for this storage version.

Chats and messages live in browser local storage under `selfchat-data-v1`. Vercel hosts only static application assets and does not receive message content.

Reason: privacy and simplicity matter more than cross-device sync for the first version.

## 2026-11-04 — Buildless implementation

The app uses plain HTML, CSS, and JavaScript with a dependency-free Node static server.

Reason: the codebase should remain easy to understand, modify, and deploy without framework or package-management overhead.

## 2026-11-05 — Persistent Codex project

The authoritative project folder is `C:\Users\alexc\Documents\Codex\SelfChat`. Multiple Codex chats may work from this folder, while `AGENTS.md` and this file preserve shared context.

Reason: repository files are a more reliable source of truth than expecting separate AI conversations to remember prior decisions.

## 2026-11-05 — Local image stickers and sticker creation

SelfChat supports a small built-in sticker pack plus stickers created by choosing, pasting, or dropping an image. Sticker image bytes live in the same local attachment store as image messages, and JSON backups include both. The original statement that sticker metadata remains in `selfchat-data-v1` is superseded by the 2026-11-13 unified local database decision. The hosted application does not upload or transmit sticker content.

This replaces the earlier emoji, caption, and color sticker creator, which did not match the user's meaning of WhatsApp stickers.

Reason: the intended workflow is saving and sending expressive image stickers made from personal images and memes, like WhatsApp.

## 2026-11-05 — Local image messages

SelfChat supports image messages from the file picker, clipboard/screenshot paste, and drag-and-drop. Clicking a sent image opens it in a full-screen viewer. Image bytes and message metadata are stored in the unified browser IndexedDB database; JSON backups include the image data. The original split-storage statement is superseded by the 2026-11-13 unified local database decision. Nothing is uploaded or transmitted by the hosted application.

This replaces the earlier version 0.1 exclusion of images and the later statement that general image attachments remain out of scope.

Reason: screenshots and images are part of the user's everyday self-chat workflow, and IndexedDB provides enough local capacity without weakening the privacy boundary.

## 2026-11-05 — Local development port

The authoritative local SelfChat URL is `http://127.0.0.1:47832`.

Reason: an older process continued serving a stale build on the previous port, preventing the current image-message interface from reaching the browser.

## 2026-11-05 — Stable production domain

The canonical production URL is `https://selfchat-home.vercel.app`. It is attached to the Vercel project so future production deployments automatically update the same URL.

Reason: users need a memorable browser URL that consistently points to the latest production version rather than a deployment-specific address.

## 2026-11-05 — Ongoing production deployment authorization

The user explicitly authorizes deploying requested SelfChat implementation changes to `https://selfchat-home.vercel.app` as part of normal handoff, unless the user revokes that authorization or a deployment would include a materially different external action.

Reason: the live website is the user's working copy, and requiring a separate deployment confirmation for every completed change wastes time and makes ordinary refreshes appear ineffective.

## 2026-11-05 — WhatsApp interaction baseline

For familiar chat interactions, WhatsApp Desktop is the default usability baseline. SelfChat should include the ordinary expected click, keyboard, preview, navigation, and close behavior unless a product invariant or explicit decision says otherwise.

Reason: familiar behavior should work without requiring the user to discover and report each missing basic affordance.

## 2026-11-07 — Single active tab and recovery snapshot

Only the newest SelfChat tab is interactive; another open tab must explicitly take over before it can be used. State writes merge with a local recovery snapshot and deletion tombstones so a stale or older tab cannot silently erase newer messages.

Reason: multiple independently writable tabs can overwrite browser-local state with an older in-memory copy.

## 2026-11-07 — Rolling on-device recovery points

**Superseded by the 2026-11-13 unified local database decision.** SelfChat now keeps at most one point per day for 30 days instead of 25 per-change points.

SelfChat keeps up to 25 automatic recovery points in browser IndexedDB and exposes recent points in Data settings. Message and chat deletion retains associated local image bytes so a recovery point can restore the complete message. Import preserves existing local image records and creates a pre-import recovery point. Manual JSON export remains the protection against clearing all browser site data.

Reason: a single mirrored local-storage value cannot recover earlier state after an accidental deletion, bad import, or corrupted write.

## 2026-11-08 — Transactional local data foundation

**Superseded by the 2026-11-13 unified local database decision.** The append-only operation log and materialized-projection architecture were removed; the historical design remains recorded below.

SelfChat uses the versioned `selfchat-local-v1` IndexedDB database for chats, messages, per-chat drafts, attachment references, materialized projections, deletion records, and an append-only operation log. Migration creates and verifies a complete on-device backup, builds deterministic projections, validates IDs and attachment availability, and activates the database only after all checks pass. The legacy `selfchat-data-v1` value, image database, and recovery snapshots are not cleared or destructively rewritten and remain rollback sources.

Reason: transactional writes and immutable operations prevent fragile whole-state overwrites while preserving a safe, repeatable fallback path.

## 2026-11-08 — Merge-only import and recovery

JSON import and recovery restore merge records by stable entity IDs. Repeated imports are idempotent, and records missing from an import are never interpreted as deleted. Moving and deletion remain distinct operation types, with deletion records retained for a future Trash interface.

Reason: backups and interrupted workflows must not erase newer local data or create duplicates.

## 2026-11-08 — Local plaintext now, encrypted sync later

SelfChat data remains plaintext inside the current browser profile and is not transmitted by the hosted application. Future encrypted sync is planned but is not implemented in this milestone.

Reason: this milestone strengthens local durability without expanding the privacy boundary or introducing network storage.

## 2026-11-08 — Explicit authorization for deployment and pushes

**Superseded by the 2026-11-18 low-interruption development authorization for routine commits and pushes, and by the 2026-11-18 automatic production deployment authorization for qualifying releases.**

Git pushes and production deployments require explicit user authorization. This replaces the 2026-11-05 standing production deployment authorization.

Reason: external changes must remain deliberate while the storage rebuild is validated locally.

## 2026-11-08 — Recoverable deletion and explicit permanent deletion

**Partially superseded by the 2026-11-13 unified local database decision.** Recoverable Trash behavior remains authoritative, but deletion no longer depends on an append-only operation log.

Message and chat deletion creates a full-fidelity Trash record through a distinct append-only operation. Restore, move, individual permanent deletion, and Empty Trash are separate explicit operations; missing imported records never imply deletion. Restores keep stable IDs and creation dates, use the original chat when available, and otherwise place individual messages in the permanent Unsorted chat. Attachment bytes are retained conservatively while any live message, Trash item, sticker, recovery point, or migration backup can reference them.

Reason: ordinary organization must remain reversible, transactionally durable, and safe across retries, imports, reloads, and interrupted operations.

## 2026-11-08 — Milestone 3 retrieval and data trust

Version 0.9 adds local cross-chat message search, contextual in-chat result navigation, safe clickable HTTP(S) links without remote previews, and complete selection controls for move, Trash, and cancel. Social messaging features remain excluded.

Reason: finding and organizing existing self-chat content is an ordinary desktop workflow and should not require cloud services or expand the privacy boundary.

## 2026-11-08 — Point-in-time recovery

Recovery points replace the active local projection with the selected historical state after first saving the current state as a new recovery point. Backup import remains merge-only and idempotent.

This replaces the 2026-11-08 decision that recovery, as well as import, is merge-only.

Reason: the previous recovery action claimed to restore a point in time while tombstones and newer records could prevent that restoration. The interface and storage behavior must agree.

## 2026-11-08 — Targeted permanent device erasure

**Updated by the 2026-11-13 unified local database decision.** The permanent-erasure guarantee remains authoritative, but matching operation-log removal no longer applies because the operation log was removed.

Permanent deletion removes the selected chat or message from live data, Trash, matching operation history, recovery points, legacy rollback sources, migration backups, and unreferenced local attachment bytes. Append-only history remains the default for ordinary changes but does not override an explicit permanent-erasure request.

This narrows the append-only and legacy-retention decisions for explicitly purged entities.

Reason: a control labeled permanent deletion must not silently retain plaintext copies elsewhere in the browser.

## 2026-11-09 — Attachment self-repair

Version 0.9.1 checks attachment references at startup and restores only missing or corrupt local blobs from the verified on-device migration backup. Healthy attachment records are never replaced, and repair does not transmit content or change message metadata.

Reason: migration preserved a complete local image backup, so an unavailable live image should recover automatically when that verified copy still exists.

## 2026-11-09 — Missing attachments do not block migration

Version 0.9.2 migrates structurally valid chats and messages even when an attachment blob is unavailable, then runs attachment repair after transactional storage activates. IndexedDB schema upgrades also reconcile missing stores and indexes from incomplete earlier setup attempts.

Reason: rejecting the complete transactional migration leaves SelfChat permanently in legacy fallback and prevents the verified attachment backup from being consulted. Preserving message metadata while repairing blobs is safer than blocking all transactional storage.

## 2026-11-13 — Unified local database and backup model

The `selfchat-unified-v1` IndexedDB database is the active source of truth for chats, messages, drafts, Trash, daily snapshots, stickers, and attachment blobs. Message metadata and new attachment blobs commit in one transaction. Saves write changed records only, and recovery keeps at most one point per day for 30 days. The operation log and per-change recovery model are removed.

First-run migration copies and count-verifies v0.9.2 data before activation. Legacy sources remain untouched for this storage version and are used only for migration, rollback, attachment repair, and targeted permanent erasure. Manual JSON backups remain compatible with v0.9.2, while supported browsers can also write full local folder backups after significant changes and at least daily.

Reason: one transactional source of truth reduces split-storage failure modes and write amplification while preserving zero-loss migration, local privacy, recoverability, and backward-compatible backups.

## 2026-11-13 — Version 1.0 interaction scope

SelfChat supports replies with quoted context, generic local file attachments through picker, paste, and drag-and-drop, and clean chronological copying of selected messages. Reply previews track edited and moved originals and remain informative when the original is in Trash or permanently deleted. Files show name and size and offer local open and download actions; their bytes are stored and backed up with other attachments. Audio and video receive no special players.

This supersedes the earlier blanket exclusion of attachments while preserving the exclusions for other users, AI replies, accounts, cloud sync, analytics, and notifications.

Reason: these are familiar WhatsApp-like self-chat workflows that improve context and local information capture without expanding the privacy boundary or adding social features.

## 2026-11-14 — Local custom chat avatars

SelfChat supports optional user-selected image avatars for chats while retaining emoji icons as the default and fallback. Avatar images are center-cropped to a compact local raster, stored in the unified attachment store, and included in backup, recovery, Trash restore, and permanent-erasure behavior. Creating and changing an avatar remains separate from the message capture loop.

Reason: visual chat recognition is useful in a topic-heavy desktop sidebar, and the existing local attachment model supports it without adding recipients, network transmission, or capture-time friction.

## 2026-11-14 — Persistent favorite chat pins

SelfChat allows any number of chats to remain pinned at the top of the sidebar until explicitly unpinned. Pinned and unpinned groups each retain latest-activity ordering. Pin state is local, included in backup and recovery data, and restored with a chat from Trash.

Reason: stable access to important topic chats reduces navigation effort without changing the message-capture loop; a local topic organizer does not benefit from WhatsApp's three-chat limit or temporary pin durations.

## 2026-11-14 — Manual chat order and keyboard navigation

Chats can be dragged or moved from their sidebar menu within the pinned or unpinned group. A group's existing activity order remains the default until the user manually arranges it; new chats appear first in a manually arranged unpinned group. `Ctrl+[` and `Ctrl+]` cycle through the visible chat order, while `Ctrl+1` through `Ctrl+9` open a chat directly.

Reason: explicit ordering and direct keyboard navigation make a growing topic list predictable without adding organizational work to message capture.

## 2026-11-14 — Starred and permanently pinned messages

Individual messages can be starred for retrieval from Chat Options or pinned indefinitely to a navigable banner above their chat. Multiple message pins are allowed. Star and pin metadata follows a message when moved, survives full-fidelity Trash restoration, and is included in backups and recovery points.

Reason: stars support later retrieval while pins keep active references immediately visible; both are optional actions after capture and preserve the fast send loop.

## 2026-11-14 — Unified chat retrieval controls

Each chat exposes a local gallery for images, generic files, and safe HTTP(S) links. In-chat search can combine text with message-type and inclusive date-range filters while retaining contextual navigation through the message stream.

Reason: media browsing and structured search solve the same retrieval problem and can share the existing local-only message and attachment model without introducing remote previews or indexing services.

## 2026-11-14 — Long-message and fenced-code presentation

Long text messages collapse automatically in the interface and can be expanded without modifying their stored content. Triple-backtick fenced blocks render as local code panels with optional language labels and copy buttons; the original plain message remains authoritative for editing, copying, backup, and search.

Reason: large prompts and reusable code should remain easy to capture as plain text while becoming faster to scan and reuse afterward.

## 2026-11-14 — Optional post-capture message organization

Messages may receive an optional display title and up to ten local tags after sending. Tags participate in in-chat retrieval. Messages can be duplicated while preserving reusable content, titles, tags, and attachment references but clearing reply, edit-history, star, and pin state. Direct message links use URL fragments so message IDs are not sent to the static host.

Reason: reusable prompts and notes benefit from lightweight organization, but none of it should add fields or decisions to the capture loop.

## 2026-11-14 — Chat notes and paired desktop view

Each chat can store an optional local note outside the message stream. Notes live on the chat record, use the existing local persistence and backup lifecycle, and remain separate from message capture. Desktop split view shows a read-only companion conversation beside the active chat; the companion can be changed, closed, or swapped into the primary composer while preserving the paired view.

Reason: stable project context should not need to masquerade as a message, while side-by-side reference should remain available without duplicating the full composer and attachment workflow or weakening the single active-chat model.

## 2026-11-14 — Derived global message view

SelfChat provides a permanent read-only All Messages view that derives one chronological timeline from the existing messages in active chats. Consecutive messages are grouped by their originating chat, and each message links back to its unchanged source record; Global View is never stored or managed as a chat.

Users may hide individual chats from All Messages through local visibility metadata. Hidden chats remain active and unchanged everywhere else, remain available in the visibility manager, and new chats are visible by default.

Reason: cross-topic review and exact-message navigation should be fast without duplicating local content, changing chat counts, or weakening the existing storage and privacy model.

## 2026-11-17 — File Explorer-style message movement

Messages can be selected individually, by Ctrl/Shift click, or with the existing timeline marquee, then dragged as one set onto a sidebar chat. An image message is selected and moved as one complete message with its image, caption, reply context, timestamp, and metadata; the separate image-copy control remains available for copying only the image. Dragging reuses the established move operation, preserves message IDs, timestamps, metadata, and persistence, and also works from All Messages without changing its derived-view model. This narrowly replaces the earlier “read-only” description of All Messages: it still owns no records and has no composer, but may invoke the same explicit move action on source messages.

Reason: moving captured thoughts between topic chats should be as direct and predictable as moving selected files between folders, without adding permanent controls or changing storage semantics.

## 2026-11-17 — Shared installable offline app foundation

SelfChat uses its web app manifest and service worker as the shared installable offline shell for the approved Windows and mobile initiatives. Installation reuses the browser-local data for the same origin and does not introduce synchronization, accounts, or message transmission. Platform packaging and mobile interaction work remain separate milestones.

Reason: strengthening the existing buildless PWA foundation is reversible and preserves local capture while avoiding premature platform forks or a privacy-boundary change.

## 2026-11-18 — Repository-native development continuity

**Updated by the 2026-11-18 low-interruption development authorization and the later automatic production deployment authorization.** Routine commits, pushes, and qualifying deployments for an explicitly authorized development task no longer require separate approval.

`FEATURE_BACKLOG.md` is the persistent source of truth for milestone status and remaining work, while `CLAUDE_HANDOFF.md` is the persistent source of truth for implementation details, verification results, blockers, next steps, and production verification. Live source remains authoritative for actual behavior, and this file remains authoritative for material product, architecture, privacy, storage, and deployment decisions. Every implementation updates both continuity files and reports Implemented, Tested, Committed, Pushed, Deployed, and Production verified as separate states.

Reason: Codex and ChatGPT sessions must be able to continue from repository history without the user manually transferring implementation reports or risking confusion between local work and released work.

## 2026-11-18 — Low-interruption authorized development

An explicitly authorized development task authorizes autonomous implementation, testing, debugging, documentation, and routine commits and pushes to the existing SelfChat GitHub repository. Separate confirmation is not required for ordinary commits or pushes within that scope. This standing authorization does not approve new features, production deployment, destructive operations, deletion of existing user data, credentials or access changes, security-sensitive changes, unexpected costs, material architectural changes, or bypassing Codex permission and sandbox restrictions.

This decision's requirement for separate production-deployment approval is superseded by the automatic production deployment authorization below. GitHub synchronization may be reported only after a successful push and remote-branch verification.

Reason: approved milestones should proceed without repetitive workflow interruptions while preserving deliberate approval boundaries for scope expansion, risk, cost, architecture, sensitive access, data loss, and production release.

## 2026-11-18 — Automatic production deployment authorization

An explicitly authorized SelfChat development task authorizes Codex to implement the approved scope, run all required automated and browser checks, fix discovered issues, update the backlog and handoff, commit and push verified changes, deploy the completed milestone to the existing SelfChat Vercel production project, and verify production. Routine qualifying deployments do not require separate approval.

Automatic deployment is permitted only when all required tests pass, existing functionality and user data are preserved, no unresolved critical defects remain, the release stays within the explicitly approved feature or milestone, and the target is the existing SelfChat Vercel project. A deployment failure must be reported without replacing the last working production version.

Separate approval remains required for destructive or irreversible operations; changes that may erase, corrupt, or incompatibly migrate existing user data; authentication, encryption, security, or privacy-boundary changes; enabling cloud synchronization or transmitting existing message content; new infrastructure, credentials, paid services, or unexpected costs; material architectural changes; and work outside the authorized scope. Safe local work may continue for these exceptions, but Codex must report the approval needed rather than deploy automatically.

Every task report and persistent GitHub handoff distinguishes Implemented, Tested, Committed, Pushed, Deployed, and Production verified. This decision supersedes the prior requirement for separate approval of every production deployment and does not authorize unrequested features.

Reason: the production app is the user's working copy, and routine verified releases should reach it without an extra approval round while data, privacy, security, cost, architecture, and scope changes retain deliberate gates.

## 2026-11-18 — SC-20 local synchronization foundation

`selfchat-unified-v1` remains the active local source of truth and advances non-destructively to IndexedDB schema version 2. Each browser profile and origin receives one random local device ID and a monotonic Lamport counter. Entity puts and deletes for chats, messages, stickers, drafts, Trash, attachment references, and synchronized organization preferences append immutable operations in the same transaction as the materialized local records. Existing profiles receive a one-time bootstrap operation set without rewriting their content.

Operation IDs combine device ID and counter. Merge is idempotent by operation ID; total order is counter, then binary device ID, then operation ID. The highest ordered operation for the same store and entity is the deterministic conflict winner. Attachment operations contain only reference metadata; blob bytes remain in the attachment store. Explicit permanent erasure also removes matching local operation history.

This milestone adds no backend, transport, account, authentication, device enrollment, encryption, remote-operation application, or blob transfer. Active-chat selection and backup bookkeeping remain device-local. SC-20 remains incomplete until those privacy and transport boundaries are separately implemented and verified.

Reason: durable local causality and deterministic convergence must exist before network synchronization, while preserving current data, offline capture, the unified transactional model, and the existing privacy boundary.

## 2026-11-18 — SC-20 encrypted envelope and enrollment boundary

Each local profile receives one random 256-bit sync key plus per-device P-256 signing and key-agreement credentials. Enrollment is authorization by an already trusted device: the requester signs its profile-bound request, the authorizer verifies possession, wraps the profile key using ephemeral ECDH with HKDF-SHA-256 and AES-256-GCM, and signs a short-lived grant. The accepting device must verify the grant against an independently trusted authorizer signing key.

Operation batches use AES-256-GCM with the profile key, authenticate profile ID, device ID, sequence, creation time, and operation IDs as additional data, and carry a device signature over the complete encrypted envelope. Receivers reject wrong-profile, invalid-signature, mismatched-content, and stale-sequence envelopes before application.

The backend boundary is a transport-neutral interface for encrypted envelopes and encrypted attachment chunks. It is unconfigured and disabled by default. Version 2.6.0 adds no endpoint, backend instance, account, pairing UI, remote operation application, blob transfer, or message transmission. Local plaintext storage remains unchanged; the sync key and private credentials stay inside the same browser-local privacy boundary until explicit pairing is implemented.

Reason: encryption and device authorization must be specified, persisted, and adversarially tested before any backend can receive user data or any remote operation can modify the local projection.

## 2026-11-18 — SC-20 direct pairing and transactional remote application

SelfChat exposes a direct-transfer pairing ceremony in Data settings. An existing device creates a signed ten-minute invitation and verification code; the joining device returns a signed request; the existing device returns a short-lived encrypted grant. The user compares the same code on both devices. Pairing text moves only through an explicit user copy/paste action, and no application transport or account is introduced.

Paired devices can manually exchange signed encrypted operation envelopes for testing. On receipt, SelfChat verifies the profile, authorized unblocked signer, monotonic envelope sequence, immutable operation identity, supported stores and actions, entity/value consistency, and the exclusion of device-local metadata. It then stores fresh operations, applies only deterministic conflict winners, advances the Lamport clock, and commits the replay cursor in one IndexedDB transaction. Normal record deletion propagates through the same winner rule.

Device blocking is intentionally local in v2.7.0 and is labeled as such. It rejects future envelopes on that browser but does not claim cryptographic revocation because the blocked device still knows the shared profile key. Automatic transport, key rotation, attachment chunks, permanent-erasure tombstones, and compaction remain disabled or unimplemented.

Reason: the enrollment and remote-application boundary must be usable and transactionally testable before backend selection, while revocation limitations must stay explicit rather than creating a false security guarantee.

## 2026-11-18 — SC-20 encrypted attachment packages

Attachment transfer is first exposed as an explicit local file package rather than automatic network transport. A package combines the existing signed encrypted operation envelope with current winning attachment references from that device. Blob bytes are split into independently authenticated AES-256-GCM chunks, and the device signs the manifest, sealed whole-file integrity metadata, and every ciphertext chunk. Filenames and MIME types remain inside the encrypted operation envelope rather than the outer chunk manifest.

Import accepts only the authorized unblocked device and matching sync profile, requires exactly one bundle for every current attachment put reference, verifies chunk count, order, length, AEAD authentication, signature, reference size, and reconstructed SHA-256 digest, and performs no IndexedDB mutation until all bundles pass. Winning blobs then commit atomically with operations, materialized records, logical clock, and replay cursor. Version 2.8.0 adds no endpoint, account, background transfer, or automatic transport.

Reason: attachment integrity and transactional no-partial-commit behavior must be proven independently of backend selection, while an explicit direct-transfer package lets paired-device behavior be exercised without expanding the hosted application's transmission boundary.

## 2026-11-18 — SC-20 profile-key rotation and durable revocation

Device revocation advances the existing sync profile to a strictly monotonic key epoch and generates a signed rotation package. The new random AES-256 profile key is wrapped independently through ephemeral ECDH, HKDF-SHA-256, and AES-GCM for each retained authorized device. Revoked and previously blocked devices receive no wrapped grant. Rotation packages preserve the existing profile ID and trusted device identities, reject unknown, omitted, substituted, revoked, stale, or skipped-epoch device state, and can be accepted only when signed by a currently authorized unblocked device.

Operation envelopes and attachment bundles authenticate the profile-key epoch and are rejected when they use an older or different epoch. Enrollment grants carry the current epoch so a newly paired device joins the active key generation. Rotation metadata and durable revocation state persist locally without rewriting chats, messages, attachments, Trash, snapshots, or operation history. Distribution remains an explicit copy/paste action; automatic transport and backend infrastructure remain disabled.

Reason: local blocking did not remove a device's knowledge of the shared key. Per-device wrapping of a replacement key creates actual forward revocation while retaining the existing direct-transfer privacy boundary and non-destructive local storage model.

## 2026-11-18 — SC-20 content-free permanent-erasure propagation

Permanent deletion retains a minimal anti-resurrection marker containing only a stable entity ID, entity type, and erasure time. These markers are encrypted inside a signed current-epoch erasure envelope with a replay sequence independent from ordinary operation envelopes. Receivers require an authorized unblocked signer, validate a strict marker-only schema, and purge matching live records, Trash, drafts, snapshots, attachments, legacy copies, and operation history before advancing the erasure replay cursor.

Retained markers filter later imports, recovery restores, local commits, state replacements, ordinary encrypted updates, and attachment packages so older data cannot recreate an erased record. Related message and attachment IDs discovered during purge also receive markers. Version 2.10.0 keeps manual copy/paste transport and the existing IndexedDB schema; it adds no endpoint, account, automatic transport, or cloud persistence.

Reason: a normal synchronized delete can lose to older or delayed state, while permanent erasure must remain irreversible across authorized devices without sending message content or weakening the browser-local privacy boundary.

## 2026-11-24 — Storage rebuild: the local server writes everything to disk (v3.0.0, SC-23)

Replaces the browser-storage decisions above (IndexedDB as source of truth, single-tab lock, automatic folder backup, SC-20 sync). Spec: `REBUILD_SPEC.md`.

- **Architecture.** `server.js` (127.0.0.1 only) is the only writer. Data lives in `Documents\SelfChat Data` as an append-only, SHA-256 checksum-chained `log.jsonl` plus hash-named attachment files. A change is acknowledged only after its line is written and fsynced; the interface shows a message only after that acknowledgement. Reason: the browser could clear or hide IndexedDB data, and in-page code cannot guarantee durability.
- **Explicit deletes.** The browser sends explicit operations. Saving refuses any record that disappeared without a user action declaring it (`operationsForChange`), so a wrong in-memory state can never become a deletion. Restoring a recovery point is an explicit user action that appends deletes; the log keeps every earlier version.
- **Failure behavior.** An unreadable folder, a non-SelfChat folder, a missing log or a broken checksum chain gives a blocking error screen with the reason and the folder path; the server refuses writes. Default chats appear only when the data folder did not exist. An incomplete final line (a write that was never acknowledged) is moved to `interrupted-write-*.bin` and cut from the log on startup; this is the only time the log file is shortened, and it is reported in the status panel.
- **Multiple tabs.** The single-tab lock was removed; every tab receives live updates. The active chat is a per-browser view preference in localStorage.
- **Backups.** Dated files in `Documents\SelfChat Backups` (changeable in Settings), written at start if anything changed and at most hourly while there are changes, never overwritten, re-read and verified. Retention, approved by the owner ("anything after like 2 weeks is insanely outdated"): newest per day for 30 days plus newest 5 from today; only SelfChat-named files are deleted.
- **Delete permanently / Empty Trash** hide items from SelfChat and from future backups; the text stays in the log and earlier backups. Owner's choice, to keep the log append-only.
- **Recovery points** are derived from the log: start of each active day (30 days) and before each restore.
- **Sync dropped.** The owner uses one desktop; SC-20 code (`sync-crypto.js`, `sync-backend.js`, pairing UI) was removed and recorded as idea I-1.
- **Hosted site.** `selfchat-home.vercel.app` is left on v2.10.0, untouched. Its data is separate. Decide later whether to retire it.
- **Import** of the existing backup format merges by stable ID, never deletes, and prints matching counts; it is the gate for switching.
- **Interface** was ported, not rewritten: rendering and interaction code is unchanged; only the storage layer and storage-related text changed.

## 2026-12-07 — No installable Windows application (SC-21 dropped)

SC-21 is removed from the backlog on the owner's instruction. SelfChat is used in a normal Chrome tab, with the local server starting at sign-in. The manifest and service worker stay as they are; no Windows packaging or app-window work is planned.

Reason: on 2026-12-01 the owner found a separate app window inconvenient and went back to a Chrome tab, and the server already starts on its own.

## 2026-12-07 — Sections are stored on the chat, not as messages (v3.2.0, SC-18)

A section divider is `{ id, name, at }` in the chat record's `sections` list. It is shown before every message created after `at`; "above a message" means one millisecond before that message. Dividers are not messages: they never appear in message counts, previews, search, copy, All Messages, or Trash, and changing them writes only the chat record.

Reason: deleting, moving, editing or restoring messages can never disturb a divider, and backups, import, recovery points and chat Trash carry dividers with the chat without any new storage or format.

## 2026-12-07 — Shortcut bindings (v3.2.0, SC-25)

Alt+1–9 opens a chat and Alt+P pins or unpins the open chat. Ctrl+1–9 still works where the browser lets it reach the page (an installed app window) but is not listed, and Ctrl+Alt+Shift+P is removed. The shortcut list (Settings, or `?` when not typing) names only bindings covered by an automated test.

Reason: the owner uses SelfChat in a normal Chrome tab, where Chrome keeps Ctrl+1–9 for switching its own tabs.

## 2026-12-07 — Layout adapts to the window (v3.1.0, SC-24)

The layout has no minimum width. From 700px it is two panes with a fluid sidebar; below 700px it shows one pane at a time (chat list, or conversation with a back arrow), and the conversation is the default pane. Split view needs 1000px and collapses to the one conversation below that without forgetting the chosen chat. This is for narrow desktop windows; the product stays desktop-first and this is not the mobile experience (SC-22).

Reason: the owner keeps SelfChat in a Chrome tab beside other windows, and the 860px floor cut off the composer in narrow windows.

## 2026-12-09 — SelfChat goes to the phone through a cloud source of truth (SC-22, planned, not built)

The owner wants SelfChat on his phone, away from home with the PC off, free, with full functionality, and without ever losing a message or image. Decided: a cloud server on Cloudflare's free plan becomes the only writer (same append-only, checksum-chained log; verified attachment files), behind a login; the PC keeps a verified full copy and its dated backups; the phone can send while offline through a send-only queue; there is no permanent delete. Full spec in `FEATURE_BACKLOG.md` ("SC-22 spec").

This will replace "messages stay on this PC", "no accounts or cloud" and "desktop-first". They remain in force until the switch-over batch (SC-22c), which needs the owner's approval at that moment. Two-writer sync (I-1) stays rejected.

Reason: a phone away from a switched-off PC cannot reach data that exists only on that PC. Reaching the PC remotely (Tailscale) was rejected because the PC is usually off; full offline editing on the phone was rejected because two writers merging is the complexity the app had when it lost messages.

## 2026-12-09 — SC-22a design changes accepted, with conditions (SC-22, not built)

SC-22a found that two things do not fit 10 ms CPU per request on the Cloudflare free plan: one record over ~300 KB (the owner's 1.7 MB import record) and attachments stored as D1 BLOBs. The owner accepted both changes with conditions:

- **No record over 100 KB** (owner, 2026-12-10, replacing the 256 KB first accepted: on the real free plan a 200 KB record took up to 12 ms CPU, so 256 KB would miss the 5 ms aim; 100 KB is about 50 pages of text). A message refused for size stays in the composer with a clear error and an offer to send the text as a file attachment instead; it is never dropped.
- **Imports and restores over 100 KB go in parts of at most 100 KB, all or nothing:** staged, invisible until one final commit record, resumable after a cut connection, and tested with the connection cut in the middle.
- **Migration is verified message by message and attachment by attachment,** because the cloud log will not be byte-identical to the PC log.
- **Attachments are stored in D1 as base64 text** in 1 MB chunks, behind one storage interface so moving between D1 and R2 later is a copy job. The app warns when storage is half full.
- **Headroom:** aim for 5 ms CPU per request on the real free plan; if a log page is above that, the page size goes down. Measured 2026-12-10: log pages bounded to 256 KB of data and attachment chunks of 256 KB, one per request, stay at 3 ms or less.

Reason: these keep the owner's requirements (free, no loss) on the free plan's CPU limit without giving up all-or-nothing changes or verified migration.

## 2026-12-10 — Attachments in D1 only; new messages show at once with a clock (SC-22, owner decisions)

- **Attachments are stored in D1 only for now,** as base64 text in chunks (256 KB per chunk, one chunk per request, the SC-22a setting). R2 is not used, and checking whether R2 asks for a payment card is dropped. All attachment access goes through one storage interface (put, get, verify, list, usage), so a later move to R2 is a copy job with no change elsewhere.
- **A new message is shown at once with a clock and gets its tick when the server confirms it stored it,** on the desktop as well as the phone. If the tab is closed while any message still shows the clock, the browser warns first. This replaces, from the switch-over (SC-22c) on, the v3.0.0 rule that the text stays in the composer until the server acknowledges it (2026-11-24 entry). "Sent means stored" is unchanged: only the tick means stored. A send the server refuses (for example over 100 KB) is not shown as sent: the message goes back to the composer with the error.

Reason: R2 is not enabled on the owner's account and D1 already fits the free plan's limits for the owner's attachments. A send from Brazil takes about 0.5 s to confirm (D1 has no South American location), which is too slow for the fast type-Enter-see loop if the message waits for the server.

## 2026-12-10 — Cloud server shape (SC-22b, built and tested locally, not deployed)

- **Lives in `cloud/`,** its own package (wrangler), separate from the local app. The request handler (`cloud/src/app.js`) has no Cloudflare-only imports, so it is also tested in Node with faults injected. Reason: a crash half-way through a write and a daily cap cannot be produced on demand in the real runtime.
- **Login:** one password, stored only as a PBKDF2 hash in the Worker secret `OWNER_PASSWORD_HASH`; no password set means no login at all. Sessions are random tokens in an HttpOnly, Secure cookie, stored as SHA-256 in D1, valid 180 days after last use, and tied to the password hash so a new password signs every device out. 10 wrong passwords per 15 minutes lock the login for the account (signed-in devices keep working). PBKDF2 uses 5,000 iterations because 10,000 already took ~4 ms CPU; the lockout, not the iteration count, is what stops guessing. Changes need the `x-selfchat` header and a same-site Origin, as on the PC.
- **Staged changes** are log records like any other: `{ op: "staged", stage, part, ops }` per part (no effect on its own) and one `{ op: "stageCommit", stage, parts, partSeqs }` that applies the listed parts at once. Reason: a commit that copied 1.7 MB in one request would break the CPU limit, while parts in the log keep everything in the one checksum chain. The PC (`store-core.js`) must learn this rule before it replays a cloud log (SC-22c).
- **Every write is one D1 transaction** (the log row and its index rows), `seq` is the primary key (no fork), and a change ID from the device makes retries idempotent; the same ID with different content is refused.

Reason: these meet the spec (sent means stored, no fork, no duplicate, all-or-nothing big changes, nothing served without a login) within the free plan's 10 ms CPU per request.

## 2026-12-10 — SC-22c owner decisions: stop gate, address, second backup, migration, switch-over (SC-22, in progress)

The owner set these for batch SC-22c (2026-12-10):

- **Stop gate before real data.** Deploy the SC-22b server with throwaway data and measure real CPU for login and for an import in parts the size of the owner's log; over 10 ms means fix it or stop. Result (real free plan, throwaway Worker and database deleted afterwards): logins max 6 ms (p50 3–4); import parts of ~96 KB took 4–10 ms with one 20 ms, so **staged parts are now at most 20 KB** (measured 2–7 ms; the server still accepts up to 100 KB, so a message's 100 KB cap is unchanged); stage commit 3–6 ms; a ~95 KB single message 2–5 ms. One 376-byte ordinary send took 17 ms once (first request in a fresh isolate; it was still served). Reason: the owner's 5 ms aim, with the 10 ms limit as the hard line.
- **Final address settled before any device signs in:** the account's workers.dev subdomain is renamed from `selfchat-sc22a-prototype` to `alexlcb`, so the address is `https://selfchat.alexlcb.workers.dev`. The owner renames it in the dashboard (an account setting). Preview URLs are off (`preview_urls: false`).
- **Second backup (spec item 9) = a private GitHub repo** (`selfchat-backup`) filled every 3 hours (owner, 2026-12-10: hourly first, changed because the first run took 63 s, over 1 minute) by a scheduled GitHub Actions job that pulls the log and attachments with a read-only token and commits them. It never deletes and never rewrites history (plain pushes only). Checked first: GitHub Free includes about 2,000 Linux minutes a month for private repos (an hourly job uses about 720); with no payment method, usage is blocked, never billed; the 60-day inactivity switch-off is documented only for public repos. GitHub may delay or drop scheduled runs under heavy load.
- **Read-only tokens** (Worker secret `READER_TOKENS`, only SHA-256 stored) for the PC copy and the second backup: they may read the log and files and report how far they have stored (checked against the chain); nothing else. Reason: neither copy needs the password, and a leaked token cannot change or remove anything.
- **The PC copy lives in a new folder, `Documents\SelfChat Cloud Copy`** (backups in `Documents\SelfChat Cloud Copy Backups`), not in `Documents\SelfChat Data` as spec item 7 first said. Reason: the owner requires `Documents\SelfChat Data` to stay untouched as the way back, and the cloud log is not byte-identical to it.
- **Migration keeps the history:** every PC record is replayed in order as one cloud record (the 329 KB import record as staged parts), with change IDs `migrate:pc:<seq>` so a re-run stores nothing twice, and the original record number and time in its origin (`pc#<seq> <time>`). Each cloud record has its own time, so recovery points before the migration day collapse into it; the PC folder keeps the originals. Verified message by message and file by file.
- **Pictures already missing before migration:** 19 messages from the Nov 30 import point at pictures that were never in that backup. A staged import may keep such references (as the PC's import does); their IDs are then listed (`att_missing`) so those messages can still be edited and moved. Any new reference still needs its file stored first.
- **No permanent delete now on the PC too:** "Delete permanently" and "Empty Trash" are removed (spec item 10); Trash keeps everything until restored.
- **Switch-over needs the owner's yes,** after seeing the verification results. Until then the PC keeps running on `Documents\SelfChat Data`, the Vercel site stays, and nothing is switched. The owner sets the login password when asked.

## 2026-12-10 — SC-22 switch-over: the cloud is the source of truth (owner's yes)

The owner said yes after seeing the verification. At switch-over the PC server was stopped (PC log frozen at 3,786 records), a catch-up upload ran, and verification gave RESULT: MATCH (2,088 messages, 14 chats, 1 Trash item, 275/275 files; the same 19 pictures missing since the Nov 30 import). Then:

- **The cloud server is the source of truth and the only writer** (`https://selfchat.alexlcb.workers.dev`, one owner password). This replaces the invariants "messages stay on this PC", "no accounts or cloud" and "desktop-first" in `AGENTS.md`.
- **The PC runs the read-only copy:** the Startup shortcut now starts `node server.js --copy` (`Documents\SelfChat Cloud Copy`); `Start SelfChat.cmd` does the same and opens the cloud address.
- **`Documents\SelfChat Data` is frozen** as the way back; nothing writes to it.
- **The second backup runs every 3 hours,** not hourly: the first run took 63 s, over the owner's 1-minute line.
- **The Vercel site stays** until the owner says to retire it.

Reason: the owner's approval after a message-by-message and file-by-file match.

## 2026-12-10 — Production is the Cloudflare Worker; standing deploy permission covers code only (owner)

- **Production target:** the Cloudflare Worker `selfchat` (`https://selfchat.alexlcb.workers.dev`), replacing the Vercel project in `AGENTS.md`.
- **Standing permission** covers code deploys to the Worker after all tests pass (root and `cloud/`). It does **not** cover D1 migrations, scripts that change stored data, or secret changes: ask the owner first for those.
- **Vercel site kept for now:** it holds 4 pictures of messages deleted there on 2026-11-24 that are not in the cloud (details in `CLAUDE_HANDOFF.md`). The owner said retire only if nothing is only there.

Reason: the cloud is the source of truth since the switch-over; changes to stored data or secrets cannot be undone by redeploying code.

## 2026-12-10 — Old Vercel site retired (owner's yes)

The owner chose to retire `selfchat-home.vercel.app` without the 4 pictures of messages deleted there on 2026-11-24 (the only data not in the cloud). The Vercel project `swift-oxygen-23pz0zc` (all its deployments) was deleted with the Vercel CLI, and the repo's local `.vercel/` link removed. The old site's data still sits in Chrome's IndexedDB for that origin until the browser clears it, but no page serves it any more.

Reason: everything else on it was already in the cloud, matched message by message.

## 2026-12-10 — Open from the device copy first; versioned files from the device cache (v3.4.1)

- The app draws this device's copy of the log at once and reads the cloud in the background; a cloud log that does not continue the copy still replaces everything with the blocking screen. Reason: opening waited for three round trips to D1 (eastern North America) from Brazil.
- The service worker answers app files named with a version (`app.js?v=56`) from its cache without asking the server; the page itself is always asked first. Reason: every open re-fetched every file through the session check. **Every change to a cached file must change its `?v=` name** (already the convention), or devices keep the old file.

## 2026-12-10 — The phone: device copy, send queue, share, ticks (SC-22d, v3.4.0)

- **Each device keeps its own copy** in IndexedDB (`device-store.js`, database `selfchat-device-v1`): the log records it has already read and verified, and files it has already checked against their SHA-256. The app opens from it at once (only newer records are read from the cloud) and, with no connection, shows it read-only. It is never a source of truth and is never uploaded. The cloud must still continue exactly what the device has seen (`/api/head` plus the chain); otherwise the blocking error hides everything. Signing out deletes this copy. Reason: offline reading (spec item 6), and a phone should not download 2 MB of log on every open.
- **Send queue (clock):** every new message, picture, file and sticker in cloud mode goes through one on-device queue, on the desktop too. An item is its exact change (`send:<message id>` change ID, its origin and operations, its files) and leaves the queue only after the cloud confirms it; a resend can never store it twice. A lost connection, a signed-out device, the daily cap, a busy store or a server error means "wait and resend"; any other answer is the cloud refusing that message, which goes back to the composer (files to the file tray of their chat) with the reason. A message with a clock cannot be edited, moved or deleted until it is stored. Reason: spec item 5; one path for every send keeps "sent means stored" in one place. This replaces, for pictures, files and stickers, "shown only after the cloud stores them".
- **Background send** (Android): the service worker sends the same queue on a Background Sync event, under the same lock as the page. iPhones send when SelfChat is next opened.
- **Share to SelfChat (SC-26):** the manifest's `share_target` posts to `/share-target`; the service worker keeps the item on the device and opens the app, which asks for a chat and puts the text in the composer and the files in the file tray, ready to send (nothing is sent without the owner pressing send). Web share targets work only for installed web apps on Android (Chrome, Edge, Samsung Internet); iPhones do not offer them. If the service worker did not answer, the Worker redirects to the app and nothing is kept.
- **Safety ticks (SC-27):** clock = only on this device; one tick = stored in the cloud; two ticks = the PC copy or the second backup has confirmed the log record that last wrote the message (`/api/backups`, checked against the chain when reported). An edited message drops back to one tick until a backup has the edit.
- **Install:** PNG icons (192, 512, maskable 512, Apple 180) drawn from `icon.svg` by `scripts/make-icons.js`; the manifest link uses `crossorigin="use-credentials"` so the browser sends the session cookie for it and the icons. Everything stays behind the login; the only new answer without one is the `/share-target` redirect, which serves nothing.
- **Phone layout:** the keyboard resizes the page (`interactive-widget=resizes-content`), text fields are 16px on touch screens (no zoom), the composer keeps clear of the home bar, and a long press opens the message or chat menu (iPhones have no contextmenu event).

Reason: the SC-22 spec items 5, 6 and 13 and the approved SC-26, SC-27 and SC-28, within the free plan and without a second writer.

## 2026-12-14 — Ticks: a yellow clock or a yellow seen tick, nothing else (SC-29, v3.5.0)

Replaces the SC-27 rule of 2026-12-10 (clock / one tick = stored in the cloud / two ticks = also in a backup outside it). A message shows a yellow clock until the cloud confirms it stored it, then the standard double "seen" tick in yellow; no grey and no single tick, on desktop and phone, text, pictures, files and stickers. Whether the PC copy or the second backup has a message no longer shows on the message; their state stays in the data status panel and its warnings. A refused send still goes back to the composer (SC-22d).

Reason: the owner approved SC-29 (2026-12-10: "either a yellow clock or the yellow standard tick with seen cause its just me") and asked for it to be built on 2026-12-14; he is the only reader, so delivered and seen are the same.

## 2026-12-14 — A batch divider is a message (SC-30, v3.6.0)

Replaces, for batch dividers only, the SC-18 rule "Dividers are not messages". A batch divider is a message with `type: "divider"` (no text needed; one turned from a typed dash line keeps its text): it is sent like a message (clock, then the seen tick; queued offline), deleted to Trash and restored like one, and moved with a chat like one. Search and message copy skip it; the sidebar preview and Trash call it "Batch divider". Item and picture numbers are worked out from the chat's order every time it is drawn, never stored. SC-18 section dividers stay as they are (chat-record sections, no numbers).

Reason: the owner chose "A message (Recommended)" on 2026-12-14 after a mockup: it works offline and is deleted or moved like everything else, with no second kind of record to sync.

## 2026-12-14 — Project chips live on the message; the project list on the device (SC-31, v3.7.0)

A batch item's project is two optional fields on its message record, `project` (the name) and `projectAt` (when it was set; the latest one is "the last used", offered first). Setting, changing or clearing it is an ordinary message change (needs a connection, like every edit). The editable project list (Settings → Backlog projects) is kept in each device's `localStorage` (`selfchat-projects-v1`), not in the cloud log; the row of choices also includes every project already used on a message, so a project added on one device still shows on the others once used.

Reason: a synced list would need a new `meta` setting key, which every older reader of the log refuses (the PC copy running since sign-in, open tabs on older versions would stop at a "log does not verify" screen). Extra fields on a message are accepted by every version. The owner can ask for a synced list later; it needs that compatibility step first.

## 2026-12-14 — An item's kind is a field on its message; Build is no field (SC-32, v3.8.0)

A batch item's kind is an optional `kind` field on its message record: `idea` or `question`. Build, the start value, is stored as no field, so every existing message is Build and the copied line is unchanged for it. One tap on the chip moves to the next kind (Build → Idea → Question → Build); each tap is an ordinary message change (needs a connection, like every edit and like the SC-31 project chip).

Reason: same as SC-31: an extra field on a message is accepted by every reader of the log (older tabs, the PC copy), while a new kind of record would not be. With three values, cycling keeps it at one tap, as the row asks.

## 2026-12-14 — A receipt is stored as fields on the batch's messages, pasted into a dialog (SC-33, v3.9.0)

Reading a receipt puts what each item became on the item's first message as an optional `became` field (the right side of its receipt line, for example `calendarkit CK-55, footykit FK-113` or `not recorded: question`), and the receipt's day on the divider as `receiptDay`. A newer receipt for the batch replaces every item's `became`; an item with no line loses it. "Accounted for" is worked out from the messages, so an item written or moved into the batch after the receipt counts as not accounted for. Reading a receipt is an ordinary change of those messages (needs a connection, like every edit). The text is pasted into a dialog rather than read from the clipboard by the page.

Reason: like SC-31 and SC-32, extra fields on a message are accepted by every reader of the log, while a new kind of record would not be. A dialog works the same on the PC and the phone and asks for no clipboard permission; only the pasted text is read, nothing is fetched.

## 2026-12-14 — A key-like text asks before it is saved; a key-like draft is not uploaded (SC-35, v3.11.0)

Before a message, caption or edit is saved, the device checks the text (`app-core.js` `findSecrets`): known key shapes anywhere, or a word of 16+ characters (12+ when it is the whole message) whose letters and digits keep switching, or a 24+ character mixed-case word with few vowels; links, e-mail addresses, hashtags, file names, paths, UUIDs, 40/64-hex hashes, `sha512-` integrity values and words that read as names ("LeBronJames2026", "Summer2026Blue7") never count. The warning reuses the confirmation dialog; "Don't save" is the default (focused). An edit asks only for a key the message did not already have. Composer drafts are saved to the cloud log 400 ms after typing; a draft that gained a key-like part is not: the stored draft stays as it was (or none), and the text lives only in this device's composer until sent or cleared.

Reason: the owner approved SC-35 (2026-12-10) after an access key sat in a chat stored in the cloud. Without the draft rule, "Don't save" would still leave the key in the append-only log as a draft. False alarms are kept low by excluding ordinary shapes; a word-and-number password can pass unwarned, which is the accepted trade-off.

## 2026-12-14 — A batch's send is a time on its divider (SC-34, v3.10.0)

"Copy batch" stores the moment it copied as an optional `sentAt` field (a full time, not only the day) on the divider message; the divider shows its day ("Sent 14 Dec") and counts as "new since sent" every item whose first message was written after that time. Marking is an ordinary message change (needs a connection); offline, Copy batch still copies and says it was not marked. One click on "Sent" deletes the field ("Open"); Undo in the toast puts back the earlier value. The SC-33 receipt count shares the row and drops its "N sent" once a send is stored, so no fact is shown twice; a batch with a receipt but no stored send (read before SC-34) shows no "Open".

Reason: same as SC-31–SC-33, an extra field on a message is accepted by every reader of the log. A full time rather than a day is needed to tell which items came after the copy on the same day.

## 2026-12-14 — Rambles: a tie is a field on the message, the Bets chat a field on the chat, the list read by the cloud with its own key (SC-39, v3.14.0)

A message tied to a game or a bet carries an optional `ramble` field: `{ date, game, gameName }` for a game, plus `{ bet, betText }` for a bet (the ids and the words shown, so a tag still reads right after the bet is deleted in bettracker). The Bets chat is `bets: true` on one chat record; making another chat the Bets chat clears it on the first in the same change. The chips that are on, and the last list fetched for each day (7 days), are kept on each device (`localStorage`), not in the log. The day's list comes from bettracker's `GET /bets/api/ramble?date=` (BT-105) through the cloud server's `GET /api/ramble?date=`, which sends the `RAMBLE_KEY` Worker secret as `X-Ramble-Key` and passes on only the chips' fields; the key never reaches a browser. `RAMBLE_URL` (a plain variable) can point it elsewhere; the default is `https://gauntlet-home.vercel.app/bets/api/ramble`. The betting day ends at 05:00 local time, as in bettracker. bettracker's links open views: `?ramble=bet:<id>` and `?ramble=game:<YYYY-MM-DD>:<game key>` (the shapes BT-105 writes).

Reason: like SC-31–SC-34, extra fields on a message or a chat are accepted by every reader of the log (older tabs, the PC copy); a new record kind or `meta` key would not be. The key stays on the server because a key in the browser could be read by anything on the page. Keeping the list on the device lets the chips draw at once and offline, with one request per opening and none per message (the owner's speed rule).

## 2026-12-15 — Several pictures are one message: an `images` list on the image message (SC-40, v3.15.0)

The pictures of one send are one message of type `image` with an optional `images` list (`[{ imageId, imageName, imageType }]`, in the order they were added); its first entry is also the message's `imageId`, `imageName` and `imageType`. A single picture keeps the old shape (no `images`). Other files of the same send stay one message each, after the pictures. The message and all its attachment records go in one change (one queue item, one cloud record), so it is stored all or nothing; `attachmentRefs` (store-core) and the integrity check (storage-core) count every picture of the list. Old messages are not merged.

Reason: an extra field on a message is accepted by every reader of the log (the PC copy, the GitHub backup, an older tab), and keeping the first picture in `imageId` means an older copy of the app still shows one picture instead of none. One change per message is what already makes a send all or nothing.

## 2026-12-15 — A sticker on a picture message is a `stickerId` on that message (SC-41, v3.16.0)

An image message may carry an optional `stickerId` (the same ids as sticker messages). A sticker picked while pictures wait in the tray goes on their message instead of being sent on its own; with no picture in the tray the sticker panel still sends a sticker message. Adding, changing or removing it on a sent message is an edit (needs a connection, refused while the message has its clock). Built on the reading written in the backlog row, which the owner had not confirmed.

Reason: like SC-31–SC-40, an extra field on a message is accepted by every reader of the log, and it keeps the sticker with the message through edits, Trash and restore. An older copy of the app shows the pictures without the sticker.

## 2026-12-15 — Chat powers are one list; the batch tools belong to the Backlog chat (SC-42, v3.17.0)

A chat power is a set of features one chat at a time has. They are one list, `CHAT_POWERS` in `app-core.js` (Bets, Backlog): the chat field, the menu words and the name. The chat menu, the toggle (`setChatPower`) and the checks (`powerChatId`) read the list, so a third power is one more entry. The batch tools (divider button, numbering, project and kind chips, Copy batch, Save pictures, Paste receipt, the sent / open row) show only in the Backlog chat (`backlog: true` on one chat record). Making another chat the Backlog chat clears it on the first in the same change. A power may adopt a chat: while no chat has a `backlog` field at all (true or false), the chat with the most batch dividers is the Backlog chat; "Not the Backlog chat" writes `backlog: false`, so from then on the field alone decides. Dividers and chips in other chats stay stored; dividers draw as plain lines and the chips are not drawn.

Reason: the owner wants the batch tools as a feature of the backlog chat, not of every chat. Adopting instead of writing `backlog: true` at the update means the update changes no stored data and needs no migration, and the owner's chat keeps everything at once on every device, also offline. An older copy of the app ignores the field and shows the tools everywhere, as before.

## 2026-12-16 — Message buttons sit beside the bubble, not on it (SC-44, v3.18.1)

The copy and menu buttons of a message (and the copy-text button of a picture's text) show on hover in the gutter left of the bubble. The main list keeps that gutter free (58px; 92px beside a batch number).

Reason: inside the bubble they covered the time, tick or text of short bubbles, and making room inside would add an empty strip to every message.

## 2026-12-16 — A bubble's chips and its time share one row (SC-45, v3.18.2)
The game/bet tag, project, kind and receipt chips sit in one footer row with the time and tick (`.message-foot`); the time is at the row's end and goes to the next line only when a chip fills the row.
Reason: the time is absolutely placed, and a fixed right margin on each chip could not fit every time width (edited, starred, pinned, clock), so the time covered the tag.

## 2026-12-17 — A message's game or bet tag opens the change picker (SC-46, v3.19.0)
In the Bets chat a click on a message's tag opens the picker that changes its game or bet; the picker's "Show this game's/bet's messages" button opens the view the tag used to open. Changing the tie is an edit of the `ramble` field only: it needs a connection, has no clock and sets no "edited" mark.
Reason: the owner asked for the tag click to change the tie (SC-46); keeping the view one tap further inside the picker keeps both.

## 2026-12-18 — A typed line of dashes is a divider (SC-49, v3.21.0)
A message whose whole text is 3 or more "-" (spaces around ignored) is sent as a `divider` message in any chat (batch divider in the Backlog chat, plain line elsewhere). Only "-" counts when typing (not —, _ or =, which the old "Turn into divider" menu entry still accepts); dashes with any other text or as a picture's caption stay ordinary. Without a `backlog` field on any chat, SC-42's rule still picks the chat with the most dividers as the Backlog chat, so typed dividers count toward it.
Reason: the owner types dash lines as separators (2026-12-18); nobody sends only dashes to say something, and 3 is the shortest line that reads as one.

## 2026-12-18 — A reply's quote shows 3 lines, cut at a word (SC-50, v3.22.0)
The quote in a reply bubble and the "Replying to" box show up to 3 lines; a longer text is cut by script after the last whole word that fits, with "…" (CSS line-clamp cuts inside words), and fitted again when the width changes. New replies save 400 characters of the original (`replyPreview`, shown only once the original is gone) instead of 240; older replies keep their 240.
Reason: the owner found the one-line quote cut in the middle of a thought (2026-12-18); 400 characters is about what 3 lines hold at the quote's widest (520px).

## 2026-12-19 — A chat's day turns at 06:00 (SC-51, v3.23.0)
Before 06:00 local time a message belongs to the day before, in every day line, day word and the date filter (`chatDayOf`); `createdAt` and the shown clock time stay the real ones. The Bets chat's betting day stays 05:00, as in bettracker.
Reason: the owner is often up past midnight, so a midnight line split one subject in two (2026-12-19); 06:00 is calendarkit's `DAY_TURNS_AT`.

## 2026-12-22 — To-do chat: a tick is a field, saved through its own small queue; open items are only drawn elsewhere (SC-53, v3.25.0)
A ticked to-do has `doneAt` (when it was ticked) on its message; no field means open. "Open" lists the open items from days before the newest message's day, oldest first; the newest day follows with its own open items, so all open items end the chat in time order and a new message still appears last. Moving is drawing only. Unlike other edits, a tick works with no connection: the changed fields (not a copy of the message) wait in this device's localStorage and are put on the message as the cloud has it after the log was read again. No adoption: no chat is the To-do chat until the owner makes one.
Reason: the row asks for offline ticks, and queuing whole messages could overwrite an edit made meanwhile on another device. The send queue in IndexedDB was not reused because the service worker, which sends it, has no log to merge with.

## 2026-12-22 — To-do times are read, not stored; repeats reopen by the clock (SC-54, v3.26.0)
The time in a to-do's text is worked out when it is drawn, counted from when the message was written; only a time changed or removed by hand is stored (`remindAt`). A day without a time is 09:00; "at 7" without am or pm is the next 7 o'clock; "today" alone is no time. A ticked repeating to-do is open again from 06:00 (SC-51) of its next day, worked out from the tick, with nothing written at that moment. The phone notification is not built: it needs a permission, a secret and a stored push address, which the owner approves first.
Reason: reading instead of storing means old to-dos get their chip without changing stored data, and reopening by the clock needs no device to be on.

## 2026-12-22 — The phone rings by a Durable Object alarm and a push without text (SC-54, v3.27.0)
The devices work out the to-do times (they know the time zone) and send the list of coming ones to the Worker after every stored change; the live-update Durable Object keeps it, with each device's push address, in its own storage (not in D1, not in the log) and rings by alarm. The push has no content: the device wakes and reads what is due from SelfChat, signed in, so Google, Apple, Mozilla or Microsoft learn only that something rang. Push addresses are accepted only for those browsers' own push services. Signed with the Worker secret `PUSH_KEY`. A message sent by the service worker with SelfChat closed sets its own reminder; a tick made offline stops the ring only once that device is connected again.
Reason: the owner approved the permission, the secret and the stored address on 2026-12-22. No D1 migration was needed this way. Checked first on a throwaway Cloudflare account (temporary, free): alarms after 12 s, 25 s and 7 minutes ran at most 40 ms late.

## 2026-12-24 — A receipt line's note is one more field beside the tags (SC-58, v3.30.0)
Everything after the first " | " of a receipt line is stored as an optional `becameNote` beside `became` on the item's first message (at most 200 characters, the rest cut). No migration: older messages have none. A newer receipt replaces or clears it together with `became`. In a block run into one line, a note ends where a number and an arrow are followed by a backlog ID or "not recorded"; on lines of their own a note is never split.
Reason: like SC-33, an extra field is accepted by every reader of the log; and without line ends only the shape of the next item tells an arrow in a note from a new line.

## 2026-12-28 — A ladder tie is the same `ramble` field with other keys; a chat is the Bets or the Ladders chat (SC-60, v3.32.0)
A message tied to a ladder has `ramble: { ladder, ladderName, board }`: no day, because a ladder runs over several; the name is the one at sending, the board address (https only) comes from bettracker's feed. No migration. The Ladders chat uses the Bets chat's bar, list, view and picker, so one chat cannot be both: getting one power takes the other off. The chip that is on lasts until 05:00, as a game does. A ladder tag's click opens the ladder's view (the row asks for that; a game or bet tag opens the picker, SC-46); inside that view it opens the picker.
Reason: an older version of the app reads a ladder tie as no tie instead of a wrong game, and two rows of chips in one chat would leave it unclear which one a message goes to.

## 2027-01-01 — A copied batch is written to a folder the owner picked (SC-66, v3.36.0)
Copy batch writes each batch, also one without pictures, to a new folder inside the batches folder and never writes into or removes an existing one. This is one more place message text goes, on the PC only and only after the owner picks the folder. The folder's handle is kept per device in a small IndexedDB of its own, because a version change of the device database would have to wait for open tabs and the service worker, and the send queue lives there. Without access the pictures are downloaded as before and the toast says why.
Reason: the owner wants the pictures to reach Claude together with the text, and Downloads mixes batches (2027-01-01).
