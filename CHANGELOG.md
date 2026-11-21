# Changelog

Release notes for distributed versions. This repository's own record
of changes and decisions lives under `docs/planning/worklog/` — this
file records what users get, version by version.

## [0.2.0] — 2026-11-21

Records that ride with the work. Four projects ran 0.1 for months;
this version removes what that use showed to cost more than it gave.

Changed

- **Quick work leaves no planning record.** The commit message is the
  record. A worklog entry is written only for a change others will
  notice, a decision, or an incident.
- **One file per worklog entry**, under `worklog/<YYYY-MM>/`, added in
  the commit it describes. Parallel branches no longer conflict on the
  worklog.
- **No `Ref:` line.** An entry stores no commit hash and no pull
  request; `git log --diff-filter=A -- <file>` names both. No more
  follow-up commits to fill references in.
- **The managed block is static**: a pointer, the planning path, and
  the project's git rule. The `Now:` line is gone — state lives in
  each initiative's card.
- **Decisions are worklog entries** of type `decision`, not a file per
  initiative that every branch prepends to.
- **Commits follow the project's git rule**, recorded once in the
  block, instead of a question per commit.
- **An initiative closes in the change that ships its last piece.**
  Nothing is recorded after a merge.
- The planning folder is whatever the managed block names; nothing
  assumes `docs/planning/`.

Removed

- **Every hook, on every host.** The Stop and compaction hooks could
  not see what they were asked to judge: they blocked most turns on
  busy projects, looped until the host overrode them, and the
  compaction ones never ran. If you merged 0.1's hooks into a settings
  file by hand, remove them.
- The rule that delegates run only in the foreground.

Added

- **Cards.** `work.md` starts with frontmatter — title, summary,
  owners, labels, waiting, started, estimate, finished — and a
  `backlog/` folder sits beside `active/`.
- **A board.** `skills/stem/scripts/board.mjs`, one file with no
  dependencies and no network access, draws the planning folder as a
  single page: Backlog, Active, Waiting, Done, each card opening to
  its documents, plus the worklog, the lessons and timing. Cards move
  by drag and "Copy as prompt", or live through a loopback-only
  `serve` on your own machine. A text form covers hosts that cannot
  show a page.
- **Estimates from the project's own record.** Ticked pieces carry a
  time stamp; the estimate is pieces × recorded minutes per piece, as
  a range with its basis, and never in days or weeks unless a named
  outside wait carries them.
- **Lessons.** `lessons/<slug>.md`: what failed, what to do instead.
  Read on arrival, written only after the working form has run,
  deleted when the cause is fixed.
- **A speed habit**: notice what slows the project, measure it, file
  the fix as a backlog card.
- A written rule for when to ask the user — and when not to.
- `references/upgrade.md`: what a project that ran 0.1 can drop.

Upgrading: nothing has to move. A 0.1 planning folder is read as it
stands; the old `worklog.md` is simply no longer added to.

## [0.1.0] — 2026-08-05

First buildable version.

- The stem skill — invoked as `/stem` — carrying work sizing, the
  worklog, the output contract, and session boundaries, with bundled
  references for planning, research, verification, debugging, and
  handoff.
- Two foreground agents inheriting the session's model: probe
  (read-only discovery, web-capable, self-scaling research depth) and
  gate (verifies against intent, runs tests, never edits), with Codex
  TOML variants.
- Session continuity: a managed, fixed-size state block in the
  project's agent files, an arrival ritual that reads the repository
  (recent commits, working tree, git identity) before working, and
  self-housekeeping planning docs — finished initiatives archive
  automatically.
- Per-host session protection: blocking hooks on Claude Code and Codex
  (manual compaction), reminder-grade on Cursor and Gemini CLI.
- Claude Code plugin + marketplace manifests; the repository doubles as
  a Gemini extension.
- Minimal site shell for stem.cooking.
