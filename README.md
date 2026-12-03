# stem.cooking

Engineering discipline for coding agents. Plan first, build clean, keep
the record that matters — and never lose a session.

Coding agents are strong builders and weak engineers: work starts
without sizing, decisions evaporate with the chat, sessions die with
the context window, estimates come out in weeks for work that takes
hours, and the same command fails the same way every morning.
stem.cooking is a small, installable discipline that fixes exactly
that — as plain instructions your agent follows, not a framework you
operate.

## What's included

- **One skill: `/stem`.** It sizes every task (Quick / Standard /
  Initiative / High-stakes), keeps bigger work as a card with a plan
  you agreed to, writes a worklog entry only when a change earns one,
  keeps responses short and scannable, and goes deeper on demand
  through its bundled references: plan (cards, plans, the backlog,
  what done means), estimate (from this project's own record),
  research (timeboxed probes with sources and a recommendation),
  verify (done means checked against what was asked), debug
  (reproduce, root-cause, regression test), speed (notice what slows
  the project, with a number), handoff (any fresh session continues
  from files alone).
- **A board.** One zero-dependency script draws the planning folder as
  a page: Backlog, Active, Waiting, Done; each card with its owners,
  labels, progress, estimate and pull requests, opening to its
  documents. Ask your agent for "the board".
- **Two agents.** `probe` (read-only discovery, web-capable, sources
  required — research depth scales itself, one probe or several in
  parallel, without being asked) and `gate` (checks finished work
  against what was asked, runs tests, never edits). Both return
  summaries, not transcripts, and inherit the session's model.
- **No hooks.** Nothing in this bundle can block a turn, loop a
  session or hold up a compaction. The protection is that the record
  is small and written as the work happens — there is never much to
  lose.

## Install

```sh
npx skills add skrypka-mark/stem
```

installs the skill into every agent it detects (project scope by
default, `-g` for global; on Windows without Developer Mode add
`--copy`). Then type **`/stem`** (Claude Code, Cursor, and — via the
extension — Gemini CLI; **`$stem`** in Codex). That's the whole setup.

On arrival it reads the room before touching anything: the working
tree, recent commits, the cards of what is in progress, and the
lessons this project has already learned. On first run it plants its
managed block into the project's agent file — a pointer, the planning
path and the project's git rule, three lines that never change again.
From then on every session starts already knowing where things stand;
`/stem` right after a compaction resumes from the first unticked piece
of the plan.

Per-host extras, each optional:

- **Claude Code** — as a plugin, the skill and both agents arrive
  together:
  `/plugin install stem --marketplace skrypka-mark/stem`.
  Without the plugin, copy `agents/*.md` to `.claude/agents/`.
- **Cursor** — reads `.claude/agents/` and the skills directly.
- **Codex** — agents: copy `hosts/codex/agents/*.toml` to
  `.codex/agents/`.
- **Gemini CLI** — one command:
  `gemini extensions install https://github.com/skrypka-mark/stem`.

Coming from 0.1? Your planning folder keeps working as it is. If you
merged 0.1's hooks into a settings file by hand, remove them — they
are what blocked and looped. Your agent reads
`skills/stem/references/upgrade.md` and tells you what else can go.

## What using it feels like

Nothing to operate. You talk to your agent the way you already do; the
discipline sizes each request and applies exactly as much process as
it deserves.

Say "fix the login redirect bug" and the agent answers "Quick fix —
doing it directly," fixes it, tests it, and commits it the way your
project's git rule says. No file is written about it; the commit is
the record. Say "build the checkout flow" and it answers "this spans
sessions — opening an initiative," asks only the questions that
actually matter, tells you "about three hours of session work, up to
five — nine pieces at twenty minutes each, going by the last eight
initiatives here," gets your explicit yes on scope, and ticks the plan
in `docs/planning/active/checkout-flow/work.md` as pieces land. Bugs
route through reproduce-first debugging, unknowns through timeboxed
research with sources, and nothing meaningful gets called done before
it is checked against what you asked for.

It does not ask what your repository already answers, does not narrate
waiting, and never makes a commit just to note that something was
merged, deployed or went green.

Your entire interface: answer scope questions when work is big, read
the board whenever you want the state of the world, and drag a card
when priorities change. Overrides always win — "plan it" forces an
initiative, "just do it" skips one.

When a session dies, nothing goes with it: the next session —
tomorrow, another machine, a different agent app — reads the planning
folder and continues from the next unticked piece.

## The paper trail

Everything the discipline writes lives in your repository under
`docs/planning/` — committed like code, readable by humans, and
enough on its own for any fresh session to state the goal, what is
done, the decisions and the next action.

It is built so that many branches can write it at once. Every record
is either a new file or belongs to one initiative: worklog entries are
one file each, decisions are entries, lessons are one file each, and
your `CLAUDE.md`/`AGENTS.md` carries three fixed lines that hold no
state. Records ride in the commit of the work they describe, and
nothing is written after a merge to say that it happened — no commit
hashes to fill in, no "merged" or "deployed" notes. Which commit and
pull request an entry belongs to is read from git when someone asks.

When your organization keeps what is decided about the business in
one reviewed place outside the project — a company repository every
agent reads — name it in your agent file. Sessions then read it before
work that depends on it, ask when a request disagrees with it, and
propose a correction there once shipped work makes it wrong.

This repository runs under its own discipline: see
[docs/planning/](docs/planning/) for the live example.

## The board

Ask your agent for "the board" — it knows where the skill is
installed. To run it yourself, the script is `scripts/board.mjs`
inside the installed skill folder; for a project-scope install that is
`.claude/skills/stem/` or `.agents/skills/stem/`:

```sh
node .claude/skills/stem/scripts/board.mjs page    # write the page, print its path
node .claude/skills/stem/scripts/board.mjs text    # the same, as text
node .claude/skills/stem/scripts/board.mjs serve   # local: drags change the files
```

The page is one self-contained file: no dependency, no network
request, nothing stored. Drag cards between columns and press "Copy
as prompt" — paste the result into any session and the agent applies
the moves; that works from a cloud session too, where the page is
published through the host. On your own machine, `serve` makes a drag
stick by itself: it listens on 127.0.0.1 only, under an address that
holds a secret, changes only the planning files the drag names, and
never commits.

The board shows the checkout it runs in: work that lives only on an
unmerged branch appears when that branch is checked out.

## Principles

No telemetry — the plugin makes no network calls of its own, ever.
No hooks — nothing here can stop your agent from finishing a turn.
No personas — plain language, real engineering vocabulary, your
authority at every consequential decision. Honest capability claims —
where a host cannot do something, the docs say so instead of
pretending.

## License

Apache-2.0. See [LICENSE](LICENSE).
