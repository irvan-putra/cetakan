# Roadmap

What this template still has to learn from the repo it was extracted from, in the order the
work should land: cheap and high value first. Each item says what done looks like, so it can be
closed by looking at the repository rather than at a conversation.

Nothing here is done yet. What has landed is in the commit log, and the checks that run today
are in the README.

## 1. Lint scope and rules, and the error-surfacing policy written down

ESLint runs the recommended rules over the site scripts and the tools. That set passes an empty
catch that swallows a failure, and a fallback that invents a value, which are the two ways this
project has lost time. The rules that catch them were proven on bendang and are not here yet.

The same item carries the policy in words, because the rules are only its mechanical half: a
failure that can be handled is handled, one that cannot is allowed to propagate, a catch that
has to exist says what failed, a specific message that already tells the player something
useful outranks a generic one and is never replaced by it, and nothing is swallowed silently.

Done looks like: an empty catch in `tools/` fails `npm run lint`; a `throw` of a bare string
fails it; a useless catch fails it; the policy is a section of the README with the rules named
beside it; and a test fails if a failure is swallowed in the code the tests drive.

Tracked as issue #1.

## 2. The fallback rule with its tests

A local rule against a literal fallback on a read of state (`state.value || 0`, `list || []`),
which substitutes a plausible value the reader then takes as fact. It starts as a warning while
its findings are swept, and each finding is either a deleted fallback or a field made explicit
where the state is built.

Done looks like: the rule and its own tests sit in `tools/eslint_rules/`, the tests run inside
`npm run unit`, the run prints how many findings are left, and the condition for turning the
rule from a warning into an error is written down next to the rule.

Tracked as issue #2.

## 3. Coverage including tooling

The JavaScript coverage gate is at 100% of lines, branches, functions and statements, but it
measures only what the unit tests load. The tools that do the checking are measured by nothing,
so a broken path in a checker is invisible until it runs in CI.

Done looks like: the coverage run drives the checkers as well as the site, test files are
excluded by name rather than by accident, a deliberately uncovered branch fails the run, and the
README's coverage row says exactly what is gated and what is only reported.

Tracked as issue #3.

## 4. The CI shape

One job runs every check in order, with no cache, and the binaries are downloaded again on every
run. That is honest at two minutes and will not be at ten.

Done looks like: the checks run as separate jobs so the wall clock is the slowest group rather
than the sum; `node_modules`, the npm cache, pip and the fetched binaries are restored by
version and lockfile hash; a group whose inputs did not change reports as skipped, never as
passed; the coverage slices merge into one report; and the local command still runs the same
list in the same order.

Tracked as issue #4.

## 5. The size guard at page level, with a warn band

The guard counts raw bytes per file. Raw bytes are not what a phone downloads, and a page can
grow in gzip weight while no single file crosses its budget.

Done looks like: every published page is measured, raw and gzip, per file and as a total for
that page; a page in a warn band prints a warning and passes; a page over its total fails; and
`npm run size -- --write` refreshes the numbers from a clean build.

Tracked as issue #5.

## 6. The Lighthouse report

Nothing measures the published page as a browser sees it.

Done looks like: a scheduled weekly run plus a manual one against the live pages, a history file
in the repo with one entry per run (score plus largest contentful paint, total blocking time and
cumulative layout shift per page), the first entry committed by hand, and the run reports rather
than fails.

Tracked as issue #6.

## 7. The type check per page

One TypeScript program covers every page at once. That works while there is one page; with two
pages that load different scripts, one program lets globals leak between them and stops
modelling what a browser actually loads.

Done looks like: one program per page, plus one for any script no page loads, plus node shims
for the files that also run under node; a type error names the page it came from; and a second
page with different scripts cannot see the first page's globals.

Tracked as issue #7.

## 8. One pinned toolchain for local and CI, with mise

Seven pushes in a row went red on the same small file, each at a different check, because the
local box and the CI job were running different versions of ruff, pyright, yamllint and
actionlint. The local gate exists and mirrors the commands, but it can only mirror the commands,
not the versions.

Done looks like: a `mise.toml` pinning node, python and the check tools; the check list as mise
tasks in the job's order; a committed lockfile; CI installing through mise-action with the locked
install, so the workflow no longer installs its own Python tools; `npm run check` kept as an
alias to `mise run check` so nothing documented breaks; a fresh clone's `mise run check` and the
CI job printing the same ruff and pyright versions; a deliberate version bump in `mise.toml`
showing up in both places; and the README naming mise as the real entry point.

Tracked as issue #8.
