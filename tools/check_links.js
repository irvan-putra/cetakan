#!/usr/bin/env node
// The link check, with one rule of its own: a run that checked nothing is a failure, not a pass.
// lychee with --offline excludes every external URL, so a template whose links are all external
// would otherwise report success having looked at nothing. This runs lychee the same way
// package.json used to and fails when it checked no link at all, the rule tools/have_files.sh
// applies to an empty file list.
//   node tools/check_links.js          local paths and fragments (what npm run check runs)
//   node tools/check_links.js --web    external hosts too (manual only, never in check)
const { execFileSync, spawnSync } = require("child_process");

/**
 * @typedef {object} LycheeReport
 * @property {number} total
 * @property {number} successful
 * @property {number} excludes
 * @property {number} errors
 * @property {Record<string, { url: string }[]>} [error_map]
 */

/** @returns {string[]} the tracked HTML and Markdown files */
function trackedFiles() {
  return execFileSync("git", ["ls-files", "*.html", "*.md"], {
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
}

/**
 * @param {string[]} files
 * @param {boolean} web
 * @returns {string[]} lychee's arguments
 */
function argsFor(files, web) {
  /** @type {string[]} */
  const args = [
    "--include-fragments",
    "--config",
    "lychee.toml",
    "--format",
    "json",
  ];
  if (!web) args.push("--offline");
  return args.concat(files);
}

/**
 * @param {string[]} args
 * @returns {{ report?: LycheeReport, stderr: string }}
 */
function runLychee(args) {
  const run = spawnSync("lychee", args, { encoding: "utf8" });
  const stderr = run.stderr || "";
  try {
    // No output at all (no lychee) parses as null, which judge treats as no report.
    return { report: JSON.parse(String(run.stdout)), stderr };
  } catch {
    // lychee says why on stderr when it cannot even start.
    return { stderr };
  }
}

/**
 * @param {LycheeReport | undefined} report
 * @param {string} stderr
 * @param {boolean} web
 * @returns {{ code: number, message: string }}
 */
function judge(report, stderr, web) {
  if (!report)
    return {
      code: 1,
      message:
        "check_links: lychee did not return a report\n" +
        stderr.trim().slice(0, 2000),
    };
  /** @type {string[]} */
  const broken = [];
  for (const [file, links] of Object.entries(report.error_map || {}))
    for (const l of links) broken.push("broken: " + l.url + " in " + file);
  if (report.errors > 0)
    return {
      code: 1,
      message:
        broken.join("\n") +
        "\ncheck_links: " +
        report.errors +
        " broken link(s)",
    };
  if (report.successful === 0)
    return {
      code: 1,
      message:
        "check_links: the check looked at nothing. " +
        report.total +
        " link(s) found, all " +
        report.excludes +
        " excluded, 0 checked. A check that checks nothing is an error here: " +
        "add a link that resolves, or run npm run links:web for the external ones.",
    };
  return {
    code: 0,
    message:
      "ok   " +
      report.successful +
      " link(s) checked, " +
      report.excludes +
      " excluded, none broken" +
      (web ? " (external hosts included)" : " (local only)"),
  };
}

/**
 * @param {string[]} argv
 * @returns {number} the exit code
 */
function main(argv) {
  const web = argv.includes("--web");
  const files = trackedFiles();
  if (!files.length) {
    console.error("check_links: no tracked HTML or Markdown files to check");
    return 1;
  }
  const { report, stderr } = runLychee(argsFor(files, web));
  const { code, message } = judge(report, stderr, web);
  if (code) console.error(message);
  else console.log(message);
  return code;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { trackedFiles, argsFor, runLychee, judge, main };
