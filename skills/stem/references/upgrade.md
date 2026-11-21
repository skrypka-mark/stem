# upgrade — a project that ran 0.1

Everything written under 0.1 keeps working. Change only what is listed
here, only when it is cheap, and never as a commit of its own unless
the user asks for the cleanup.

Never ask whether to upgrade. Nothing records a no, so the question
would come back every session. One line in the arrival reply is
enough — "this project is on the 0.1 layout; say 'upgrade' and I will
clean it up" — and the cleanup happens when the user asks for it.

What to recognise, and what to do with it:

- **`worklog.md`** — one file, entries prepended, each with a `Ref:`
  line. It is frozen: never add to it, never fill in a `Ref:`, never
  split it into files. New entries are files under `worklog/`.
- **A `Now:` line in the managed block**, often grown to paragraphs.
  What it says belongs in each initiative's card. Replacing the block
  with the static form touches a file every open branch has edited, so
  do it once, on the default branch, as its own small change, when the
  user asks for the upgrade.
- **Standing rules that collected in the block.** They are the
  project's, not this discipline's. The upgrade moves them into the
  agent file proper, outside the markers.
- **`decisions.md` in an initiative.** Leave it. New decisions are
  worklog entries of type `decision` with `initiative:` set.
- **A `work.md` without frontmatter.** The board reads its title from
  the heading. Add the card's frontmatter the next time that
  initiative is worked on.
- **A status paragraph at the top of `work.md`.** Stop adding to it;
  the plan's ticks are the status.
- **Finished initiatives still under `active/`.** Archive each with
  the next change that touches it, or all together when the user asks
  for the upgrade.
- **Hooks from 0.1** that were merged by hand into a host's settings —
  a Stop or PreCompact prompt, a stop follow-up, a compaction block.
  They are what blocked and looped. Say where they are and that 0.2
  ships none; removing them is the user's to approve.
- **A second copy of the skill**, vendored into the project next to an
  installed one. Two copies with different rules is how planning paths
  come to disagree. Say which one this session loaded, and suggest
  keeping one.
- **Workarounds built for 0.1** — a mirror folder kept so a hook would
  pass, commits that only record other commits, rules about filling in
  references. Name them; they can go.
