# stem.cooking

Engineering discipline for coding agents, shipped as skills. This
repository builds itself under its own rules.

<!-- stem -->
Always work through the stem skill: size the work, keep the planning
docs current, verify before done.
Planning docs: docs/planning/
Git: the repository owner runs Git — never init, commit, or push without being asked.
<!-- /stem -->

## Commands

- `pnpm install` — install workspace dependencies
- `pnpm check` — validate the skill, the versions, and that no hooks ship
- `pnpm test` — the board script's tests and the merge-conflict tests
- `pnpm lint` — markdown lint
- `pnpm build` — build the site shell

## Invariants

- No telemetry, no network calls from the plugin — ever. The board
  script may listen on loopback when the user asks for it; it never
  dials out.
- No hooks. Nothing this repository ships may block, judge or delay a
  turn or a compaction.
- Public copy always says `stem.cooking`, never the bare short name.
- This repository stands alone: no references to other workflow
  products' branding or history, anywhere, by convention.
- `skills/stem/` (one skill plus its references) is canonical; there
  is no build step for plugin content. Its one script has no
  dependencies, and the discipline works without ever running it.
- Version lives once in `package.json`; manifests must match
  (`scripts/check.mjs`).

## Current state

The cards under `docs/planning/active/` are what is in progress; the
newest files under `docs/planning/worklog/` are what changed and why.
`node skills/stem/scripts/board.mjs text` prints both at a glance.
