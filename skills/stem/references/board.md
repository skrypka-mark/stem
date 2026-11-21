# board — see the initiatives, move them

The board is drawn from the planning folder by one script that ships
with this skill: `scripts/board.mjs` in this skill's folder
(`${CLAUDE_SKILL_DIR}/scripts/board.mjs` where the host fills that
in). It needs Node and nothing else, opens no outbound connection, and
stores nothing — the planning folder stays the only source of truth.

| Column | What is in it |
| --- | --- |
| Backlog | `backlog/` |
| Active | `active/` |
| Waiting | `active/`, with a `waiting:` line on the card |
| Done | `archive/` |

Each card shows its title, summary, labels, owners, progress through
its plan, estimate and pull requests, and opens to its documents and
its worklog entries. The other views are the worklog, the lessons, and
timing.

The board shows the checkout it is run in. A card that exists only on
a branch that has not merged appears when that branch is checked out.

## Showing it

When the user asks for the board — or what is in progress, what is in
the backlog, who owns what:

1. For a quick answer the text form is enough:
   `node <skill folder>/scripts/board.mjs text`.
2. To look at it properly, `node <skill folder>/scripts/board.mjs page`
   writes one self-contained page and prints its path. Open it for the
   user (add `--open`), or, where the host can publish a page — an
   artifact or preview tool — publish that file there. In a cloud
   session that is the only way they will see it. Publishing sends the
   page, planning docs included, to that host: say so the first time.
3. With no Node, or no way to show a page, read the cards and write
   the board in the reply, grouped by column.

The page is a snapshot. Draw it again rather than trusting an old one.

## Moving a card

A move is a change to the planning folder, made like any other:

| To | What changes |
| --- | --- |
| Backlog | the folder moves to `backlog/` |
| Active | the folder moves to `active/`; `waiting:` goes; `started:` is set if absent |
| Waiting | the card stays in `active/` and gains `waiting: <what or who>` |
| Done | as "Done has a definition" in `plan.md` |

A move reaches you in one of three ways:

- **In words** — "move dark mode to the backlog". Do it.
- **Copied from the page** — the user drags cards, presses "Copy as
  prompt", and pastes the list. Apply each line. This works anywhere,
  cloud sessions included.
- **Live** — in a local session, when the user wants a drag to stick
  by itself: start `node <skill folder>/scripts/board.mjs serve` in
  the background and give them the address it prints. Starting it asks
  for the user's approval, as it should. It listens on 127.0.0.1 only,
  under an address that holds a secret, changes only the planning
  files a drag names, never commits, and stops by itself after an hour
  unused. Stop it when the user is done. A cloud session's browser
  cannot reach it — use the page there.

Dragging a card to Done while pieces are unticked is the user saying
it is finished: move it, and say which pieces were left unticked.

After a live session, the working tree holds what the user dragged.
Read it — the moved folders and changed cards show in
`git status --short` — say what moved in one line, and finish each
move as if it had been asked for in words: a card that went to Done
gets its closing entry.

A move the user asked for is planning work: commit it as the project's
git rule allows, with whatever else is being committed or on its own.
Never start a move yourself to tidy the board.
