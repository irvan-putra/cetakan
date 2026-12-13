#!/usr/bin/env node
// Turns a Lighthouse CI run into one entry in the history, and appends that entry to the file.
// The history lives on the machine-owned branch `lighthouse-history`, so main stays Irvan's.
//   node tools/lighthouse_entry.js entry .lighthouseci > /tmp/entry.json
//   node tools/lighthouse_entry.js append lighthouse/history.json /tmp/entry.json
const fs = require("fs"),
  path = require("path");

/**
 * @typedef {object} Entry one measured page
 * @property {string} at when Lighthouse fetched the page
 * @property {string} url the page it measured
 * @property {number} score performance score, 0 to 1
 * @property {number} lcp_ms largest contentful paint
 * @property {number} tbt_ms total blocking time
 * @property {number} cls cumulative layout shift
 */

/**
 * @param {string} dir Lighthouse CI's output directory
 * @returns {Entry[]} one entry per measured page
 */
function entries(dir) {
  /** @type {Entry[]} */
  const found = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.startsWith("lhr-") || !name.endsWith(".json")) continue;
    const lhr = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
    found.push({
      at: lhr.fetchTime,
      url: lhr.finalDisplayedUrl || lhr.finalUrl,
      score: lhr.categories.performance.score,
      lcp_ms: lhr.audits["largest-contentful-paint"].numericValue,
      tbt_ms: lhr.audits["total-blocking-time"].numericValue,
      cls: lhr.audits["cumulative-layout-shift"].numericValue,
    });
  }
  if (found.length === 0)
    throw new Error(
      "lighthouse_entry: no lhr-*.json in " +
        dir +
        ", so there is nothing to record. Lighthouse did not run.",
    );
  return found;
}

/**
 * @param {string} file the history file
 * @param {Entry[]} more entries to add
 * @returns {{ runs: Entry[] }} the history, after the append
 */
function append(file, more) {
  /** @type {{ runs: Entry[] }} */
  const history = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : { runs: [] };
  history.runs.push(...more);
  fs.writeFileSync(file, JSON.stringify(history, null, 2) + "\n");
  return history;
}

/**
 * @param {string[]} argv
 * @returns {number}
 */
function main(argv) {
  const [mode, ...rest] = argv;
  if (mode === "entry") {
    console.log(JSON.stringify(entries(rest[0]), null, 2));
    return 0;
  }
  if (mode === "append") {
    const history = append(
      rest[0],
      JSON.parse(fs.readFileSync(rest[1], "utf8")),
    );
    console.log(
      "lighthouse_entry: " + history.runs.length + " run(s) in " + rest[0],
    );
    return 0;
  }
  throw new Error(
    "lighthouse_entry: use `entry <dir>` or `append <history.json> <entry.json>`",
  );
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { entries, append, main };
