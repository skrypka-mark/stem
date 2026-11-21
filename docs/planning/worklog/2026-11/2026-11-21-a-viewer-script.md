---
type: decision
by: Mark Skrypka
initiative: seamless
---
# The skill ships one script: a viewer

Why: 0.1 ruled out any helper CLI, to stay plain instructions. Daily
use showed a real need the instructions cannot meet: seeing every
initiative at once — what is active, waiting, in the backlog, who owns
it — and moving them.

What: `skills/stem/scripts/board.mjs`, one file, Node built-ins only.
It reads the planning folder and writes one self-contained page; it
opens no outbound connection and stores nothing. Cards move by
dragging and copying the moves as a prompt for the agent, which works
anywhere, including cloud sessions. For local sessions the owner also
chose a `serve` command: loopback only, under an address that holds a
secret, started on request and with the user's approval, changing
only the planning files a drag names and never committing.

An independent review found that a link nested inside a link's target
could run script in the page. The renderer now parks every tag it
writes before the next pattern runs, and a test builds thousands of
inputs from the dangerous pieces to hold that.

The line that holds: the records stay the source of truth and the
discipline works without the script ever being run. An existing
board tool was turned down because each brings its own data model and
runtime, and several store volatile fields that would bring the
conflicts back.
