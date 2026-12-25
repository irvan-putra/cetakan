#!/usr/bin/env node
// Accessibility of every page, measured in a real browser: axe-core, run in the headless Chrome
// that is already installed here, over the pages as they ship.
//
// Why a browser and not a DOM harness: half of what axe checks is layout. A label that is present
// but clipped, a button with no accessible name because its text is a background image, a colour
// that fails contrast: none of that exists in a DOM without a renderer, and a check that cannot
// see it would pass a page a screen reader cannot read.
//
// The pages audited are the built ones, _site/, not site/: the build renders the README into the
// page, and the README is most of what the published page says. So the check builds first, the
// same way the deploy does, and audits what a visitor is served.
//
// Run: node tools/a11y_check.js            every page
//      node tools/a11y_check.js --page index.html
// Exit code 1 on a violation, or when no page could be read at all.
const common = require("./check_common.js"),
  browser = require("./a11y_browser.js"),
  fs = require("fs"),
  path = require("path"),
  { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const BASE = "_site";
const SKIP = new Set([
  "node_modules",
  ".git",
  ".tools",
  "coverage",
  ".lighthouseci",
]);

/**
 * One thing to fix: the page, the rule, and what axe says about it.
 * @typedef {object} Finding
 * @property {string} file
 * @property {string} rule
 * @property {string} impact
 * @property {number} nodes
 * @property {string} help
 */

/** @typedef {{pages: number, findings: Finding[], error: string|null}} Result */

/**
 * One page's answer, as the audit hands it back.
 * @typedef {{file: string, violations: {id: string, impact: string, nodes: Object[], help: string}[], error: string|null}} Audit
 */

/**
 * Build _site/ the way the deploy does, so the audit sees the page that ships.
 * @param {string} root
 */
function build(root) {
  execFileSync(process.execPath, [path.join(root, "tools", "build_site.js")], {
    cwd: root,
    stdio: "ignore",
  });
}

/**
 * Every page the site serves, as paths relative to _site/, in a stable order. A checkout with no
 * site/ has no page to audit, and says so rather than building nothing.
 * @param {string} root
 * @returns {string[]}
 */
function pagesUnder(root) {
  if (!fs.existsSync(path.join(root, "site"))) return [];
  build(root);
  const out = common.walk(path.join(root, BASE), {
    skip: SKIP,
    accept: (name) => name.endsWith(".html"),
  });
  return out.sort();
}

/**
 * Run the check. The audit is passed in, so a test can hand it a fixture instead of a browser.
 * @param {{root?: string, pages?: string[], audit?: (pages: string[]) => Promise<Audit[]>, chrome?: string, browser?: {auditAll: Function}}} o
 * @returns {Promise<Result>}
 */
async function main(o) {
  const root = o.root || ROOT;
  const pages = o.pages || pagesUnder(root);
  if (!pages.length)
    return {
      pages: 0,
      findings: [],
      error: "the accessibility check found no page",
    };
  // The default audit is the browser itself. A test hands in either a fake audit or a fake
  // browser module, so this line runs in the suite as well as in `npm run a11y`.
  const audit =
    o.audit ||
    ((x) =>
      (o.browser || browser).auditAll({
        root,
        pages: x,
        base: BASE,
        chrome: o.chrome,
      }));
  /** @type {Audit[]} */
  let results;
  try {
    results = await audit(pages);
  } catch (e) {
    // A browser that cannot be driven is a finding about the check, not a crash: the run says
    // what happened and fails.
    return {
      pages: pages.length,
      findings: [],
      error: /** @type {Error} */ (e).message,
    };
  }
  /** @type {Finding[]} */
  const findings = [];
  /** @type {string[]} */
  const errors = [];
  for (const r of results) {
    if (r.error) {
      errors.push(r.file + ": " + r.error);
      continue;
    }
    for (const v of r.violations)
      findings.push({
        file: r.file,
        rule: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        help: v.help,
      });
  }
  if (errors.length)
    return { pages: results.length, findings, error: errors.join("; ") };
  return { pages: results.length, findings, error: null };
}

/**
 * Print what the check found, in the shape the other checks print, and set the exit code.
 * @param {Result} r
 * @returns {number}
 */
function report(r) {
  return common.finish({
    name: "accessibility check",
    result: r,
    line: (f) => `${f.file}: ${f.rule} (${f.impact}) x${f.nodes}: ${f.help}`,
    summary: (x) =>
      x.findings.length +
      " accessibility " +
      (x.findings.length === 1 ? "violation" : "violations") +
      " across " +
      x.pages +
      " pages",
  });
}

/**
 * The command line entry: the same check, over this repository. Awaits the browser.
 * @param {Object} [o]
 * @returns {Promise<number>}
 */
async function cli(o) {
  const code = report(await main(Object.assign({ root: ROOT }, o)));
  if (code) process.exitCode = code;
  return code;
}

/**
 * The command line as written: `--page <one>` audits one page, nothing audits them all.
 * @param {string[]} argv
 * @param {Object} [o]
 * @returns {Promise<number>}
 */
function entry(argv, o) {
  const at = argv.indexOf("--page");
  const only = at > -1 ? [argv[at + 1]] : null;
  return cli(Object.assign(only ? { pages: only } : {}, o));
}

// The command line: run by `npm run a11y`, and by the unit test that spawns it with a browser
// that cannot be driven, so the wiring is covered rather than excused.
if (require.main === module) entry(process.argv);

module.exports = { main, report, cli, entry, pagesUnder, build, BASE };
