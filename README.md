# cetakan

_Cetakan_ is Indonesian for a mold. This is a GitHub template repository: a tiny static site
with the checks the other repos here run, already wired up. Make a new repo from it and the
checks run from the first push.

## Use it

1. On the repo page, press **Use this template**, then **Create a new repository**. Pick a
   name and make it public.
2. Replace `site/index.html` and `site/app.js` with your own. Keep tests in
   `tools/unit_tests.js` and run `npm run size -- --write` once your files are in place.
3. Edit `AI-DECLARATION.md`: put the tools you actually used on the "Tools used" line.
4. Add a `LICENSE`. The template does not pick one for you.
5. `npm install`, then `npm run check`.

## What runs

| Check       | Command            | What it does                                                                                             |
| ----------- | ------------------ | -------------------------------------------------------------------------------------------------------- |
| Lint        | `npm run lint`     | ESLint, recommended rules, on the site scripts and the tools                                             |
| Format      | `npm run format`   | Prettier on every file. Nothing is on its ignore list except `node_modules`, `coverage` and the lockfile |
| HTML        | `npm run html`     | html-validate, recommended rules                                                                         |
| CSS         | `npm run css`      | stylelint on the CSS inside the pages and on `.css` files                                                |
| Markdown    | `npm run markdown` | markdownlint. Line length is not limited                                                                 |
| YAML        | `npm run yaml`     | yamllint and actionlint on the workflows (needs `pip install -r requirements-dev.txt`)                   |
| Links       | `npm run links`    | lychee on pages and Markdown, fragments included (needs lychee installed)                                |
| Coverage    | `npm run coverage` | Runs the tests under c8 and fails below 100% of lines, branches and functions                            |
| Size budget | `npm run size`     | Fails when a file in `site/` is over its byte budget, or has no budget                                   |

`npm run check` runs lint, format, HTML, CSS, Markdown, coverage and size together.
The GitHub workflow in `.github/workflows/code-checks.yml` runs all nine, and
`codeql.yml` adds CodeQL code scanning.

## What it does not include

- A license. Add your own.
- GitHub Pages. Turn it on in the repo settings and add a deploy workflow when the site is
  ready.
- Python checks (ruff, pyright, pytest). Add them if the repo gets Python files.
- Type checking. Add TypeScript's `--checkJs` once the scripts are worth it.
- A secret scanner.

Every check has no exceptions: no ignore comments and no excluded files. If a check cannot
handle a file, fix the file or change the check on purpose, in the open.
