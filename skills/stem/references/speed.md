# speed — keep the project fast to work in

Teams that ship fast keep their loop short. Part of the work here is
noticing when the loop has grown, and saying so with a number.

## While building

- Run the narrowest check that proves the piece — one test file, one
  package's typecheck — and the full set once, before the work ships.
- Start anything that takes more than a few seconds in the background
  and keep working; read the result when it arrives.
- Never wait in a loop. Waiting on CI or a delegate means ending the
  turn, not polling.
- Build or check independent pieces side by side where the host allows
  delegates.
- Use the project's own commands as written. A command that needed a
  workaround twice is a lesson; a third time, it is a fix.

## What to notice

Measure before proposing — a duration, a count, a rate:

- a check or a CI run that takes minutes, and where the minutes go;
- CI or preview builds that run for changes that cannot affect them —
  planning docs, for one;
- a test that fails and then passes with nothing changed;
- an install, a build or a codegen step repeated with nothing cached;
- a manual step done the same way every time;
- a hook or a guard that fires more often than it helps.

## What to do about it

A fix that sits on the path of the piece in hand, small and safe: make
it, and say so. Anything else is not this work. File it in the backlog
with a `speed` label — what is slow, the measurement, the proposed
change, and what it should save. Changing a pipeline, a test setup or
a team's workflow is the user's decision; the card is how they get to
make it.

One caution worth carrying: skipping CI for some paths leaves required
checks pending on pull requests that touch only those paths. Propose
it together with how the project's required checks will be satisfied.
