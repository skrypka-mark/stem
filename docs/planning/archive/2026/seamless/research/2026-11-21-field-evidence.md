# Field evidence — what 0.1 did in four real projects

Question: where does the 0.1 discipline cost more than it gives, measured
in the repositories that ran it? Decision it informs: the 0.2 redesign.
Method: read-only forensics on git history, planning docs and local
session transcripts, 2026-11-21. Projects are anonymised: this
repository is public and three of the four are private.

- **A** — team product, about a month under the discipline, cloud and
  desktop sessions, squash merges.
- **B** — solo product, about four months, several worktrees.
- **C** — solo product, 18 days, about 50 commits a day.
- **D** — never adopted the skill; the machine only had the plugin
  installed at user scope.

All findings below are verified from primary sources unless marked.

## The Stop hook

| Project | Stop evaluations | Blocked | Longest run of blocks |
| --- | --- | --- | --- |
| A (desktop sessions only) | 356 | 233 (65%) | 89 |
| B | 1,149 | 598 (52%) | 97 |
| C | 264 | 41 (16%) | 5 |
| D | 90 | 15 (17%) | 2 |

- The reason given was rarely stale docs. In A about nine blocks in ten
  cited background work still running; in B 81% of reasons were
  something other than "docs stale", and 248 of 598 conceded the docs
  were current and blocked anyway.
- What a block bought, in B: 18% led to a planning-doc edit, 34% to a
  text-only reply ("still waiting…"), the rest to unrelated tool calls.
- The host's override ("blocked the turn from ending 9 consecutive
  times") fired 3 times in A and 9 times in B — on one day in B, 182
  blocks.
- The thing most often being waited on was the discipline's own
  delegate: a background reviewer or explorer.
- The hook is project-blind. In D, which never used the skill, it
  demanded a `docs/planning/worklog.md` during a research task, and the
  agent created one. That file is now 215 KB.
- The hook is path-blind. A keeps its planning docs under another
  folder; the hook kept asking for `docs/planning`, which cost a
  six-day mirror-file workaround (47 commits) and, later, a question to
  the user about which of the two to believe.
- Agents wrote extra commits only to placate it.

## The compaction hooks

- They never worked. Every compaction in C logged the hook as failed:
  prompt hooks are not supported on that event (22 records). A shows
  seven compactions and no trace of the hook running.
- The session-start hook file meant for another host is also loaded by
  Claude Code and rejected for a missing field on every start
  (14 errors in A).

## The worklog

| Project | Entries | Per active day | Median entry |
| --- | --- | --- | --- |
| A | 1,215 in 31 days | 39 | 1.4 KB |
| B | 822 | 9 | 1.2 KB |
| C | 307 in 18 days | 19 | 1.4 KB |

- Entries are essays, not the three lines the template shows.
- 11–21% of entries record no code change at all: status notes, deploy
  confirmations, questions asked, references filled in.
- In A, 30% of entries are release or merge records restating what the
  forge already holds.
- Genuinely trivial code entries exist (a one-line config change with a
  640-character entry) but are the minority; duplication is the bulk.

## Merge conflicts

Historical merges were replayed to see what conflicted.

| Project | Conflicted merges | …involving the worklog | …worklog (and agent file) only |
| --- | --- | --- | --- |
| B | 15 | 15 | 9 |
| C | 37 | 34 | 30 |

- In C, five parallel branches produced 20 conflicted merges in two
  days; all but one conflicted on the worklog alone.
- A (squash merges, so conflicts surface as rebases) records the same
  in its own entries — "rebased four times, with only the worklog and
  decisions.md in conflict each time" — until it moved to one file per
  entry, after which entries read "rebased with no conflicts".
- What still conflicts after that move: `decisions.md` (prepended, like
  the old worklog) and the managed block in the agent file.

## The commit reference

- Commits whose only purpose was to fill in a `Ref:` hash: 137 in C,
  116 in B, 7 of 25 in D. Median gap to the previous commit in C: zero
  seconds.
- One change could need three follow-ups: `pending` → hash, hash → PR
  link, then a new hash after a rebase made the first one stale.
- B still carries 93 entries that say `pending`.
- Agents invented three workarounds on their own: "Ref: this commit",
  commit ranges, and separate "record commit X" commits. A banned the
  backfill outright ("every push re-runs CI").
- The hook treated a non-hash `Ref:` as unfinished and blocked on it.

## Planning-only commits

| Project | Share of commits that touch only planning docs |
| --- | --- |
| A | 58% (755 of 1,292) |
| B | 30% |
| C | 42% |
| D | 36% |

In A, 673 of these are direct pushes of the "record that the PR is
green / merged / deployed" kind, and 88% of merged PRs touch planning
docs. Each push re-runs CI or a preview build unless the project has
excluded docs paths.

## The managed block

The block is specified as a pointer plus one state line. In practice:

| Project | Block size | Share of commits touching the agent file |
| --- | --- | --- |
| A | 3.0 KB, held there by a repo gate | 208 commits, 8 of them pure trims |
| B | 13.3 KB (peaked at 15 KB, cut back three times) | 40% |
| C | 24.0 KB | 28% |

- "Now:" is singular; real projects run several initiatives at once, so
  the line grows a paragraph per initiative.
- It duplicates each initiative's own status and conflicts across
  branches (7 and 8 conflicted merges in B and C).
- Standing project rules had nowhere to live, so they piled into the
  block; B eventually moved 500 lines of them into a file of its own.

## Initiatives

- Archiving is not happening on its own: 25 active against 6 archived
  in A, with at least 15 of the active ones shipped; B archives in
  occasional sweeps; C has shipped initiatives still under `active/`.
  "Shipped" is not being read as "accepted" while any follow-up is
  open.
- `work.md` and `decisions.md` grow without bound when status is
  narrated at the top: 1,000-line files in A, 138 KB and 234 KB in B —
  read by every session on arrival.

## Questions asked

- B: 528 question prompts against 1,005 user prompts. At least 41 ask
  permission to commit, although the project's standing rule has said
  "commit freely, never push" since its second week — the skill's
  "never commit without the user's yes" overrode it.
- C: questions about pushing local commits.
- A: the planning-path question above.

## Estimates against actuals

- One written estimate exists across all four projects. A plan sized
  its pieces in "working days", totalling about 40, with the first
  usable version at 15. Actual: the first usable version took 42 hours
  of calendar time, the whole plan 6.8 calendar days. A piece sized at
  six days took 6.5 hours.
- Actual elapsed time, initiative open to shipped, across about 40
  initiatives: small ones 3–22 hours, mid-size 1–4 days, the largest
  7–10 days — calendar time, including nights and parallel work.
- No project records anything that would let an estimate be checked
  later.

## Recurring tool failures

Counted across all local sessions (the seed for a lessons record):

- A worktree-isolation guard refusing a command aimed at another
  checkout — 95.
- Unquoted globs failing in zsh ("no matches found") — 57.
- Guessed paths that do not exist — 56.
- Foreground `sleep`-then-read loops refused by the host while polling
  background work — 39.
- A tool call missing a required project reference — 30.
- `cd … &&` chains make up 13–25% of all shell calls; each is a
  candidate approval prompt.

## What this says

1. The blocking hooks were net harmful: they could not see what they
   were asked to judge, and the compaction ones never ran.
2. Every shared, mutable planning file conflicted: the worklog, the
   managed block, `decisions.md`.
3. A third to a half of all commits existed to maintain records about
   other commits.
4. Records had no rule for when they are not needed, so they were
   always written.
5. Nothing closed an initiative, and nothing bounded its files.

## Gaps

- Cloud-session transcripts are not on this machine; the screenshots
  the owner supplied match the local pattern but were not parsed.
- How the user-scope plugin reaches cloud sessions is undocumented.
- Transcript classification of block reasons is by pattern match and is
  approximate.
