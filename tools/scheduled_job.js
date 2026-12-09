#!/usr/bin/env node
// The scheduled job's work. `.github/workflows/scheduled.yml` runs it on a cron; run it by
// hand with `node tools/scheduled_job.js`. Replace the body with your own job: this one
// reports what is in site/ so the shape is easy to see (a cron, a script, a run summary).
const fs = require("fs"),
  path = require("path");

const SITE = path.join(__dirname, "..", "site");

/**
 * @returns {string} Markdown for the log and the run page
 */
function report() {
  const files = fs.readdirSync(SITE).sort();
  let bytes = 0;
  for (const f of files) bytes += fs.statSync(path.join(SITE, f)).size;
  return [
    "## Scheduled job",
    "",
    "- Ran at: " + new Date().toISOString(),
    "- Files in site/: " + files.length + " (" + bytes + " bytes)",
    "- Replace tools/scheduled_job.js with your own work.",
    "",
  ].join("\n");
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {(text: string) => void} write
 * @returns {number}
 */
function main(env, write) {
  const text = report();
  write(text);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, text);
  return 0;
}

if (require.main === module) process.exit(main(process.env, console.log));

module.exports = { report, main };
