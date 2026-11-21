# Development

## Layout

```text
skills/stem/              the skill — SKILL.md entry + references/
                          (plan, estimate, board, research, verify,
                          debug, speed, handoff, upgrade); canonical,
                          no build step
skills/stem/scripts/      board.mjs — the one script the skill ships:
                          Node built-ins only, no network
commands/stem.toml        gives Gemini CLI a /stem command via the extension
agents/                   probe, gate (Claude Code + Cursor read these)
hosts/codex/agents/       Codex TOML variants of the same two agents
.claude-plugin/           Claude Code plugin + marketplace manifests
gemini-extension.json     makes this repository a Gemini extension
apps/site/                stem.cooking site (Astro; landing page is a
                          later initiative)
docs/planning/            this repository's own planning docs (dogfood)
scripts/                  zero-dependency validation and tests (Node)
```

There is no `hooks/` folder, on purpose. A plugin's `hooks/hooks.json`
is loaded by default, and `pnpm check` fails if one comes back.

## Scripts

- `pnpm check` — `scripts/check.mjs`, one file, three jobs: the stem
  skill is intact (valid frontmatter, description within budget, every
  reference file present and routed to from SKILL.md, the board script
  in place); the bundle ships no hooks; and the version in
  `package.json` matches all three manifests plus the intro template's
  version line. All three failure classes are silent at runtime, which
  is why they are checked here.
- `pnpm test` — `node --test` over `scripts/*.test.mjs`.
  `board.test.mjs` covers the
  board script: parsing, the page, moves, the local server's refusals.
  `merge.test.mjs` builds throwaway repositories and proves that two
  branches which each follow the skill merge without conflict — and
  that the 0.1 shapes did not.
- `pnpm lint` — markdownlint (tuned for prose-heavy skill markdown).
- `pnpm format` / `pnpm format:check` — prettier.
- `pnpm build` — builds `apps/site`.

## The board script

`node skills/stem/scripts/board.mjs` draws this repository's own
planning folder; `text`, `numbers` and `serve` are its other commands
(`--help` lists them). It must stay a single file with no
dependencies: the skill is installed by copying its folder, and the
discipline has to work on machines where the script is never run.

## Versioning and release

Bump the version in `package.json` only, then run `pnpm check` — it
fails until the three manifests agree. Every distributed version gets a
CHANGELOG entry and a Git tag. `CHANGELOG.md` is release notes; the
entries under `docs/planning/worklog/` are this repository's own
record — they are different documents on purpose.

## Pre-commit

Husky runs lint-staged (markdownlint + prettier).
