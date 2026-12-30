# CLAUDE.md — SelfChat

Read `AGENTS.md` first and follow it in full: it holds this app's rules (product invariants, verification, deploys, and
what always needs the owner's approval). This file only adds how the backlog and its batches work here, as in the
owner's other repos. Where the two disagree on data, security, privacy or deploys, `AGENTS.md` wins.

## The lists here (read them from `origin/main`, never from a stale checkout)

- `FEATURE_BACKLOG.md`: planned work only, as a table (`| ID | Feature | Notes |`). Rows under `## Approved` are the
  plan (what "build the backlog" builds, in table order). Rows under `## Candidate` wait for the owner's approval and
  are never built. Only the owner approves; never add, rewrite or reorder rows yourself.
- A row's batch is the `**Batch:** <letter>` at the end of its Notes cell. A row with none is a batch of its own.
- A sentence in the Notes cell that starts with `Blocked:` means the row can't be built yet. `Blocked: waits for
  bettracker BT-113` (no question) unblocks itself: look the item up in that repo's `BUILT.md` on GitHub's `main`; if
  it shipped, build the row in this run and say so in the report. A `Blocked:` with a "?" waits for the owner's answer.
- When a row ships: in the same commit as the code, cut the row from the table and add it at the top of `BUILT.md`
  under that day's `## <YYYY-MM-DD>` heading as `- SC-n — title (v<version>)`, then at most one plain sentence on what
  the owner sees. An item is never in both files. Keep the handoff notes `AGENTS.md` asks for.
- backlogkit (the owner's site) and its build runner read these two files; keep the formats exact.

## The owner's messages

- "Build the backlog." / "next batch": the top batch only (the batch of the first Approved row that is not blocked),
  then stop. "Build Batch X.": that batch only. "Build SC-n.": that row only.
- The message usually names what backlogkit expects ("BacklogKit says the top batch is Batch A: SC-40, SC-41. If you
  read a different top batch or different items on main, build nothing and tell me the difference."). Check it
  against `origin/main` before building; if it differs, build nothing and say what differs.
- Before building, list the IDs and titles you are about to build, in plain words.

## Unattended runs (backlogkit's build runner, owner's OK 2026-12-15)

A session can be started by the build runner with nobody there to answer, in a mode where anything that would ask is
refused. In such a session:
- Everything `AGENTS.md` says needs the owner's approval still needs it: D1 migrations, any script or command that
  changes stored data, destructive or irreversible operations, changes that may erase, corrupt or incompatibly
  migrate the owner's data, authentication, security or privacy changes. Do not do them and do not work around
  them. Silence is never approval.
- If a row can't be finished without one of those: build and test what can be done safely on throwaway data, do not
  deploy a half-working state, leave the row in `FEATURE_BACKLOG.md` (not in `BUILT.md`), stop, and end with a report
  that says in plain words exactly what the owner must say yes to. The runner then stops this repo and shows him.
- Never touch the owner's real messages, pictures or backups to test something. Throwaway data only.

## Batches: one session builds one batch (owner's rule, 2026-12-05; same text in every repo)

Why: a session that builds many items fills its context, gets summarised, forgets its own earlier decisions and
costs the owner far more usage. Short sessions are cheaper and make fewer mistakes.
- "build the backlog" / "next batch": build the top batch only, then stop. "build Batch X": that batch only.
  "next": the top item only. "build <ID>": that item only.
- backlogkit's copy buttons paste that message plus what the site expects, naming the batch and every ID it will build
  (BL-36): `Build the backlog. backlogkit says the top batch is Batch A: GT-14, GT-21. If you read a different top
  batch or different items on main, build nothing and tell me the difference.` The copied text must always name the IDs.
- Every item under Ready in `FEATURE_BACKLOG.md` has a `**Batch:** <letter>` line right under its `**In short:**`
  line. Batches are chosen in Claude chat when the spec is written (2 to 4 items that touch the same part of the
  app). The items of a batch sit together in the file, in build order. Never change a batch letter or move an item
  between batches. An item with no `**Batch:**` line is a batch of its own. Items outside Ready have no batch.
- "The top batch" is the batch of the first item under Ready that is not blocked. One session builds one batch and
  nothing else. When the batch is closed out, stop, even if the owner's first message said "build the backlog" and
  even if there is room left. The report names the batches still waiting.
- Blocked items in the batch are skipped as usual (or unblock themselves, where this file has that rule) and stay
  in the backlog with their batch letter.
- The build runner's sessions (rule of 2026-12-28; the message says "The build runner started this session"): the IDs
  the message names are the whole job. Items of the same batch with a `Blocked:` line are left out on purpose; they are
  not a difference. Nobody will answer a question, so never end on one: a question for the owner goes in that item's
  `Blocked:` line. If a named ID is not under Ready on `main`, or is still blocked, leave it, build the other named ones,
  and list what was left and why at the end of the report. Build nothing only when none of the named items can be built.
- The chain message (backlogkit BL-86; it starts with "Build these batches one after another"): the chat that gets it is
  a foreman and builds nothing itself. For each batch the message names, in that order, it starts one fresh sub-agent
  (never a fork: a clean memory is the point), tells it which batch and IDs to build by this file's rules, and waits
  until it is done, touching nothing in the folder meanwhile. The sub-agent is that batch's one session: its own full
  check, one push, its report in `REPORTS.md`. It must not end its turn before the check has ended and the push is done:
  it starts the check in the background, writing to a log, and looks at that log in one waiting command.
  Items the message calls stuck are left out on purpose; they are not a difference. The foreman keeps only the ten
  lines of each report and never answers a `Blocked:` question. It checks on `origin/main` that the batch really was
  pushed, and stops the chain at the first batch that was stopped, failed its check or built nothing. It also writes
  the chain's two lines, at the top of `REPORTS.md` (make the file if there is none), each a heading with nothing under
  it, committed and pushed at once and alone. backlogkit reads them (BL-87), so keep them exact; an item with no batch
  is named by its ID:
  before the first batch `## <YYYY-MM-DD> — Chain started: Batch A, Batch Q, BD-9`, and at the end
  `## <YYYY-MM-DD> — Chain ended: built all 3` or
  `## <YYYY-MM-DD> — Chain ended: built A, Q · stopped at BD-9: <why, in one sentence>` ("built none" when none was).
- Never work through an auto-compact. If the session's context is past about half, or it has been summarised once,
  finish the item in hand, close out what is finished, stop, and say which items of the batch are left.
- One item at a time: finish an item and commit it (code, version bump, lists) before touching the next. Never
  leave edits of the next item in the tree while testing or pushing the one before.
- After editing a list file (`FEATURE_BACKLOG.md`, `BUILT.md`, `IDEAS.md`, `REPORTS.md`), check with `git diff --stat`
  that it really changed before you commit: an edit can fail silently (it has, on Windows line endings).
- Tests while building an item: only that item's own tests. The repo's full check (everything this file asks for
  before a push) runs once per batch, on a clean tree, before the push.
- Never start a test command in watch mode. Give every test command a time limit of 10 minutes; if it is still
  running then, stop it, find out why, and say so in the report.
- Only one full check runs on the PC at a time (backlogkit BL-76). At closeout, run each command of the full check as
  `node scripts/full-check.mjs "<command>"`, in the background: it first waits for another repo's check to end. The
  10 minutes count from its "Running now" line, and it stops the command itself then. Tests while building an item do
  not go through it. If it waited, the report says so ("waited 12 min for calendarkit's check"). The script is the same
  in every repo: change it in backlogkit only.
- Closeout, once per batch: full check, one push, one live version check if the repo has a live site (inside the
  Vercel budget, where this file has one), the lists and the report as this file asks, then a report to the owner
  of at most ten lines.
- Where the repo has a `REPORTS.md`, the report's heading there names the batch:
  `## <YYYY-MM-DD> — Batch A: <the IDs built>` (backlogkit reads it).
