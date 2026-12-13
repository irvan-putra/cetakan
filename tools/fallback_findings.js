#!/usr/bin/env node
// How many findings the no-inventing-fallback rule still reports, as a number, so a warning
// sweep has something to watch instead of a wall of lint output to count by eye.
// Run: npm run fallbacks. It reports and does not fail the run: the rule is a warning until a
// project's own count reaches 0, which is when the rule's header says to make it an error.
const { spawnSync } = require("child_process"),
  path = require("path");

const RULE = "local/no-inventing-fallback";

/** @typedef {{ ruleId: string | null, line: number, column: number }} Message */
/** @typedef {{ filePath: string, messages: Message[] }} FileResult */
/** @typedef {{ file: string, line: number, column: number }} Finding */

/**
 * @param {string} stdout eslint's --format json output
 * @returns {FileResult[]}
 */
function parse(stdout) {
  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(
      "fallback_findings: eslint printed no JSON to count, so the count is unknown. Run `npm run lint` to see why.",
    );
  }
}

/**
 * @param {FileResult[]} results
 * @returns {Finding[]}
 */
function findings(results) {
  /** @type {Finding[]} */
  const found = [];
  for (const result of results)
    for (const message of result.messages)
      if (message.ruleId === RULE)
        found.push({
          file: result.filePath,
          line: message.line,
          column: message.column,
        });
  return found;
}

/**
 * @param {Finding[]} found
 * @param {string} root
 * @returns {string}
 */
function report(found, root) {
  if (found.length === 0) return "no-inventing-fallback: 0 findings left";
  const where = found.map(
    (f) => "  " + path.relative(root, f.file) + ":" + f.line + ":" + f.column,
  );
  return (
    where.join("\n") +
    "\nno-inventing-fallback: " +
    found.length +
    " finding(s) left, and the rule stays a warning until that number is 0"
  );
}

/**
 * @param {{ run?: (args: string[]) => { stdout: string }, root?: string }} [opts]
 * @returns {number}
 */
function main(opts) {
  const o = Object.assign(
    {
      root: path.join(__dirname, ".."),
      run: (/** @type {string[]} */ args) =>
        spawnSync("npx", ["eslint", ...args], { encoding: "utf8" }),
    },
    opts,
  );
  const stdout = o.run(["--format", "json", "."]).stdout;
  console.log(report(findings(parse(stdout)), o.root));
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { RULE, parse, findings, report, main };
