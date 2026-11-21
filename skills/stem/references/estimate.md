# estimate — from this project's record, not from feel

Estimate when an initiative's scope is being agreed, and whenever the
user asks how long something will take. Not otherwise.

The unit is hours of session work: the agent building, with the user
within reach. Never working days, weeks or sprints — those describe a
team's calendar, not this work, and they come out wrong by a multiple.

## The procedure

1. **Pieces first.** No plan, no estimate: say "the plan comes first"
   and piece it (`plan.md`). Split any piece that will not finish in
   about an hour and a half.
2. **This project's numbers.** Run the board script in this skill's
   folder — `node <skill folder>/scripts/board.mjs numbers`. It prints
   minutes per piece here: the session time between tick stamps,
   pooled over recent initiatives, with the fastest and the slowest
   initiative, and how earlier estimates held. That time includes the
   user's replies and short waits and leaves out breaks of two hours
   or more. Without Node, read `started` and the tick stamps of the
   last few archived cards yourself: minutes worked over pieces
   ticked, for each.
3. **Multiply.** Likely is pieces × this project's minutes per piece.
   Upper is pieces × the slowest initiative's rate. When the record is
   thin — the script says so below three initiatives and ten pieces —
   use 30 minutes likely and 90 upper for each piece, say it is a
   default, and say what little the record shows.
4. **Show the record, do not scale by it.** The rate in step 3 is
   already what happened here. Say how earlier estimates held — "4 of
   the last 5 held" — and correct by hand only for something the
   record cannot know: a kind of work this project has not done
   before.
5. **Name what is outside the build.** Anything that waits on someone
   or something else — another person's review, an approval, a store,
   a vendor — is listed by name with its usual length. It is never
   folded into the number.

## Saying it

Three or four lines. Always a range, always what it rests on:

```text
About 3 hours of session work, up to 5 — nine pieces at 20 minutes
each on this project's record (61 pieces, 8 initiatives; the slowest
ran 35). Needs from you: scope agreement, one review, acceptance.
Outside the build: app-store review, usually 1–3 days.
```

Write the range into the card (`estimate: 3–5h`) when scope is agreed.
If the first piece lands far outside its share, or the scope changes
by agreement, estimate again and replace the line — git keeps the old
one.

## Never

- a single number, or a range without the count it rests on;
- days or weeks, unless a named outside wait carries them;
- a size taken from how big the work feels, or from what a team would
  need;
- padding — uncertainty belongs in the upper bound;
- an estimate for a plan that has not been pieced.

When a plan is larger than anything on record, or the user doubts the
number, have the probe agent piece the contract on its own, without
seeing your count, and compare the two.
