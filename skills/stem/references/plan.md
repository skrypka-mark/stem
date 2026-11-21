# plan — initiatives

An initiative is a folder, and its `work.md` is its card.

```text
active/<slug>/work.md       the card and the plan
active/<slug>/contract.md   goal, scope in and out, success criteria
active/<slug>/research/     probe findings feeding this work
```

Small work never opens one.

## The card

The frontmatter at the top of `work.md`:

```text
---
title: Checkout flow
summary: Card and wallet checkout with saved addresses.
owners: [Ada Lovelace]
labels: [payments]
started: 2026-11-21 14:05 +0100
estimate: 3–5h
---
```

- `title` is short enough to read on a board; `summary` is one line.
  The title lives here only — the body starts at `## Plan`, with no
  top-level heading to repeat it.
- `owners` — the first name is accountable for it; anyone after is
  working on it too. Use the git user name of the person the work is
  for, never the model's.
- `labels` — a few, reused. Look at what other cards use first.
- `waiting` — add this line, saying what or who, when the work is
  stopped on something outside it. Remove it when the work moves.
- `started` and `finished` are written once each, with
  `date "+%Y-%m-%d %H:%M %z"` — the offset matters when one session
  runs on a laptop and the next in the cloud.
- `estimate` is written when scope is agreed (`estimate.md`).

Nothing else is stored. Pull requests, progress, last activity and
order are worked out from the repository whenever the board is drawn —
a stored copy would only go stale and collide.

The card's fields belong to whoever drives the initiative. Two
branches changing them at the same time is two people changing one
initiative's state: expect a conflict there, and settle it by talking.

## The plan

```text
## Plan

- [x] Cart totals with tax and shipping · 2026-11-21 14:40 +0100

- [ ] Payment form and provider wiring

- [ ] Receipts by email
```

One line per piece, and a blank line between pieces: two branches
ticking neighbours then merge without conflict. Each piece is small
enough to hold — an hour and a half of work at most — has a clear
done, and is sequenced dependencies-first and risk-early. A piece is
ready to build when you can say what done looks like, what the
approach is, and how it will be verified; if you cannot, the thinking
is not finished.

A piece is something a commit can carry and a check can prove.
Agreeing scope, a merge, a deploy, a release, someone's sign-off are
not pieces: they happen to the work, and a plan that lists them cannot
be finished by the change that ships it.

Tick a piece when it is verified, and stamp the tick with the time.
The stamps are what the next estimate is made from, so tick as you go,
not in a batch at the end. The first unticked piece is the next
action, so `work.md` needs no status paragraph — and must not grow
one. Keep the file short: findings go to `research/`, choices to a
worklog entry of type `decision`, and the story of how it went stays
in git.

Anything found along the way and left out becomes a backlog card at
once — a new file, so it never touches a plan another branch may be
editing.

## Opening one

Understand the domain before drafting — the things involved, how they
relate, their lifecycle, what must always or never be true; ask only
what cannot be inferred from the code or the conversation. Draft
`contract.md` and the plan, give the estimate, ask the highest-impact
open questions in one go, and get the user's explicit agreement on
scope. `contract.md` owns intent and changes only with the user's
renewed agreement.

The agreed contract and plan are work. Commit them when they are
agreed, as the project's git rule allows, so the next session — or a
session that never sees this checkout again — finds them.

## The backlog

`backlog/<slug>/work.md` is a card with a few lines under it — enough
for a stranger to see what and why. Anything worth doing later goes
here instead of into a plan: ideas found mid-build that were out of
scope, a slowness worth fixing, something the user mentioned for
later. Starting one moves the folder to `active/` and gives it a
contract and a plan.

## Scope borders — plans stay finite

A material change to an agreed contract is named out loud: stop, say
"this changes the agreed scope," record it in the contract, and get
renewed agreement before continuing. Silent scope drift is a defect.

The plan is a ratchet: it only shrinks toward done, and grows only
through renewed agreement. Ideas discovered mid-build default to OUT —
a backlog card, never the plan. Review findings follow the same
border: only blockers and material findings enter scope automatically.

When the user asks for unrelated work mid-initiative, size that
request on its own. Small: do it as its own work. Big: open its own
initiative. Either way it never joins the active plan.

## Done has a definition

Done is every piece ticked and the contract's success criteria
verified (`verify.md`) — not the absence of further ideas.

The change that ships the last piece closes the initiative, in the
same commit: stamp `finished`, move the folder to `archive/<year>/`,
and write the closing entry. Merged means accepted. Nothing is written
after a merge to say that it happened, was deployed or went green, and
nothing waits for a ceremony: if the user later finds the work
wanting, that is new work, sized on its own.

When something outside the build has to happen before the work counts
as done — a sign-off that is one of the success criteria — the last
change adds `waiting:` instead of closing. Closing it later is a card
move like any other: the user says it is done, the folder moves, and
that is committed as the small piece of planning work it is. A
sign-off that is not a success criterion does not hold the initiative
open; it is a backlog card.

A folder that turns up under `active/` holding only a stray file after
a merge — another branch added to an initiative while this one
archived it — belongs with the archived folder: move the file there
with the next change.
