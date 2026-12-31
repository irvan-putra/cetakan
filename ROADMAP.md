# Roadmap

What this template ships, and what it still has to learn from the repo it was extracted from, in
the order the work should land: cheap and high value first. One line per open item, and the line
points at the issue that carries the item: what it says, what done looks like, and what is still
open to decide.

## What is built

The template as it ships today, so the list below is read against it rather than guessed at. The
README has the detail and the table of every check. The demo runs at
[vanipy.com/cetakan](https://vanipy.com/cetakan/).

- The static site: `site/`, built into `_site/` by `tools/build_site.js`, with this README rendered into the page at build time.
- The Pages deploy: `.github/workflows/pages.yml` publishes `_site/` after `npm run check` passes, and reports that Pages is off instead of failing when it is.
- One command for every check: `npm run check` runs lint, format, duplication, mutation, HTML, CSS, Markdown, YAML with actionlint, types, coverage, page titles, accessibility, bombadil, ruff and pyright, pytest, local links, the secret scan and the build.
- The pre-commit hook: gitleaks on the staged changes, then prettier, eslint and markdownlint on the files in the commit, installed by `npm install`.
- The recorded identity: `MAINTAINERS` and `CONTRIBUTORS` at the root, the guard files that read them, and the workflow that records a newcomer from the pull request that brings them.
- The container: `server/`, `Dockerfile` and `compose.yaml`, built, started and asked `/health` by `.github/workflows/image.yml`.
- The scheduled job: `.github/workflows/scheduled.yml` runs `tools/scheduled_job.js` every day at 03:17 UTC and puts its report on the run page.
- The Android apps: Java, Kotlin and Flutter debug APKs, with their unit tests, Android Lint, `flutter analyze` and `flutter test`, built by `.github/workflows/android.yml`.
- The app conventions, for a repo that ships a real app: `android/APP-CONVENTIONS.md` holds one repo with the site and the app, the identity rules, the version badge, minimum Android 8, the keystore in Actions secrets with its backup in cadang, the release shape and its two gates, and `.github/workflows/release.yml` is that release workflow, manual, releasing the demo app until a repo points it at its own.
- The paired feed: `android/PAIRED-FEED.md`, one ciphertext at `feed/index.txt` that only the app holding the private key can read, with the publisher scripts in `tools/` and the wire format `IFW1`.
- The link list: `SOURCES.md`, one line per external link with the date it was sent, what it is and where the repo uses it, and links matched against the repo by canonical form rather than by string. `tools/check_sources.js` enforces it in `npm run check`: a line missing a part, a path the repo does not have, or the same link under two spellings fails the build.
- The Rust crate: `cargo fmt --check`, clippy with warnings as errors, the unit tests, and `cargo llvm-cov` at 100% of lines, in `.github/workflows/rust.yml`.
- CodeQL code scanning on every push: `.github/workflows/codeql.yml`.
- The lint rules that stop a failure going quiet: an empty catch, a catch that only rethrows, a thrown string and an empty function all fail `npm run lint`, and the policy they are half of is in the README, "What a failure does".
- The fallback rule: `tools/eslint_rules/no-inventing-fallback.js` fails a literal fallback on a read of state, with its own tests in `npm run unit` and the count printed by `npm run fallbacks`. It is a warning, and the rule's header says when to make it an error.
- The coverage gate over everything it should measure: c8 over `site/`, `server/` and `tools/` including the lint rule, with the test files excluded by name and an uncovered branch failing the run.
- The CI shape: one list of checks in `tools/check_groups.json`, one job per group, caches keyed by hash, a group whose inputs did not change skipped rather than passed, the coverage slices merged into one gating report, and a final job that fails when any group did. A push that no group measured - a docs-only change - passes the merge with the reason printed rather than gating an empty report against 100, and a group that was scheduled and left no slice still fails, named.
- The Lighthouse report: a weekly and on-demand run against the published page, one entry per run in `lighthouse/history.json` on the machine-owned `lighthouse-history` branch, and a run that reports rather than fails.
- The duplication and mutation checks: jscpd fails on any clone of 70 tokens across `site/`, `tools/` and `server/`, and `tools/mutation_check.js` plants one fault at a time in a checker, runs the tests that should notice, and puts the source back in a `finally`. Both are in the js group, so `npm run check` and CI read the same list.
- The accessibility check: axe-core in headless Chrome over every page as it ships from `_site/`, so what it measures is the built page, README included. The demo page starts at zero violations, which cost it one `<main>`: every page of it was outside a landmark.
- The bombadil run: property-based testing of the built site, sixty seconds of random actions in headless Chrome against `_site/` served from the machine, failing on an uncaught exception, an unhandled promise rejection, a console error or a 4xx or 5xx. It found three broken pages on the Kaji site in 35 seconds, and the pages it finds here are the class of failure the other checks cannot see. A violation keeps its trace and prints the command that replays it; a green run prints what it explored, so a run that drove nothing fails rather than passing. A repository with no `site/` says so and skips.
- The type check per page: one TypeScript program per page holding only the scripts it loads, one for scripts no page loads, a node shim for the files that also run under node, and errors printed with the page they came from.
- One pinned toolchain: `mise.toml` and `mise.lock` pin node, python and the check tools, the check list is mise tasks in the same order, CI installs through `mise install --locked`, `npm run check` is the same run as an alias, and the versions printed locally and in CI match.

## What is open

One item, still open, in the order they should land. Each one is a line here and a
paragraph in its issue. A bullet rather than a number, so a line leaving this list does not
renumber the rest and point the wrong number at the wrong issue.

- [#12 Android checks: each demo app's own code under a 100% coverage gate](https://github.com/irvan-putra/cetakan/issues/12)
- [#13 Coverage: the tests are measured too, so the exclude is gone](https://github.com/irvan-putra/cetakan/issues/13)
- [#14 Drive the built site with bombadil, and fail a build that produced nothing](https://github.com/irvan-putra/cetakan/issues/14)
- [#15 Measure what the template page's script runs in a browser](https://github.com/irvan-putra/cetakan/issues/15)
- Android checks: each demo app's own code under a 100% coverage gate — [#12](https://github.com/irvan-putra/cetakan/issues/12)
