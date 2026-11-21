# Design findings — hooks, records, board, estimates, lessons

Question: what design removes the costs in
`2026-11-21-field-evidence.md` without losing what the discipline is
for? Decision it informs: the 0.2 contract. Depth: Deep — five probes in
parallel plus a merge experiment, 2026-11-21. Marks: **V** verified
(primary source read or tested), **S** strong, **I** inferred.

## 1. Hooks (Claude Code documentation)

- **V** A prompt-type hook's evaluator receives only the hook's input
  JSON and the prompt: no transcript, no tools, no repository. It cannot
  know whether a planning file was updated.
  <https://code.claude.com/docs/en/hooks>
- **V** A blocked Stop feeds the reason back as the next instruction.
  Claude Code overrides a Stop hook after it blocks eight times in a row
  with no tool call in between (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`,
  default 8). A reply of "Waiting." makes no tool call, so the count
  never resets. <https://code.claude.com/docs/en/env-vars>
- **V** The Stop input carries `stop_hook_active`, `background_tasks`
  and `session_crons`; the last two exist to tell "done" from "paused
  until background work wakes the session".
- **V** PreCompact supports command, http and mcp_tool handlers only. A
  prompt hook there is outside the documented matrix; the field
  evidence shows it failing every time.
- **V** Blocking automatic compaction can fail the request outright
  when the session is already at its context limit. A PreCompact
  command hook that exits 0 has its output used as extra instructions
  for the compaction summary — a way to steer what survives without
  blocking anything.
- **V** Hooks from a plugin installed at user scope run in every
  project on the machine. A plugin's `hooks/hooks.json` is loaded by
  default in addition to any file the manifest names; the same handler
  defined by a plugin and by project settings runs twice.
- **V** `${CLAUDE_SKILL_DIR}` is substituted in a skill's body and in
  Bash rules of `allowed-tools`. <https://code.claude.com/docs/en/skills>
- **V** Built-in agent memory is machine-local and absent from cloud
  sessions, so a committed lessons record does not duplicate it.
  <https://code.claude.com/docs/en/memory>
- **V** A published artifact is one self-contained static page, private
  to the user by default. <https://code.claude.com/docs/en/artifacts>

Conclusion: no hook that asks a judgment question can be made safe by
wording. The only safe hooks are deterministic and non-blocking.

## 2. What conflicts — tested, git 2.50

Two branches make the edit; both are merged.

| Edit | Result |
| --- | --- |
| Both prepend an entry to one worklog file | conflict |
| Each adds its own entry file | clean |
| Both tick neighbouring items of a tight checklist | conflict |
| Same, items separated by a blank line | clean |
| One moves an initiative folder to the archive, the other adds a file inside it | clean, but the new file is stranded at the old path |
| One moves the folder, the other edits a file in it | clean, edit follows the move |
| One changes a frontmatter line, the other edits the body | clean |
| Both append a line to the same section of one file | conflict |
| Same, with `merge=union` on that file | clean locally |

- **S** Forges do not honour `merge=union` when deciding whether a pull
  request can merge, so it cannot be relied on. Git's own documentation
  warns that it leaves lines in arbitrary order.
  <https://git-scm.com/docs/gitattributes>
- **V** After a squash merge, `git log --diff-filter=A -- <entry file>`
  returns the squash commit, whose subject carries the pull-request
  number. The link from an entry to its change is derivable on read.

Conclusion: a file is safe if it is new, or if one branch owns it.
Anything prepended or appended at a common anchor is not.

## 3. The change record

- **V** The single-changelog conflict is a known failure with a known
  fix: one file per entry. Mature fragment systems name files by slug
  or random words so nothing has to be known in advance; one of them
  stores no commit hash and derives it from the commit that added the
  file.
- **V** Commit trailers and commit-message journals are fragile under
  squash merges (the forge rewrites the message) and are not editable;
  git notes are not fetched by default and no forge displays them.
  <https://git-scm.com/docs/git-interpret-trailers>
  <https://git-scm.com/docs/git-notes>
- **V** A forge serves a feed for any path, so a folder of entries has
  a feed without anything being generated or committed
  (`…/commits/<branch>/<path>.atom`).
- **V** On what earns an entry: "Changelogs are for humans, not
  machines"; an entry records "the noteworthy difference, often across
  multiple commits". Decision records are for choices that are costly
  to reverse.

Recommendation: one immutable file per entry, added in the same commit
as the change; no stored hash; an entry only for what the commit
message cannot carry.

## 4. The board

- **V** Existing markdown-kanban tools either need their own runtime
  and data model, run a local server, or live inside one editor; none
  exports a single self-contained page. Several store volatile fields
  (updated dates, modified-file lists, card order) — exactly the churn
  to avoid.
- **V** A local server cannot be reached from a cloud session's
  browser. Publishing a static page through the host works in both.
- **V** Browser file-system write access is Chromium-only and cannot
  move directories; it is not a basis for moving cards.
- **V** The host's own documentation shows the pattern for moves
  without a server: drag cards in the page, then copy the result as a
  prompt for the agent to apply.
- **V** Ownership models differ: one tracker allows exactly one
  assignee, another up to ten. **I** For initiative-sized work one
  accountable owner plus optional collaborators is the cleaner model.
- **I** Fields that change on their own (last activity, pull requests,
  progress, order) should be derived on read, never stored.

Recommendation: one zero-dependency generator writing a single
self-contained page; the page never writes; the agent applies moves.

## 5. Estimates

- **V** A published study of 1,000 tracked tickets found a model's
  duration estimates rank work about as well as developers do but
  compress the scale — and that a second instance of the same model
  agrees with the first (r ≈ 0.9), so an independent estimator of the
  same kind adds little.
  <https://www.anthropic.com/research/estimating-productivity-gains>
- **V** Evidence-based scheduling and throughput forecasting agree on
  the method that works at small samples: count right-sized pieces,
  multiply by this team's recorded time per piece, give a range with
  its basis, recalibrate from actuals.
- **I** A median is usable from about five records; a trustworthy upper
  bound needs about eleven.
- **V** Field evidence: the one written estimate found was off by six
  to seven times in calendar terms, because it sized pieces in human
  working days.

Recommendation: no estimate without a pieced plan; pieces × recorded
time per piece; calendar time only when a named outside wait carries
it; record the estimate and the actual where the initiative already
lives.

## 6. Lessons

- **V** The widely used skills of this kind log failures as long
  structured records with no cap; their own documentation calls the
  reminders advisory. The better-shaped ones keep a short, capped,
  curated list read at session start.
- **V** Always-loaded context has a measured cost and no general gain;
  the recommended ceiling for an agent file is about 200 lines.
  <https://arxiv.org/abs/2602.11988>
  <https://code.claude.com/docs/en/memory>
- **V** Wholesale rewrites of a lessons context destroy it; itemised,
  one-at-a-time updates do not. <https://arxiv.org/abs/2510.04618>
- **V** Recording the working form of a command pays more than
  recording the failure. <https://arxiv.org/abs/2504.07952>
- **I** A lesson that keeps being hit is a missing fix, not a missing
  note.
- **V** A lessons file in a repository one did not write is an
  injection surface; entries that ask to skip checks, change
  permissions or fetch code must be ignored.

Recommendation: short lessons, one per file, read on arrival, written
only after the working form has succeeded, deleted when the cause is
fixed.

## Gaps

- Whether a published artifact works from a cloud session is implied by
  the host's documentation but not stated; needs one live check.
- `merge=union` on a forge rests on user reports, not documentation.
- Clone depth in cloud sessions is unknown; a shallow clone would
  weaken any value derived from git history.
- The cold-start numbers for estimates rest on the field evidence
  alone.
