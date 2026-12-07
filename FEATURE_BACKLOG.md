# Feature backlog — SelfChat

Planned work only, nothing built. Shipped items move to `BUILT.md`; ideas that are not planned live in `IDEAS.md`.
IDs are SC-1, SC-2, ... (never reused or renumbered). Status: Candidate → Approved. Only the owner approves.

## Next

- **SC-23 switch-over:** done 2026-12-07. `storage-rebuild` was merged into `main`; `main` is the only branch and holds v3.0.0. Open question for the owner: retire the hosted site (`selfchat-home.vercel.app`) or leave it.

## Approved

| ID | Feature | Notes |
|---|---|---|
| SC-21 | Installable Windows desktop application | Supported Windows install and app-like launch. Now also needs the local server to start with the app. |
| SC-22 | Installable mobile experience with offline functionality | Out of scope for the storage rebuild; with disk storage on the PC this needs a new design before work starts. |
| SC-24 | Layout adapts smoothly to any window size | **Batch:** 1, alone. Owner requirement 2026-12-07 ("very important"). Today `body { min-width: 860px; overflow: hidden }` plus fixed sidebar columns (390px, 330px under 1050px) and no breakpoint below 1050px clip the conversation in narrow windows (at ~500px the chat pane is ~170px and the composer is cut off). Wanted: remove the 860px floor; wide = two panes with a fluid, capped sidebar; narrow (start ~700px, tune) = one pane at a time, chat list full width, opening a chat shows the conversation with a back arrow; split view collapses to one conversation when it no longer fits; message search bar, selection bar, pinned banner, dialogs and fixed min-widths (code blocks, file cards, inline edit) must wrap or shrink; no horizontal scroll or clipped controls from 360px up; no jump while dragging the window edge. Tests: Playwright checks at 360, 500, 700, 900, 1100, 1400 and 1920px (plus split view) asserting no horizontal overflow and that composer, send button and header actions are fully inside the viewport. |
| SC-18 | Named timeline sections | **Batch:** 2, with SC-25. Approved 2026-12-07. Optional named or unnamed dividers inside a chat; create at end or before an existing message; rename/delete without affecting messages; keeps chronological timeline, composer, date separators and Global View. Each divider has a "Copy everything below" action that copies all messages after it (up to the next divider or the end of the chat) as plain text in order, so the owner can paste a batch of notes elsewhere in one click and use the divider as an "already sent" mark. No auto-sections, collapsing, nesting, or section search. |
| SC-25 | Keyboard shortcut list and saner bindings | **Batch:** 2, with SC-18. Approved 2026-12-07 (was listed as SC-23 on the old `main` backlog; renumbered because SC-23 is the storage rebuild). Shortcuts exist (Ctrl+K, Ctrl+F, Ctrl+[ and ], Ctrl+1-9, Up to edit the last message, Ctrl+Alt+Shift+P to pin a chat) but nothing in the app lists them. Add an in-app shortcut list reachable from Settings and by pressing `?` when no input is focused. Replace Ctrl+Alt+Shift+P with a simpler pin binding. Verify in a real browser whether Ctrl+1-9 reaches the page in a normal Chrome tab (Chrome may reserve it for browser tabs); if it does not, pick a binding that works and list only working shortcuts. |

## Candidate

| ID | Feature | Notes |
|---|---|---|

## Product evaluation guardrails

- Preserve the fast capture loop: switch chat, paste/type, Enter.
- Avoid mandatory categorization, forms, titles, statuses, or extra clicks.
- Prefer capabilities that solve observed problems over speculative feature expansion.
- Verify actual SelfChat behavior in current source before claiming any candidate is absent.
