# Planning

This folder is this repository's own planning space, kept by the very
discipline this repository ships — the plugin builds itself under its
own rules.

- `backlog/<slug>/work.md` — a card for something worth doing later.
- `active/<slug>/` — one folder per initiative in progress: `work.md`
  (the card and the plan — the first unticked piece is the next
  action), `contract.md` (agreed intent), `research/` (findings).
- `archive/<year>/` — finished initiatives.
- `worklog/<YYYY-MM>/` — one file per entry: a change others will
  notice, a decision, an incident. Each is added in the commit it
  describes; `git log --diff-filter=A -- <file>` names that commit.
- `lessons/` — one short file per thing that failed before and how to
  do it instead.
- `research/` — standalone findings not tied to one initiative.
- `worklog.md` — the single-file worklog of 0.1, frozen.

`node skills/stem/scripts/board.mjs` draws all of it as one page.

A fresh session reading this folder alone should be able to state the
goal, what is done, the material decisions, and the next action.
