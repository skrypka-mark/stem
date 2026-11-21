# seamless "0.2 — records that ride with the work" — contract

## Goal

Using the discipline should cost nothing the work itself does not need:
no merge conflicts from planning docs, no commits that exist only to
update records, no hook that blocks or loops, no question the
repository already answers. On top of that, three additions the owner
asked for: a board of initiatives, estimates grounded in the project's
own history, and a lessons record so the same command does not fail
twice.

The evidence this rests on is in `research/`.

## Scope — in

1. **Records ride with the work.** Nothing the discipline writes needs
   a commit of its own. No stored commit hash; no entries for process
   events (rebases, CI status, merges, deploys, waiting).
2. **No shared mutable files.** The worklog becomes one file per entry
   under `worklog/`; decisions become entries; the managed block
   becomes static (pointer, planning path, the project's git rule) and
   carries no state; plan checklists are written so neighbouring ticks
   merge.
3. **A record must earn its place.** Quick work leaves no planning
   record. An entry is written only for what a commit message cannot
   carry.
4. **Nothing blocks.** Every hook is removed on every host, including
   the file another host's loader picked up by accident.
5. **Ask only real decisions.** A written rule for when to ask, an
   order for resolving conflicting instructions, no per-commit
   permission questions where the project has a git rule, no narrated
   waiting.
6. **Initiatives as cards.** Frontmatter on `work.md` (title, summary,
   owners, labels, waiting, started, estimate, finished); a `backlog/`
   folder; a definition of done that closes an initiative in the change
   that ships its last piece.
7. **The board.** One zero-dependency script in the skill. It writes a
   single self-contained page — columns, cards, each initiative's
   documents, recent entries, lessons, timing — and a text form for
   hosts that cannot show a page. Cards move two ways: drag, then copy
   the moves as a prompt for the agent (anywhere); or, started on
   request, a loopback-only server that applies a drag to the files
   directly (local sessions).
8. **Estimates.** A reference procedure: pieces × this project's
   recorded time per piece, as a range with its basis; calendar time
   only when a named outside wait carries it. No estimator agent.
9. **Lessons.** One short file per lesson under `lessons/`, read on
   arrival, written only after the working form has succeeded, deleted
   when the cause is fixed.
10. **Speed.** A written habit of noticing what slows the project —
    checks, CI, repeated manual steps — and proposing the fix with its
    measured cost, as a backlog card.
11. **This repository.** Docs, manifests, checks and CI updated to
    match; the script covered by tests; `v1-build` archived; version
    0.2.0.
12. **History.** The commits after v0.1.0 replaced by one release
    commit, pushed only on the owner's explicit yes at that moment.

## Scope — out

- Any network call from the script, including forge lookups.
- A server that listens beyond loopback, or that runs without being
  asked for.
- A third agent for estimating.
- The landing page under `apps/site`, and the owner's uncommitted work
  on it.
- Migrating the projects that run 0.1. Their layouts keep working
  unchanged; cleaning them up is separate work in those repositories.

## Success criteria

- Two branches that each do what the skill says — open an initiative,
  tick pieces, write an entry, add a lesson — merge without conflict.
  Shown by a test, not asserted.
- Following the skill never produces a commit that touches only
  planning docs about an earlier commit.
- The bundle ships no hook on any host.
- The board renders this repository's own planning folder and a 0.1
  layout, with no network access and no dependency; a move made
  through the server lands in the files and nowhere else.
- An estimate produced under the reference names its pieces, its basis
  and its range, and never quotes days or weeks without a named
  outside wait.
- `pnpm check`, `pnpm lint`, `pnpm test` and `pnpm build` pass.

## Changes to earlier decisions

- "No helper CLI" (v1-build, scope out) — relaxed for one viewer
  script. The records remain the source of truth; nothing depends on
  running it.
- "Hook safety over hook maximalism" (2026-08-04) — replaced. Prompt
  hooks did loop, and the compaction hooks never ran.
- "Subagents run in the foreground, never as background tasks" —
  relaxed to whatever the host supports; a turn may end while a
  delegate runs.

## Approvals

Scope agreed by the owner, 2026-11-21, with four answers: one release
commit on top of v0.1.0; the owner's uncommitted work left alone, with
the permissions fix and the two-command orientation carried over;
board moves by copy-as-prompt and by a local server; no estimator
agent. Material changes reopen this contract.
