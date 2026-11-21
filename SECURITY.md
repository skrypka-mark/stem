# Security

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting ("Report a
vulnerability" under the Security tab) once this repository is public.
Do not open a public issue for anything security-relevant.

## What to include

What you found, where (file and line where possible), how to reproduce
it, and what an attacker could do with it.

## Scope notes

The plugin is instruction content plus one script,
`skills/stem/scripts/board.mjs`. It ships no binaries and no hooks,
runs no telemetry, and makes no network calls of its own.

The script reads a project's planning folder and writes one page. It
reads and moves nothing through a symlink — not a card, a document, a
column, or a planning folder that leads out of the repository — and
writes over nothing but an earlier board. Planning documents are escaped before any markup is
added, and the page's safety rests on that renderer: the static page
carries no content-security policy of its own, because hosts that
publish it wrap it in theirs.

Its `serve` command, run only on request, listens on 127.0.0.1 under an
address that contains a random token, refuses any request whose Host
is not its own address, sends the page with a policy that runs its one
script and forbids framing, and changes planning files only for a
request that also carries the token as a header and a JSON body, and
whose Origin, when the browser sends one, is the server's own.

If you find a way to make the script read or write outside the
planning folder, reach the server from another origin, or run markup
from a planning document in the page, that is exactly the kind of
report we want. So is any way a lessons file, which agents read on
arrival, could be used to steer one.

## Response

Reports get an acknowledgment within a few days and an honest
assessment of severity and timeline. Fixed issues are credited in the
CHANGELOG unless you prefer otherwise.
