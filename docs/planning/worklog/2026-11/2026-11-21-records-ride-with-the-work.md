---
type: change
by: Mark Skrypka
initiative: seamless
---
# 0.2 — records ride with the work

Why: on four real projects, 0.1's own paperwork had become the work.
A third to a half of all commits touched only planning docs, the single
worklog conflicted in nearly every parallel merge, a hook blocked more
than half of all turns for reasons it could not see, and agents asked
what the repository already answered. The evidence is in
`archive/2026/seamless/research/`.

What: anyone using the skill will notice all of this.

- Quick work leaves a commit and no planning record. A worklog entry
  is one file, written only for a change others will notice, a
  decision, or an incident — in the commit it describes, with no `Ref:`
  to fill in afterwards.
- The managed block is three fixed lines: pointer, planning path, the
  project's git rule. The `Now:` line is gone; state lives in each
  initiative's card.
- No hooks ship, on any host.
- Initiatives are cards — title, summary, owners, labels, waiting,
  estimate — with a `backlog/` beside `active/`, and they close in the
  change that ships their last piece.
- New: a board (`scripts/board.mjs`), estimates from the project's own
  tick stamps, a `lessons/` folder, and a speed habit.
- Commit questions follow the project's git rule instead of asking
  each time; waiting is said once.

Left out: migrating projects that run 0.1. Their folders keep working;
`references/upgrade.md` says what to recognise and what can go.
