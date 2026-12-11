#!/usr/bin/env node
// The link check, with one rule of its own: a run that checked nothing is a failure, not a pass.
// lychee with --offline excludes every external URL, and a template whose only links are external
// would otherwise report success while having looked at nothing. This runs lychee the same way
// package.json used to, reads its JSON, and fails when it checked no link at all.
//   node tools/check_links.js          local files, paths and fragments (what npm run check runs)
//   node tools/check_links.js --web    external hosts too (manual only, never in check)
const { execFileSync, spawnSync } = require("child_process");

const web = process.argv.includes("--web");
const files = execFileSync("git", ["ls-files", "*.html", "*.md"], {
  encoding: "utf8",
})
  .split("\n")
  .filter(Boolean);

if (!files.length) {
  console.error("check_links: no tracked HTML or Markdown files to check");
  process.exit(1);
}

const args = [
  "--include-fragments",
  "--config",
  "lychee.toml",
  "--format",
  "json",
];
if (!web) args.push("--offline");
args.push(...files);

const run = spawnSync("lychee", args, { encoding: "utf8" });
const out = run.stdout || "";
let report;
try {
  report = JSON.parse(out);
} catch {
  // lychee says why on stderr when it cannot even start.
  console.error("check_links: lychee did not return a report");
  console.error((run.stderr || "").trim().slice(0, 2000));
  process.exit(1);
}

const checked = report.successful;
const broken = report.errors;
const excluded = report.excludes;

if (broken > 0) {
  for (const [file, links] of Object.entries(report.error_map || {}))
    for (const l of links) console.error("broken: " + l.url + " in " + file);
  console.error("check_links: " + broken + " broken link(s)");
  process.exit(1);
}

if (checked === 0) {
  console.error(
    "check_links: the check looked at nothing. " +
      report.total +
      " link(s) found, all " +
      excluded +
      " excluded, 0 checked. A check that checks nothing is an error here: " +
      "add a link that resolves, or run npm run links:web for the external ones.",
  );
  process.exit(1);
}

console.log(
  "ok   " +
    checked +
    " link(s) checked, " +
    excluded +
    " excluded, none broken" +
    (web ? " (external hosts included)" : " (local only)"),
);
