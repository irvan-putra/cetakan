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

## A claim about a repo is a claim about its tree

Before saying what a repo cannot hold, list what it holds. "A Pages repository cannot carry an
APK" is the kind of sentence that sounds structural and is wrong: Pages publishes a folder, a
release attaches a file, and one repo does both. One call settles it, and the report names the
call:

```text
gh api repos/OWNER/REPO/git/trees/main?recursive=1 --jq '.tree[].path'
```

The same rule catches the smaller version of the same mistake: "this repo has no such link" when
the link is in `SOURCES.md` with a `www.` in it, or the file is there under another folder name.
Three links were reported missing from a file that had all three. In both cases the fix is the
same: say what you listed, not what you assumed.

## An excused range is printed, not commented

A coverage tool can excuse a range with a comment in the source. The reader of the figure never
sees it, so a gate can read 100% while something inside it was excused - which is the shape this
repository refuses everywhere else, and it applies to its own coverage too.

`ci/coverage-exclusions.json` holds the exceptions, one entry per excused range:

```json
{
  "file": "site/one.js",
  "measure": "branch",
  "line": 30,
  "why": "why it cannot be reached"
}
```

`ci/check_coverage_exclusions.py` prints every entry above the verdict and fails an entry whose
reason has gone - its file is not in the report, or nothing is short at its line any more - so an
exclusion cannot outlive the thing it was written for. `ci/test_coverage_exclusions.py` tests the
checker's own rules, and runs in the code checks.

The checker reads a report only through an adapter, because a repository with a different gate has
to supply its own:

- `--from-c8 <coverage-final.json>`: the worked example, for the JavaScript slice. It needs `json`
  among the c8 reporters, which `.c8rc.json` now asks for.
- `--from-short <file>`: the normalised list anything else can write, so a pytest, cargo-llvm-cov or
  JaCoCo slice is a small writer rather than a second checker:

  ```json
  {"short": [{"file": "app/one.js", "measure": "branch", "line": 30}, ...]}
  ```

  with measures `statement`, `branch`, `function` and `line`.

What a copy into another repository must supply: the entries file, the adapter for its own tool,
and a step that runs the checker where the report exists. What it must not supply is a second
checker: the rule is the same everywhere, and two of them drift.
