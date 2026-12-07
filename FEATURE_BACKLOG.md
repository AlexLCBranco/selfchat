# Feature backlog — SelfChat

Planned work only, nothing built. Shipped items move to `BUILT.md`; ideas that are not planned live in `IDEAS.md`.
IDs are SC-1, SC-2, ... (never reused or renumbered). Status: Candidate → Approved. Only the owner approves.

## Next

- **SC-23 switch-over:** done 2026-12-07. `storage-rebuild` was merged into `main`; `main` is the only branch (v3.2.0 since SC-18 and SC-25). Open question for the owner: retire the hosted site (`selfchat-home.vercel.app`) or leave it.
- **Owner check (SC-25):** in a normal Chrome tab, press Ctrl+2 with SelfChat open. Chrome is expected to switch tabs instead of opening chat 2 (which is why Alt+1–9 was added and is the listed binding). This cannot be automated: test tools send keys straight to the page and skip the browser's own shortcuts.

## Approved

| ID | Feature | Notes |
|---|---|---|
| SC-21 | Installable Windows desktop application | Supported Windows install and app-like launch. Now also needs the local server to start with the app. |
| SC-22 | Installable mobile experience with offline functionality | Out of scope for the storage rebuild; with disk storage on the PC this needs a new design before work starts. |

## Candidate

| ID | Feature | Notes |
|---|---|---|

## Product evaluation guardrails

- Preserve the fast capture loop: switch chat, paste/type, Enter.
- Avoid mandatory categorization, forms, titles, statuses, or extra clicks.
- Prefer capabilities that solve observed problems over speculative feature expansion.
- Verify actual SelfChat behavior in current source before claiming any candidate is absent.
