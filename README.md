# cetakan

_Cetakan_ is Indonesian for a mold. This is a GitHub template repository: a tiny static site
with the checks the other repos here run, already wired up, and a demo page that publishes
to GitHub Pages. Make a new repo from it and the checks run from the first push. The demo
as it ships: [vanipy.com/cetakan](https://vanipy.com/cetakan/)

Why mise, hk and axe-core are the tools in that check set, and what
each one costs, is on
[Our five check tools](https://vanipy.com/kaji/check-tools/).

The roadmap is [ROADMAP.md](https://github.com/irvan-putra/cetakan/blob/main/ROADMAP.md): one line per item, each pointing at its issue.

## Use it

1. On the repo page, press **Use this template**, then **Create a new repository**. Pick a
   name and make it public.
2. Run the deploy once from the Actions tab. If it says Pages is not on, open Settings, Pages
   and set Source to **GitHub Actions**, then run it again. That is the only manual step, and
   it happens once per repository; the demo (and later your site) deploys from
   `.github/workflows/pages.yml`.
3. Replace `site/index.html` and `site/app.js` with your own. Keep tests in
   `tools/unit_tests.js`.
4. Edit `AI-DECLARATION.md`: put the tools you actually used on the "Tools used" line.
5. Start `SOURCES.md`: every external link that belongs to this repo's subject, with the date it
   was sent, what it is and where the repo uses it. The rules, and how a link is matched against
   the repo, are in that file, and `tools/check_sources.js` enforces them in `npm run check`.
6. If the repo will ship a real Android app, read
   [android/APP-CONVENTIONS.md](https://github.com/irvan-putra/cetakan/blob/main/android/APP-CONVENTIONS.md) before the first release. One repo
   holds both the site and the app, and that file has the identity, signing, release and gate
   rules; [android/PAIRED-FEED.md](https://github.com/irvan-putra/cetakan/blob/main/android/PAIRED-FEED.md) is a payload only the app can read.
7. Check `LICENSE` (AGPL-3.0, copyright Irvan Putra) and change it if the new repo is not his.
8. Install mise (`curl https://mise.run | sh`), then `mise install --locked`, then `npm install`, then `npm run check`.
9. Commit as `irvan-putra`, at the address `MAINTAINERS` names, and push with `ci/push.sh`: run
   `. ci/git-identity.sh` before you commit, so the identity comes from the recorded lists instead
   of whatever the shell happens to hold. If the new repository is not his, edit `MAINTAINERS`;
   leave `CONTRIBUTORS` empty until somebody else's commits land there. "How work lands here" has
   the rules and the reason they are shaped this way.

## How work lands here

Two rules, and they hold together: the identity every commit carries, and the shape the
work arrives in.

**Big work goes on a branch.** Some tasks are big enough that a running record matters more
than a tidy history. Those commits go on their own branch, one commit per meaningful step,
and the pull request is opened when the branch starts, not when it is finished. The pull
request is then the running record of the work, and it merges when the checks are green.
Small fixes stay direct to `main`, where a green run is the whole review they need.

**Push the moment a commit exists.** A commit that only lives on the machine that made it is a
commit one accident can lose. Every meaningful commit is pushed as soon as it exists, on its
branch when the work is big, and a branch is pushed as soon as it is created, so nothing sits
local waiting for a batch. Pushing early is also what makes the branch rule work: the pull
request is the running record only if the commits are there to read.

**Read the commit's own `--stat` after committing.** A commit can differ from the tree you
think you committed. On 28 December 2026 a version bump changed a page's version line and the
change never reached the commit: four characters leave the file the same size, its mtime matched
the index entry, and git answered "unchanged" from the stat data without reading the content.
`git status` and `git diff` both said clean while the file on disk said something else, and the
guard caught it one commit later on `main`. The habit that finds it is the cheap one: after
committing, read `git show --stat HEAD` and check that every file you changed is in it. A file
that is missing there is missing for a reason, and the reason is usually worth knowing.

**Every commit carries a recorded identity.** Commits here are authored and committed by
`irvan-putra`, at the address `MAINTAINERS` names. The identity is not remembered by whoever
commits, and it is not a comment inside the guard: it lives in two files at the root, and the guard
reads them.

- `MAINTAINERS`, in the Linux kernel's shape: `M:` the maintainer written `Name <address>`, `S:`
  the status of the entry, `F:` what it covers. This is who owns the repository.
- `CONTRIBUTORS`, in the kernel's `CREDITS` shape (`N:` name, `E:` address, `D:` what they
  contributed): everyone else whose commits are here. This is who has landed work.

Why a recorded file, and not something tidier:

- **Not a comment in `ci/git-identity.sh`.** That file is copied into every repository, so an
  address written there is an address written everywhere, and a personal-data check reads a file
  like that as leaked data. On 2026-12-22 that was five lines across the family and a blocked
  deploy.
- **Not a CI variable.** The guard also runs on a laptop, before the commit object exists, where
  Actions variables do not exist. A local fallback with nothing to compare against is how the
  invented identity of 2026-12-22 was written in the first place.
- **Two lists, not one.** "Who is responsible for this repository" and "whose commits are in it"
  are different questions. One global list of third parties could not say which repository a person
  belonged to, so it allowed that person everywhere.

`ci/push.sh` sets the identity from `MAINTAINERS`, refuses a commit whose author or committer is an
address neither list names and is not a bot's, and then reads the branch back from the remote to
check that the tip it verified is the tip that arrived. An address named in `PUSH_IDENTITY_ALLOW`
passes for that one push; nothing else does.

**An outside contributor is recorded by the pull request that brings them.** Their first commit
carries an address neither list names, and an allowlist cannot tell that apart from an address an
agent invented, so the address has to be recorded before the commit lands.
`.github/workflows/contributors.yml` does it: when a pull request brings an identity neither list
names, it adds it to `CONTRIBUTORS` on the default branch through `ci/record-contributor.py`, so
recording a contributor is part of accepting their contribution and nobody has to remember it.

The workflow runs on `pull_request` and `push`, and not on `pull_request_target`. GitHub's default
event policy blocks `pull_request_target` in public repositories, so a workflow that starts with it
never loads at all: every run is a `startup_failure` with no job and no log, which is a red check on
every push for nothing. `pull_request` needs no policy change: a pull request from a branch in the
repository gets a token that can write, so it is recorded before it merges, and a pull request from
a fork gets a read-only token, so that job is skipped and the push that lands the work records it
from the commits the push carried. Nothing from the pull request is checked out or run either way:
it reads commit metadata and edits one file.

The guard files, `MAINTAINERS` and the recorder are copies of patuh's own (`irvan-putra/patuh`),
and patuh fails a repository whose copy drifts from them. Fix the rule in patuh first, then copy it
in with patuh's `tools/sync_push_guard.py`, which also creates an empty `CONTRIBUTORS` where a
repository has none. `CONTRIBUTORS` is never replaced by that tool: every repository's list of
people is its own. The pre-commit hook refuses a commit that would carry an address neither list
names, before the commit object exists.

The Android projects under `android/` carry notes on building without a preinstalled SDK: see [android/TOOLCHAIN.md](https://github.com/irvan-putra/cetakan/blob/main/android/TOOLCHAIN.md).

## The demo page

`npm run build` writes the published site to `_site/`: it copies `site/` and renders this
README into the "Read the README" section of the page, so the demo at
[vanipy.com/cetakan](https://vanipy.com/cetakan/) always shows the current documentation.
The page is built once at deploy time, not fetched in the browser, so the README is part of
the published HTML. The deploy workflow publishes `_site/`, and the table in it scrolls
sideways on a phone instead of pushing the page wide.

When you start your own project, remove it in three places:

1. `site/index.html`: delete the whole `<section id="readme">` block, marker comment and all.
2. `package.json`: delete the `build` script, and drop `build` from the list in
   `tools/check.sh`.
3. `tools/build_site.js`, its tests in `tools/unit_tests.js`, and the `marked` dev
   dependency: delete them. In `.github/workflows/pages.yml`, publish `site` instead of
   `_site`: `npm run check` no longer builds anything once `build` is out of
   `tools/check.sh`.

Leave the marker comment in place and the build fails on purpose, rather than shipping a
page with an empty section.

## Container plus a scheduled job

Two more shapes, both free: a small server in a container, and a job that runs on a clock.
Neither needs an account, a card or a paid service.

### The server

`server/` is the whole server: node's own `http` module, two endpoints, no dependencies.
`/health` is the one a container check asks, `/hello?name=Ani` greets the way the demo page
does. Run it on your machine, no container needed:

```sh
node server/main.js
curl http://localhost:8080/health
```

Or in the container, with Compose (free, no account):

```sh
docker compose up --build
```

Or build and run the image by hand:

```sh
docker build -t cetakan-server .
docker run --rm -p 8080:8080 cetakan-server
```

`Dockerfile` and `compose.yaml` are the only container files, and the image holds the
server and nothing else. `.github/workflows/image.yml` builds the image, starts it, waits
for `/health` to answer and prints the container's log. That is the check for the
container: it runs in CI, not in `npm run check`, so a JS-only project never needs Docker
installed.

### The demo page asks the server

The published page is static, so most of the time nothing is behind it and the page says
so instead of pretending. It asks `/health` at `http://localhost:8080` unless the address
says otherwise: `?server=http://127.0.0.1:9000`, or the address field on the page and
**Ask again**. Start the container, open the demo with `?server=http://localhost:8080`, and
the page answers "The server at ... answered /health. It is running."

The demo is served over https and some browsers refuse to let it call `http://localhost`.
If yours does, run the demo on your own machine: `npm run build`, serve `_site/`
(`python3 -m http.server --directory _site` is enough), and open it there.

### The scheduled job

`.github/workflows/scheduled.yml` runs `tools/scheduled_job.js` every day at 03:17 UTC,
and on demand from the Actions tab. The script prints a small report and adds it to the
run page through `GITHUB_STEP_SUMMARY`. Replace its body with your own work; the shape, a
cron plus a script plus a summary, is the part worth copying.

Two things to know. A schedule only runs from the default branch, and GitHub turns it off
after 60 days without a commit in the repository. On a public repository the minutes are
free; on a private one they come out of the monthly included minutes.

### If you add a paid host later

The rule here: every path that ships costs nothing and needs no card to try. That is why
there is no Fly, Render, Railway or Cloud Run config in this template, and why GitHub
Pages stays the default for the static site. If you add one anyway:

1. Write its price, and what happens when the free allowance runs out.
2. Write how to stop it, and check that stopping it really stops the billing.
3. Keep the static site on Pages.

To drop the container and the job: delete `server/`, `Dockerfile`, `compose.yaml`,
`.dockerignore`, `.github/workflows/image.yml` and `.github/workflows/scheduled.yml`, the
`<section id="server">` block in `site/index.html`, the server part of `site/app.js`, and
`tools/scheduled_job.js` with its tests in `tools/unit_tests.js`. Then run `npm run check`.

## What runs

| Check         | Command               | What it does                                                                                                                                                                                                                                                                                 |
| ------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint          | `npm run lint`        | ESLint, recommended rules plus the four that stop a failure going quiet, on the site scripts, the tools and the server                                                                                                                                                                       |
| Fallbacks     | `npm run fallbacks`   | Prints how many findings the fallback rule below has left, and where. It reports and never fails                                                                                                                                                                                             |
| Format        | `npm run format`      | Prettier on every file, except what `.gitignore` and `.prettierignore` list: generated output, `android/`, the lockfile                                                                                                                                                                      |
| Duplication   | `npm run duplication` | jscpd over `site/`, `tools/` and `server/`: any clone of 70 tokens or more fails the run. The ratchet is zero, so a clone is extracted into one module rather than excluded or tolerated                                                                                                     |
| Mutation      | `npm run mutation`    | `tools/mutation_check.js` plants one fault at a time in a checker and requires that checker's own tests to fail. A suite that passes against a broken checker is a finding, and the list of faults lives in `tools/mutants.json`                                                             |
| HTML          | `npm run html`        | html-validate, recommended rules                                                                                                                                                                                                                                                             |
| CSS           | `npm run css`         | stylelint on the CSS inside the pages and on `.css` files                                                                                                                                                                                                                                    |
| Markdown      | `npm run markdown`    | markdownlint                                                                                                                                                                                                                                                                                 |
| Sources       | `npm run sources`     | `tools/check_sources.js` reads `SOURCES.md`: every entry needs the date, the link, what it is and where this repo uses it, a file it names has to be a file the repo tracks, and the same link twice in two spellings fails. A line missing a part fails with its number and what is missing |
| YAML          | `npm run yaml`        | yamllint and actionlint on the workflows                                                                                                                                                                                                                                                     |
| Types         | `npm run types`       | TypeScript `--checkJs`, strict, one program per page plus the tools and the server. Types are JSDoc comments, so there is no build step                                                                                                                                                      |
| Coverage      | `npm run coverage`    | c8 over `site/`, `server/` and `tools/`, the lint rule included, failing below 100% of statements, branches, functions and lines; test files are excluded by name                                                                                                                            |
| Python        | `npm run python`      | ruff (lint and format) and pyright in strict mode on `tools/` and `tests_py/`                                                                                                                                                                                                                |
| Python tests  | `npm run pytest`      | pytest under coverage.py, branch coverage, fails below 100%                                                                                                                                                                                                                                  |
| Page titles   | `npm run titles`      | `tools/check_titles.py`, the demo Python script: every page needs a `<title>`                                                                                                                                                                                                                |
| Accessibility | `npm run a11y`        | axe-core in headless Chrome over every built page in `_site/`: a label that is present but clipped, a control with no accessible name and a colour that fails contrast all fail the run. Layout is the reason it needs a browser                                                             |
| Bombadil      | `npm run bombadil`    | Bombadil drives `_site/` in headless Chrome for a minute, taking random actions, and fails on an uncaught exception, an unhandled rejection, a console error or a 4xx. It describes no page: it checks that nothing throws under actions nobody wrote                                        |
| Links         | `npm run links`       | lychee on pages and Markdown, local paths and fragments included, no external host contacted, and the step fails if it checked none                                                                                                                                                          |
| Web links     | `npm run links:web`   | lychee with external URLs too. Manual only: it contacts third-party hosts                                                                                                                                                                                                                    |
| Secrets       | `npm run secrets`     | gitleaks with its default rules over the whole git history. Any hit fails the build                                                                                                                                                                                                          |

`npm run check` runs every one of them, with nothing left out, in the order
`tools/check_groups.json` lists. Each check that takes its file list from `git ls-files` runs
`tools/have_files.sh` first, which fails when the list is empty: a glob that stops matching
is an error, never a step that passes without checking anything, and the link check fails
the same way when it verified no link. It fetches what it needs
itself: gitleaks, lychee and bombadil are pinned to a version and checked against their
sha256, and the pinned pytest and coverage go into a virtualenv, all inside
`.tools/` (gitignored). Everything else comes from mise: see "The toolchain".
The first run takes a couple of minutes because of the downloads; after that it skips what
is already there. A single check can be run on its own too (`npm run links`, `npm run
secrets`): each goes through the same bootstrap, so there is nothing to install by hand.
The workflow in `.github/workflows/code-checks.yml` runs `npm run check`, and `codeql.yml`
adds CodeQL code scanning. The deploy workflow `pages.yml` runs the same `npm run check`
before it publishes, so a commit that fails lint, the links, the secret scan or the tests
never reaches the site.

Links are checked locally by default. `npm run check` runs `npm run links`, which is
lychee with `--offline`: local files, paths and fragments, with no request leaving the
machine. `tools/check_links.js` wraps it and fails when the run checked no link at all, the
same rule `tools/have_files.sh` applies to an empty file list: a link check that looked at
nothing is an error, never a pass. The demo page carries two real local links, so a fresh
clone has something to check on its first run. The external check still exists as `npm run links:web`, but nothing runs it
automatically, so a project that copies this template does not contact other people's
hosts on every push. Run it by hand when you change a citation, or from the Code checks
workflow with the `web_links` box ticked.

### The bombadil run

Bombadil is property-based testing for a web UI: it drives the page with random actions and
checks properties that hold for any page, rather than a script of particular cases. The defaults
are the whole specification here: no uncaught exception, no unhandled promise rejection, nothing
logged as an error, and no 4xx or 5xx response.

The check exists because of what those four properties catch that nothing else in this table
does. On the site this template was extracted from, bombadil found three pages in 35 seconds
whose script block threw on load: html-validate parsed them, their links resolved, axe passed,
and the block sat after the content, so no reader saw it either.

- It drives `_site/`, served from this machine on `127.0.0.1`, and never a deployed URL: a check
  that contacts a real site is an external-site check, and those are manual here.
- The run is time-boxed at sixty seconds, and the check stops waiting a hundred and twenty
  seconds after that, so a wedged browser cannot hold a job open. `npm run bombadil --
--seconds 20` is a shorter run.
- A repository with no `site/` directory, or a build that produced nothing, fails and says which
  of the two it was. The check is only for a repository that builds a site, so wiring it without
  one is a misconfiguration: a check that did not run must never look like a check that passed.
- A green run prints what it explored: the states it reached, each kind of action and how many
  times it took it, and the locations it visited. A run that drove nothing fails rather than
  passing, the same rule `tools/have_files.sh` applies to an empty file list.
- A violation keeps its trace at `.tools/bombadil/trace.bin` and prints the command that replays
  it, with the one-line command that serves `_site/` on the same port for the replay. The CI job
  uploads the trace as an artifact when the step fails.

### The commit hook

A fresh clone gets a git pre-commit hook from `npm install` (npm runs `prepare`, which runs
`ci/install-hooks.sh` and sets `core.hooksPath` to `tools/hooks`). Nothing to install by
hand. It runs before every commit and stops the commit when any of these fails:

- the commit identity: a commit that would be authored by an address neither `MAINTAINERS` nor
  `CONTRIBUTORS` names, and that is not a bot's, is refused before the commit object exists, with
  the fix named.
- `gitleaks git --staged`: a secret in the changes being committed, before it ever reaches
  the history.
- `prettier --check`, plus `eslint` on the staged `.js` and `markdownlint` on the staged
  `.md`: the cheap checks, on the files in the commit only, so a broken format or lint does
  not have to wait for CI.

If the repository already has its own `core.hooksPath`, the installer says so and leaves it
alone rather than overwriting your hooks. `git commit --no-verify` skips the hook; CI runs
the same checks anyway, so a skipped hook still cannot land a secret on `main`.

### The secret scan

gitleaks reads every commit, not only the latest, so a secret that was committed and then
deleted still fails. The checkout fetches the full history, every branch included, so a
secret on any branch fails too. There is no allowlist. If a test needs something that
looks like a secret, build the string at run time instead of committing it.

Proof that it fails: a throwaway branch added one file with a fake API key
(`fixtures/seeded_secret.js`). Every other step passed and the secret scan went red:
[run 48305305948](https://github.com/irvan-putra/cetakan/actions/runs/48305305948), step
"Secret scan", `leaks found: 1`, exit code 1. The branch was deleted afterwards and main
is green again.

If a real secret ever gets in, the fix is to revoke it first, then clean the history.
Deleting the file does not make the secret safe.

### Line length

There is no line-length limit anywhere, on purpose. Counting characters per line is
bikeshedding: it produces churn in diffs, and it never caught a real bug. markdownlint
(MD013), yamllint and ruff (E501) have the rule switched off, each with a comment saying
why. Prettier still wraps code at its own default width when it formats, and that is its
job, not a rule anyone argues about.

### What a failure does

The lint rules are the mechanical half of one policy. This is the policy itself.

- A failure that can be handled is handled. One that cannot is allowed to propagate, and an
  error that reaches the top of a script fails it. That is the right outcome, not something to
  catch.
- A catch that has to exist says what failed, in words a person can act on. `no-empty` with
  `allowEmptyCatch: false` fails a `catch {}` that says nothing and does nothing.
- A catch that only rethrows hides where the failure happened and adds nothing. `no-useless-catch`
  fails it.
- A specific message that already tells the reader something useful outranks a generic one, and
  is never replaced by it. `tools/build_site.js` names the marker that is missing rather than
  saying the build failed, and `tools/check_links.js` passes lychee's own words through instead
  of summarising them. No rule catches this one, a review does.
- `throw "the marker is missing"` loses the stack and reads as a value. `no-throw-literal` fails
  it, so throw an `Error`.
- A function that accepts and drops is a failure going quiet. `no-empty-function` fails it.
  Where the empty body is the honest one, `eslint.config.js` names the file and the kind of
  function: `tools/bootstrap.js`'s default `say` says nothing until a caller gives it a logger,
  and the stubs in the tests exist to be silent. Nothing is switched off with an inline comment.

`tools/unit_tests.js` drives the link checker with a lychee that fails and asserts that the
reason reaches the error output. If a catch there starts turning the failure into a pass, that
test goes red.

### How a report ends

A report that says only what passed leaves the reader to guess the rest. Every report here ends
with what was not verified, and [REPORTS.md](https://github.com/irvan-putra/cetakan/blob/main/REPORTS.md) has the rule and a worked example.

One failure is turned into an answer on purpose rather than raised: `site/app.js` asks the
server example for `/health`, and a server that is not running comes back as "nothing answered"
on the page. That is a handled failure and the page says what happened, which is not the same
as a swallowed one.

Two rules from the repo this template was extracted from are not here: `no-redeclare` with
`builtinGlobals: false` and a custom `no-unused-vars` shape, both of which exist there because
its scripts share one global scope. cetakan's files are separate modules, so there is nothing
for them to catch.

### The fallback rule

`tools/eslint_rules/no-inventing-fallback.js` is the template's own ESLint rule, against a
literal fallback on a read of state: `state.value || 0`, `state.list || []`. The state is the
source of truth. When a field is missing, a literal on the right of `||` or `??` does not repair
it: it substitutes a plausible value that the reader then takes as fact.

It is narrow on purpose. It reports only when the left side is a property read rooted at one of
the objects named in its `roots` option, and the right side is a literal, an empty object or an
empty array. A guard, a computed fallback, or a read of something that is not state is left
alone. `roots` is required rather than defaulted, because a rule that guesses which object is
the state makes the mistake it reports. `eslint.config.js` points it at `env`, the one state
object this template reads; yours goes there when you clone it.

It ships as a warning, not an error, and `npm run fallbacks` prints how many findings are left
and where, so a sweep has a number to watch instead of a wall of lint output to count by eye. The
rule's own header says when to make it an error: when your count reaches 0 and you want it to
stay there. Its tests are in `tools/eslint_rules/no_inventing_fallback.test.js` and run inside
`npm run unit`, including the shapes it does not see, written down as passing cases rather than
assumed away.

It found one thing here when it landed: `Number(env.PORT || 8080)` in `server/main.js`, which
invented a port when PORT was unset. The default is explicit now, and a PORT that is not a port
number stops the server with a message instead of listening somewhere nobody asked for.

### What coverage measures

`npm run coverage` runs the JavaScript tests under c8 and fails below 100% of statements,
branches, functions and lines. It measures every `.js` file under `site/`, `server/` and
`tools/`, including the lint rule in `tools/eslint_rules/`, whether or not a test loads it
(`all: true` in `.c8rc.json`). It leaves out the test files themselves, by name: `**/*.test.js`
and `tools/unit_tests.js`. A test's own branches are not the code under test, and excluding them
by name is a decision rather than an accident of which file the run happened to load. Nothing in
those three directories is only reported.

Outside them: the shell scripts (`tools/*.sh`, `tools/hooks/pre-commit`) are not JavaScript and
are not measured; the Python side is gated separately by `npm run pytest` at 100% of statements
and branches; the Rust crate and the Android apps have their own gates in their own workflows.

A deliberately uncovered branch fails the run, which is worth checking once when you change this.
Adding `if (report.total > 1000000) return ...` to `tools/check_links.js` with no test for it took
branches to 99.5% and the run stopped with `ERROR: Coverage for branches (99.5%) does not meet
global threshold (100%)`.

### One run, more than one figure

`tools/coverage_point.py` appends a point keyed on the run id, and it is idempotent on that id: a
second call in the same run is treated as a duplicate and dropped. That is what keeps a re-run from
writing the same point twice, and it is also what swallows the second figure when one run measures
more than one thing. A repository that records a JavaScript point and a Rust point from the same
workflow must therefore give each its own id, with a suffix: `--run-id "${GITHUB_RUN_ID}-rust"` for
the Rust figure, `-js` for the JavaScript one. Without the suffix the second figure is not an error
and not a warning - it simply never appears, and the chart shows one measure where there were two.

### Merging more than one coverage report

A page or a process measured by two runs produces two reports, and the figure has to be
their union. Unioning V8 ranges by their exact offsets is wrong in both directions, and
this template says so because the trap has already cost a run twice:

- **The false green.** The file's root range is entered by any load and spans every byte.
  Treat it as evidence and every gap in the file reads covered. It never counts.
- **The false red.** Two compiles of the same file draw their boundaries differently: one
  report can say `1798-1898` entered while another says `1798-1979` at zero. Keyed by
  offsets both are kept, and the wider zero range reads as a gap over code that ran.

The rules that are right, in order, for each zero range:

1. it is covered when another report entered a range that starts at the same offset and
   ends at or beyond its end;
2. it is covered when a report that did not report it at all entered a range enclosing it,
   because that is what a taken ternary branch looks like - read the source to tell an
   expression's own zero from a function that never ran, and refuse credit when the source
   cannot be read;
3. otherwise it is a gap, and where another pass entered part of it, the gap starts where
   that pass stopped rather than covering the whole range.

Two tests, one per direction, and they belong in the template's own suite:

```js
// the false green: a root range must not cover a real gap
const root = { ranges: [{ startOffset: 0, endOffset: 100, count: 1 },
                        { startOffset: 40, endOffset: 60, count: 0 }] };
// merge([root]) must report one gap, at 40-60, and not a covered file

// the false red: a wider zero range is credited only as far as another pass entered
const a = { ranges: [{ startOffset: 1798, endOffset: 1898, count: 2 }] };
const b = { ranges: [{ startOffset: 1798, endOffset: 1979, count: 0 }] };
// merge([a, b]) must report the range covered, and one gap at 1898-1979
```

A merge that fails either test is reporting a number nobody should fix code against.

The one thing these rules cannot do, written down here so the next repository inherits it rather
than rediscovering it: **a module-scope expression under the file root cannot be credited without
also crediting a top-level branch no pass took, so it stays a gap.** The root range is entered by
any load, so it is no evidence about what ran inside it; a branch that a pass took is merely absent
from that pass, and a branch no pass took is reported at zero everywhere, which leaves the two
looking the same from the root. Denting has both live examples: `web/app.js:16`
(`load() || seedLibrary(newSong())`) and the boot sentence at `web/app.js:420`. Both run, both stay
gaps. The limit is the rule's, not the code's, and a repository that sees this shape should know it
before spending a day writing flows for it.

A second tool fact, learned the same way and worth the same warning: **in the Chrome the drivers
pin, V8 reports an early-return or terminator statement at the end of a block at zero even when it
runs.** The range is there in the report and reads zero while the range that encloses it carries a
count in the hundreds, so it looks exactly like a branch no pass took. Daya has four live examples,
measured one at a time: `docs/compose-engines.js` 3453-3461 (the `|| "app"` fallback in `slug`,
enclosing function count 24, and the storage key can only come out `app-todo` if the operand ran),
27060-27069 (`head = h;` in the bayes head selection, enclosing `forEach` count 20, heading comes out
`Shopping list`), 2400-2407 (the accent loop's `if (accent !== null) return;`, enclosing count 894)
and 13264-13284 (`editDistance1`'s terminating `return true`, enclosing count 287). Rewriting the
first as a statement instead of an operand was tried and measured: the new statement also read zero,
so the shape is not the cause.

What to do when a repository sees this shape: look for a seam that lets an assertion prove the code
ran - a directly callable function, an exported list, an injectable argument - and where one exists
the range can be written down with its proof. Where no seam exists and the effect is unobservable
from outside, expect a small honest red rather than a green that means nothing: a red range with a
known cause is the cheap end of this, and a limits file whose proofs are arguments from reading the
code is the expensive one.

### The CI shape

The list of checks and their order live in one file, `tools/check_groups.json`, in five groups:
`js` (lint, fallbacks, format, types, coverage), `web` (HTML, CSS, Markdown, titles, links,
build), `python` (ruff, pyright, pytest), `yaml` (yamllint, actionlint) and `secrets`
(gitleaks). `tools/run_group.js` runs one group, or every group for `npm run check`, so the
local command and the workflow read the same list and cannot drift apart.

`.github/workflows/code-checks.yml` runs one job per group, side by side, so the wall clock is
the slowest group rather than the sum. A `changes` job works out which groups a push can affect,
from the diff, using `tools/changed_groups.js`:

- A group whose inputs did not change is **skipped**, and a skipped job is shown as skipped. It
  never reports as passed.
- A file the map does not recognise runs every group. A new kind of file is not a reason to
  check less.
- The secret scan always runs, because a secret can arrive in any file.
- `android/`, `rust/`, `Dockerfile`, `compose.yaml` and `.dockerignore` run nothing here: they
  have their own workflows.
- A change to the machinery itself (`.github/`, `check_groups.json`, `run_group.js`,
  `changed_groups.js`, `check.sh`) runs every group.

Every cache is keyed by a hash rather than a date: mise's installs by `mise.lock`, `node_modules`
and the npm cache by `package-lock.json`, the fetched binaries in `.tools/bin` by
`tools/bootstrap.js`, and pip's download cache by `mise.toml`. A cache hit skips the install; a
miss installs. Every job installs the toolchain with `mise install --locked`, so it runs the
versions in the lockfile and nothing else.

Coverage runs in the `js` job and keeps its slice; a `coverage` job downloads every slice,
merges them into one report and does the gating there. Today there is one slice, so the merge is
a formality, but a second one needs no new plumbing. The last job, `Every group`, fails when any
group failed or was cancelled, and passes when every group either passed or was skipped.

### Lighthouse

`.github/workflows/lighthouse.yml` measures the published page as a browser sees it, weekly and on
demand. It records one entry per run in `lighthouse/history.json` on the machine-owned branch
`lighthouse-history`: performance score, largest contentful paint, total blocking time and
cumulative layout shift, per page. It is not part of `npm run check`, because it needs a browser
and a published page rather than a checkout.

The run reports. A low score never fails it, and nothing here gates a deploy; only a Lighthouse
that cannot run at all fails, because then there is nothing to record.

The history lives on that branch rather than on `main` for a reason: `main`'s history is Irvan's,
authored by him, and a scheduled workflow that appended to a file on `main` would need either a
bot commit on `main` or a commit in his name that he did not write. The branch is authored and
committed by `github-actions[bot]`, and `main` is untouched. `lighthouse/history.json` on `main`
is the shape the branch starts from, and the first real entry comes from the first real run.

The page measured is the Pages URL built from the repository. Set the repository variable
`LIGHTHOUSE_URLS` to measure something else, such as a custom domain, or more than one page, one
URL per line.

### The type check

`npm run types` builds one TypeScript program per page: that page's own scripts and nothing else,
with the DOM library and no node types. Two pages that load different scripts cannot see each
other's globals, and two pages can both call a top-level `const` the same thing, which is what a
browser allows and what one shared program forbids. A script that no page loads gets a program of
its own, so nothing in `site/` goes unchecked.

The site scripts also run under node (`tools/unit_tests.js` requires `site/app.js`), so a page
program includes `tools/types/browser-node-shim.d.ts`, which declares the two node names they use
(`module`, `require`) instead of pulling all of `@types/node` into a program that models a
browser. `tsconfig.json` is the tools-and-server program, the only one with node types.

A type error is printed with the page it came from in front of it:

```text
pb.html: site/pb.js(2,15): error TS2304: Cannot find name 'pickA'.
```

That line is the whole point of the split: in the single program this template used to have,
`pickA` was a global from another page's script and the check passed.

### The toolchain

`mise.toml` pins node, python, ruff, pyright, yamllint and actionlint, and `mise.lock` records the
exact builds and checksums. `mise install --locked` installs those and nothing else, on a laptop
and in CI.

This exists because the local gate used to mirror the commands but not the versions: seven pushes
in a row went red on the same small file, each at a different check, because this machine and the
CI job were running different ruff, pyright, yamllint and actionlint. The commands were the same.
The tools were not.

```sh
mise install --locked   # once per clone, and again after mise.toml changes
npm install             # the JavaScript dev tools, which are npm packages
npm run check           # every check, in the order tools/check_groups.json lists them
```

`npm run check` is the mise task `check`, and every `npm run <name>` in the check table is the
mise task of that name, so nothing documented changed. `mise run check` is the same run without
npm in the middle.

#### When npm cannot reach the registry

A sandbox with a command limit can have node and npm and still fail `npm install`: the fetch is
what runs out, not the build. Fetch the one package and unpack it instead. The version is the one
`package.json` pins.

```sh
npm pack prettier@3.10.2 --offline
tar -xzf prettier-3.10.2.tgz
node package/bin/prettier.cjs --check .
```

`--offline` is the point: it uses the copy npm already cached and fails at once instead of waiting
out a fetch that will not finish. If the cache is cold it says so, and dropping the flag is the
one line to change. This avoids installing the whole dev tree for one binary, and it avoids the
tempting shortcut of running a prettier other than the pinned one, which is how seven pushes went
red on versions instead of on the code.

The same trick covers any single-binary package the pinned version of which is already cached.
It does not cover a tool that brings its own dependency tree. `vitest` is that case: packing
`vitest` alone gives a tarball whose `vite` and `@vitest/*` imports are missing, so the binary
starts and dies on the first import. For vitest the working shape is `npm ci --offline`, which
reads `package-lock.json` and installs every package in it from the cache in one pass; when the
cache is cold there is nothing to do but let a fetch finish somewhere with the time for it.
Stated plainly because it is not verified here: the prettier commands above were run and the
vitest line is what the dependency layout implies, so try `npm ci --offline` first and report
back rather than trusting this paragraph the way the prettier one can be trusted.

pytest and coverage are the exception: they are pinned in `mise.toml` too, but a mise task builds
them into `.tools/venv` rather than installing them as standalone tools, because pyright has to
import pytest to type the tests. `pyrightconfig.json` points at that virtualenv.

The python task prints both versions before it checks anything, so a CI log and a laptop run can
be compared line for line:

```text
ruff 0.17.6
pyright 1.1.414
```

## Android and Flutter

The demo apps here are debug builds, and the template stops there. A repo that ships a real app
keeps the app and the site in one repository, the way
[tindak](https://github.com/irvan-putra/tindak) does: the Gradle project at the root, the site in
`pages-base/`, the publisher in `tools/`. A Pages repo holds an APK as easily as any other repo,
because Pages publishes a folder and a release attaches a file, so do not split the app out.
[android/APP-CONVENTIONS.md](https://github.com/irvan-putra/cetakan/blob/main/android/APP-CONVENTIONS.md) has the whole shape: identity, the
version badge on the icon, minimum Android 8, signing, the release workflow and its two gates.
A payload only the paired app can read is
[android/PAIRED-FEED.md](https://github.com/irvan-putra/cetakan/blob/main/android/PAIRED-FEED.md).

`android/` holds three small demo apps, each a real project that builds a debug APK:

| App     | Where             | What builds it                              |
| ------- | ----------------- | ------------------------------------------- |
| Java    | `android/java`    | Gradle, Android Gradle Plugin 8.5.2, JDK 17 |
| Kotlin  | `android/kotlin`  | Gradle, the same plugin plus Kotlin 2.0.20  |
| Flutter | `android/flutter` | `flutter build apk --debug`, Flutter 3.24.5 |

`.github/workflows/android.yml` runs on a push that touches `android/` and does two things
for each app: the checks, then the build. Java and Kotlin run their unit tests
(`testDebugUnitTest`) and Android Lint (`lintDebug`); Flutter runs `flutter analyze` and
`flutter test`. Any of them failing fails the job, and the failing job prints the lint and
test reports. Each APK is uploaded as a workflow artifact (`cetakan-java-debug-apk`,
`cetakan-kotlin-debug-apk`, `cetakan-flutter-debug-apk`).

They are kept out of `npm run check` and out of the web workflow on purpose, so a JS-only
project never waits on a Gradle download. Delete `android/` if you do not want them.

Each app runs one Gradle command per job, so the configuration phase happens once. The
Gradle dependencies, the Gradle build cache and the Flutter pub cache are kept between runs
(`gradle/actions/setup-gradle` and `actions/cache`), and the Gradle settings are in
each app's `gradle.properties`: no daemon, build cache on, parallel on.

The tests live in `app/src/test/java/com/example/cetakan/` in each app, and
`android/flutter/test/` in the Flutter one. Add your own there; a failing test fails the
build.

If you add coverage over those JVM tests, note that Robolectric defines your classes in its
own classloader, which reports no source location: JaCoCo then counts every class a
Robolectric test exercises as never run, and the report sits near zero while the suite is
green. The JaCoCo agent needs `setIncludeNoLocationClasses(true)` (with
`setExcludes(listOf("jdk.internal.*"))`) before any of it is measured. Seen in jumpa: 9.2%
with 16 tests running, 41.1% on the same tests once that line was in.

The Flutter app commits `pubspec.yaml` and `lib/`, and the workflow generates the Android
host with `flutter create --platforms=android` before building, so the template does not
carry generated platform code. Run the same command once locally if you want the host
checked in.

Those three jobs build debug APKs only: no keystore, no signing secrets, no releases.

`.github/workflows/release.yml` is the one release path, and it is manual: it releases the Java
demo app, because a template that describes a release and never runs one proves nothing. It
stops in its first job, with the reason, while the four signing secrets are unset, so a fresh
repo is unaffected by it; once they are set it stamps the version and commits it before the tag,
signs the APK, checks the signed APK against the previous release, has patuh check the built
bytes, and publishes one GitHub Release with `docs/releases/<version>.md` as its notes. A repo
that ships a real app changes the values its `CHANGE` comments mark and registers the app in
patuh; a repo that ships no app deletes the file.

### Signing a release later

When you want real releases, the key and the release follow the same rules for every app in
this family. `android/APP-CONVENTIONS.md` has the whole shape; this is the short version.

1. The keystore lives in GitHub Actions secrets, set by the owner on their own device:
   `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. Never in the repo, a
   workflow file, a log, an artifact or a message. The signing step decodes it into
   `$RUNNER_TEMP`, passes the passwords by environment variable rather than argv, and deletes
   the file when the job ends.
2. Its encrypted backup lives in the private `cadang` repo, committed by
   `.github/workflows/key-backup.yml` and encrypted under a recovery password kept in the vault.
   That is the only second copy, and the job restores the ciphertext once inside the same run to
   prove it opens.
3. A release is a manual workflow with a version name and code, a version stamp committed
   before the tag so a tag reproduces its binary, an APK signed and verified, and one GitHub
   Release holding that APK. No ZIP, no `.sha256` sidecar, no self-updater in the app, and the
   previous release stays until the next one has passed its upgrade proof.
4. The key you sign with is the key every future update must be signed with. Lose it and you
   cannot update that app under the same package name again; Google Play also refuses an update
   signed with a different key.

That workflow is `.github/workflows/release.yml`, wired to the demo app and run by hand. The
`CHANGE` comments in it mark what a real app points elsewhere: the Gradle project, the Gradle
file the version is stamped in, the APK's filename, the package id and label the signed APK is
checked against, and the release notes' path.

## Rust

`rust/` is a small crate: a library with two functions and their unit tests, holding the
same greeting the demo page and the server show. `.github/workflows/rust.yml` runs on a push
that touches `rust/` and does four checks, in this order:

| Check    | Command                                              | What it does                                                 |
| -------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| Format   | `cargo fmt --check`                                  | rustfmt's own style, with no config file to argue about      |
| Lint     | `cargo clippy --locked --all-targets -- -D warnings` | Clippy, every warning an error, which `Cargo.toml` also says |
| Tests    | `cargo test --locked`                                | the unit tests in `rust/src/lib.rs`                          |
| Coverage | `cargo llvm-cov --locked --fail-under-lines 100`     | llvm-cov's own counters, failing below 100% of lines         |

The toolchain is `dtolnay/rust-toolchain@stable` with `rustfmt`, `clippy` and
`llvm-tools-preview`; the last one is what `cargo llvm-cov` counts with.
`Swatinem/rust-cache` keeps the crate registry and `rust/target` between runs, keyed by the
lockfile and the toolchain. The `cargo-llvm-cov` binary is cached by its pinned version
(0.9.4), so it is built once and restored after that: the second run's log says
`Cache restored from key: cargo-llvm-cov-Linux-0.9.4` and skips the install. `Cargo.lock` is
committed and every command passes `--locked`, so a dependency added without updating the
lockfile fails in CI instead of being resolved there.

Run the same checks on your machine:

```sh
cd rust
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo install cargo-llvm-cov --version 0.9.4 --locked   # once
cargo llvm-cov --locked --fail-under-lines 100
```

Proof that it fails: a throwaway branch added one public function no test calls. Format,
clippy and the tests passed, and the coverage step went red:
[run 48322695425](https://github.com/irvan-putra/cetakan/actions/runs/48322695425), step
"Coverage", 83.33% of lines with 5 missed against the 100% the gate asks for, exit code 1.
The branch was deleted afterwards and `main` is green again.

Like the Android apps, the Rust job is kept out of `npm run check` and out of the web
workflow, so a JS-only project never waits on a Rust toolchain. Debug-style only:
`publish = false` in `Cargo.toml` and no `cargo publish` in any workflow, so nothing here
reserves a name on crates.io or builds a release. Delete `rust/` and
`.github/workflows/rust.yml` if you do not want it.

## What it does not include

- A release build of anything. The Android apps build debug APKs only, with no keystore and
  no signing configured; `android/APP-CONVENTIONS.md` is the shape to copy when one ships for
  real.
- A deploy for anything but the static site. The APKs are build artifacts, not releases, and
  the container image is built and health-checked in CI but pushed and run nowhere.
- A published crate. `rust/` is `publish = false`, and no workflow runs `cargo publish` or
  builds a release binary.
- A paid host, a registry or a database. The server example keeps nothing between requests.
- A scan of secrets in files that are neither committed nor staged. The scan reads commits
  and staged changes; a key sitting in an ignored file in your working tree is your own to
  keep out of a commit.

No check is silenced to make it pass: there is no ignore comment in any file the checks
read, and no check is handed a shorter list of files than the repository has. Where a path
is skipped it is written down where it is set: `.gitignore` and `.prettierignore` skip what
other tools produce (`node_modules/`, `coverage/`, `.pytest_cache/`, `.tools/`, `_site/`),
the `android/` demo apps (Prettier has no business in a Gradle or Flutter project) and the
lockfile, and lychee skips `localhost` and `127.0.0.1`, which are documentation addresses
rather than links. The automatic link check is offline on purpose, which is a scope
decision written down here: it checks every local path and fragment, and checks no remote
URL until someone runs `npm run links:web`. If a check
cannot handle a file, fix the file or change the check on purpose, in the open.
