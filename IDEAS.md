# Ideas — SelfChat

Ideas the owner mentioned that are not planned (maybe later, maybe never). Never built from directly:
"promote I-n" moves one to `FEATURE_BACKLOG.md`. IDs are I-1, I-2, ... (never reused).

- I-1 — Cross-device sync (formerly SC-20). Dropped from the code on 2026-11-24 because the owner uses one desktop; the v2.10.0 implementation remains in git history (`e80931f`).
- I-3 — Batch tools for the feature-backlog chat, beyond SC-30's dividers and numbers: a "backlog mode" a chat can be switched to; a "Close batch" button that drops a dated section line (on SC-18's named timeline sections); a "Copy batch" button that copies everything since the last section as one numbered list with "(img 1)", "(img 2)" where a message has a picture, and the pictures in that order; a closed batch folds to one line with its count; a running count on the open batch. This was Claude's first reading of the owner's request; he said to keep it as an idea (2026-12-10)
- I-4 — A password saver inside SelfChat: a place to keep passwords and keys (owner, about SC-35: "like a password saver situation could work here"). Claude advised against it in chat: SelfChat keeps messages as readable text on a cloud server behind one password, which is not how a password manager must store secrets (2026-12-10)
