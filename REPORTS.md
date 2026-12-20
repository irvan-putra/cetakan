# How a report ends: with what was not verified

Every check in this template says what it ran. None of them says what it did not run, and that
is the half a reader needs before they can trust the other half.

A green run reads as "this is fine". It usually means "the part I measured is fine", and the
reader has to work out the rest, and mostly does not. The gap comes in three shapes: a stage
that did not run (the slow tests, a device, a browser), a subject that was not covered (a
family of models, a page, a file), and an environment that was not tried (another platform, a
GPU, another Python version). Each one is cheap to name and expensive to leave out, because
the reader who assumes the wrong thing is the one who ships on it.

## A worked example

The research note at [vanipy.com/kaji/saturncube/](https://vanipy.com/kaji/saturncube/) is a
note about someone else's project, so it had to be clear about the line between what was read,
what was run, and what was neither. It does that in two places:

- A box at the top, before any claim, naming what was read at a fixed commit and what was
  installed and run, then the list of what was not: the full test suite, any GPU, Windows and
  macOS, the notebooks, the docs site build.
- A section at the end, "What stays unverified", which says the full suite was not run (two
  files were), that 89 of the project's 144 registry entries are never simulated by its own
  checker, that the named architectures were not compared against published numbers, and that
  no experiment in the repository shows the library makes research work faster.

The same habit belongs in a report a check writes, not only in prose a person writes. The
scheduled job's report, a Lighthouse run, a check group that failed: each ends better with one
line saying what did not run and why.

## Where this is not enforced

Nothing in `npm run check` requires a report to name its gaps. A report that omits them still
passes, and a check group that was skipped prints its reason only when it is skipped, not when
the run is green. This note is a rule for the person or agent writing a report, not a check.
