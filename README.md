# cetakan

_Cetakan_ is Indonesian for a mold. This is a GitHub template repository: a tiny static site
with the checks the other repos here run, already wired up, and a demo page that publishes
to GitHub Pages. Make a new repo from it and the checks run from the first push. The demo
as it ships: [vanipy.com/cetakan](https://vanipy.com/cetakan/)

## Use it

1. On the repo page, press **Use this template**, then **Create a new repository**. Pick a
   name and make it public.
2. In the new repo, open Settings, Pages, and set Source to **GitHub Actions**. The demo
   (and later your site) deploys from `.github/workflows/pages.yml`.
3. Replace `site/index.html` and `site/app.js` with your own. Keep tests in
   `tools/unit_tests.js`, then run `npm run size -- --write` once your files are in place.
4. Edit `AI-DECLARATION.md`: put the tools you actually used on the "Tools used" line.
5. Check `LICENSE` (MIT, copyright Irvan Putra) and change it if the new repo is not his.
6. `npm install`, then `npm run check`.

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
   `_site` and drop the build step.

Leave the marker comment in place and the build fails on purpose, rather than shipping a
page with an empty section.

## What runs

| Check        | Command            | What it does                                                                                                                      |
| ------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Lint         | `npm run lint`     | ESLint, recommended rules, on the site scripts and the tools                                                                      |
| Format       | `npm run format`   | Prettier on every file. Nothing is on its ignore list except `node_modules`, `coverage` and the lockfile                          |
| HTML         | `npm run html`     | html-validate, recommended rules                                                                                                  |
| CSS          | `npm run css`      | stylelint on the CSS inside the pages and on `.css` files                                                                         |
| Markdown     | `npm run markdown` | markdownlint                                                                                                                      |
| YAML         | `npm run yaml`     | yamllint and actionlint on the workflows (needs `pip install -r requirements-dev.txt`)                                            |
| Types        | `npm run types`    | TypeScript `--checkJs`, strict, on the site scripts and the tools. Types are written as JSDoc comments, so there is no build step |
| Coverage     | `npm run coverage` | Runs the JavaScript tests under c8 and fails below 100% of lines, branches and functions                                          |
| Python       | `npm run python`   | ruff (lint and format) and pyright in strict mode on `tools/` and `tests_py/`                                                     |
| Python tests | `npm run pytest`   | pytest under coverage.py, branch coverage, fails below 100%                                                                       |
| Page titles  | `npm run titles`   | `tools/check_titles.py`, the demo Python script: every page needs a `<title>`                                                     |
| Size budget  | `npm run size`     | Fails when a file in `site/` is over its byte budget, or has no budget                                                            |
| Links        | `npm run links`    | lychee on pages and Markdown, fragments included (needs lychee installed)                                                         |
| Secrets      | `npm run secrets`  | gitleaks with its default rules over the whole git history. Any hit fails the build (needs gitleaks installed)                    |

`npm run check` runs every one of them, in that order, with nothing left out. It fetches
what it needs itself: gitleaks and lychee are pinned to a version and checked against their
sha256, and the Python tools install into a virtualenv, all inside `.tools/` (gitignored).
The first run takes a couple of minutes because of the downloads; after that it skips what
is already there. A single check can be run on its own too (`npm run links`, `npm run
secrets`): each goes through the same bootstrap, so there is nothing to install by hand.
The workflow in `.github/workflows/code-checks.yml` runs `npm run check`, and `codeql.yml`
adds CodeQL code scanning. The deploy workflow `pages.yml` runs the unit tests, then
publishes `site/`.

### The commit hook

A fresh clone gets a git pre-commit hook from `npm install` (npm runs `prepare`, which runs
`tools/install-hooks.sh` and sets `core.hooksPath` to `tools/hooks`). Nothing to install by
hand. It runs before every commit and stops the commit when either of these fails:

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

## What it does not include

- A deploy for anything but static files.
- A secret scan of files that were never committed (the scan reads git history).

Every check has no exceptions: no ignore comments and no excluded files. If a check cannot
handle a file, fix the file or change the check on purpose, in the open.
