---
type: decision
by: Mark Skrypka
initiative: seamless
---
# One file per record, and nothing stored that git already knows

Why: every planning file that two branches could both write did
conflict — the worklog in 49 of 52 replayed conflicted merges, the
managed block, `decisions.md`. And the stored commit hash could not be
known inside the commit it described, which produced hundreds of
follow-up commits and went stale on every rebase and squash.

What: a record is either a new file (a worklog entry, a lesson) or
belongs to one initiative (its card and plan). Decisions are worklog
entries of type `decision` rather than a file per initiative. Entries
carry no commit and no pull request: the commit that added the file is
the link, read from git when someone asks. Lifecycle is the folder
(`backlog/`, `active/`, `archive/`); only `waiting:` is a field.
Ideas left out of a plan become backlog cards at once rather than a
list in the plan.

What is not promised: two branches changing the same card's fields at
once, or recording the same lesson under the same name, still collide.
Both are two people changing one thing.

Turned down: a union merge driver on the single file (forges do not
honour it for pull requests); commit trailers or notes (lost or
rewritten by squash merges, invisible to a fresh clone); keeping the
record outside the repository (a fresh session could no longer pick up
from the repository alone). `scripts/merge.test.mjs` merges two
branches for real and holds the result.
