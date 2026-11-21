---
type: decision
by: Mark Skrypka
initiative: seamless
---
# Estimates come from tick stamps, not from a third agent

Why: the one written estimate found in the field said about 40 working
days for work that took under seven calendar days. A dedicated
estimator agent was considered. Published evidence says a model ranks
work well but compresses the scale, and that a second instance of the
same model agrees with the first — so an independent estimator would
repeat the bias, at the cost of a context reload per estimate and
another host variant to maintain.

What: an estimate is arithmetic over this project's own record. Each
ticked piece carries the time it was ticked; the board script turns
those stamps into minutes per piece, pooled per initiative because
pieces ticked together cannot be told apart, and shows how earlier
estimates held. The reference multiplies pieces by that rate, takes
the slowest initiative for the upper bound, gives the range with its
basis, and keeps anything that waits on someone else out of the
number. When a plan is unusually
large or the number is doubted, the existing probe pieces the contract
independently.
