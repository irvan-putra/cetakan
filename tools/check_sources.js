#!/usr/bin/env node
// The sources check: SOURCES.md is the list of the links this repository's subject came with, and
// a list nobody can read as a list is not one. Every entry is a list item with four parts, in this
// order: the date the link was sent, the link, what it is, and where this repository uses it. A
// line missing any of them fails here, with the file, the line number and what is missing, rather
// than waiting for a reader to notice.
//
// Two rules SOURCES.md states are enforced here instead of left to the reader. A link is compared
// by its canonical form, so the same link written two ways is one link and a second spelling is
// reported as a duplicate: three links once read as missing when they were in the file all along,
// differing only in scheme, `www.`, query, trailing slash or version. And a file an entry says it
// is used in has to be a file this repository has, so "used in" cannot point at a path that was
// renamed or never existed.
//
// Run: node tools/check_sources.js
const fs = require("fs"),
  path = require("path"),
  { execFileSync } = require("child_process"),
  common = require("./check_common.js");

const FILE = "SOURCES.md";

/** The months a date is spelled with, in order. */
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** A date at the start of an entry, as `9 December 2026`. */
const DATE = /^(\d{1,2}) ([A-Z][a-z]+) (\d{4})\b/;

/**
 * A link, in either form SOURCES.md allows: in angle brackets when it opens, in backticks when it
 * no longer does. Both have to carry a scheme, so a backticked file name in the fourth part is not
 * mistaken for the link of an entry that has none. What comes before it is captured too, so the
 * rest of the line is read from the end of the match rather than from a position that has to be
 * trusted.
 */
const LINK =
  /^(.*?)(?:<([a-z][a-z0-9+.-]*:\/\/[^<>\s]+)>|`([a-z][a-z0-9+.-]*:\/\/[^`\s]+)`)/i;

/** The fourth part when nothing here uses the link. */
const NOT_USED = /(.*)Not used in this repo\.?\s*$/;

/** The fourth part when something does: `Used in` and at least one backticked path. */
const USED_IN = /(.*)Used in\s+((?:`[^`\n]+`(?:\s*(?:,|and)\s*)?)+)\.?\s*$/;

/** @typedef {{line: number, text: string}} Entry */
/** @typedef {{line: number, link: string | null, missing: string[]}} Read */
/** @typedef {{line: number, why: string}} Finding */
/** @typedef {{count: number, findings: Finding[], error: string | null}} Result */

/**
 * Every list item in the file, with its line number, skipping fenced code blocks: an entry is a
 * list item, and an example inside a fence is documentation rather than an entry.
 * @param {string} text
 * @returns {Entry[]}
 */
function entries(text) {
  /** @type {Entry[]} */
  const out = [];
  /** @type {string | null} */
  let fence = null;
  text.split("\n").forEach((line, i) => {
    const open = line.match(/^\s*(`{3,}|~{3,})/);
    if (open) {
      const mark = open[1][0];
      if (fence === null) fence = mark;
      else if (fence === mark) fence = null;
      return;
    }
    if (fence !== null) return;
    if (/^\s*[-*+] /.test(line)) out.push({ line: i + 1, text: line });
  });
  return out;
}

/**
 * Whether a matched date is a day that exists. The month has to be spelled out in full and the
 * day has to be real, so `31 February 2026` is a typo here rather than a date.
 * @param {RegExpMatchArray} date
 * @returns {boolean}
 */
function realDay(date) {
  const month = MONTHS.indexOf(date[2]) + 1,
    day = Number(date[1]),
    year = Number(date[3]);
  if (month === 0) return false;
  const at = new Date(Date.UTC(year, month - 1, day));
  return (
    at.getUTCFullYear() === year &&
    at.getUTCMonth() === month - 1 &&
    at.getUTCDate() === day
  );
}

/**
 * Where the fourth part starts and which files it names, or null when there is no fourth part.
 * A line ending in `Not used in this repo.` names none, which is the point of the phrase.
 * @param {string} body
 * @returns {{start: number, files: string[] | null} | null}
 */
function whereOf(body) {
  const notUsed = body.match(NOT_USED);
  if (notUsed) return { start: notUsed[1].length, files: null };
  const used = body.match(USED_IN);
  if (!used) return null;
  return {
    start: used[1].length,
    files: [...used[2].matchAll(/`([^`]+)`/g)].map((m) => m[1]),
  };
}

/**
 * The form two entries are compared by: no scheme, no leading `www.`, no query string, no
 * trailing slash and no version suffix. SOURCES.md's rule, in code, so the file cannot hold the
 * same link twice under two spellings and read as two links.
 * @param {string} link
 * @returns {string}
 */
function canonical(link) {
  return link
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .replace(/\/v\d+(?:\.\d+)*$/i, "");
}

/**
 * What one entry line is missing, and the link it names when it has one. Each part is looked for
 * on its own rather than in turn, so a line missing two parts is told both in one finding.
 * @param {Entry} entry
 * @param {(file: string) => boolean} has whether this repository has a file
 * @returns {Read}
 */
function read(entry, has) {
  const body = entry.text.replace(/^\s*[-*+]\s+/, "");
  /** @type {string[]} */
  const missing = [];
  const date = body.match(DATE);
  if (!date) missing.push("a date at the start, as `9 December 2026`");
  else if (!realDay(date))
    missing.push("a date that exists: " + date[0] + " is not a day");
  const link = body.match(LINK);
  const where = whereOf(body);
  if (!link)
    missing.push(
      "a link, as `<https://...>`, or in backticks when it no longer opens",
    );
  if (!where)
    missing.push(
      "where this repo uses it, as `Used in` and a file, or `Not used in this repo.`",
    );
  const what = link
    ? body.slice(link[0].length, where ? where.start : undefined)
    : "";
  if (link && !what.replace(/^[\s:.,-]+/, "").trim())
    missing.push("what it is, between the link and where it is used");
  if (where && where.files)
    for (const file of where.files)
      if (!has(file)) missing.push("a file this repo has: `" + file + "`");
  return {
    line: entry.line,
    link: link ? link[2] || link[3] : null,
    missing,
  };
}

/**
 * Read every entry in the file. A file with no entries is an error rather than a pass, the same
 * rule the link check applies to a run that checked nothing.
 * @param {{text: string, has: (file: string) => boolean}} o
 * @returns {Result}
 */
function check(o) {
  const list = entries(o.text);
  if (!list.length)
    return {
      count: 0,
      findings: [],
      error:
        FILE +
        " lists no link. A sources file with no entries passes every rule here by having nothing to check, so it is an error: list the links this repo's subject came with, even one.",
    };
  /** @type {Map<string, number>} */
  const seen = new Map();
  /** @type {Finding[]} */
  const findings = [];
  for (const entry of list) {
    const r = read(entry, o.has);
    if (r.missing.length)
      findings.push({ line: r.line, why: r.missing.join("; ") });
    if (r.link === null) continue;
    const key = canonical(r.link);
    const first = seen.get(key);
    if (first === undefined) seen.set(key, r.line);
    else
      findings.push({
        line: r.line,
        why: "the same link as line " + first + ", written differently",
      });
  }
  findings.sort((a, b) => a.line - b.line);
  return { count: list.length, findings, error: null };
}

/**
 * Every file this repository tracks, so a path an entry names is checked against the tree rather
 * than against whatever happens to be on disk.
 * @returns {Set<string>}
 */
function trackedFiles() {
  return new Set(
    execFileSync("git", ["ls-files"], { encoding: "utf8" })
      .split("\n")
      .filter(Boolean),
  );
}

/**
 * Print what the check found, in the shape the other checks print, and set the exit code.
 * @param {Result} r
 * @returns {number}
 */
function report(r) {
  return common.finish({
    name: "sources check",
    result: r,
    line: (f) => FILE + ":" + f.line + ": " + f.why,
    summary: (x) =>
      x.count +
      (x.count === 1 ? " entry checked, " : " entries checked, ") +
      (x.findings.length
        ? x.findings.length + " with a part missing or a link listed twice"
        : "every one with its four parts"),
  });
}

/**
 * The command line entry: this repository's SOURCES.md, against this repository's files.
 * @returns {number}
 */
function main() {
  const file = path.resolve(FILE);
  if (!fs.existsSync(file))
    return report({
      count: 0,
      findings: [],
      error:
        FILE +
        " is missing. Every repo in this family lists the links its subject came with, so keep the file, even with one line.",
    });
  const tracked = trackedFiles();
  return report(
    check({
      text: fs.readFileSync(file, "utf8"),
      has: (f) => tracked.has(f),
    }),
  );
}

if (require.main === module) process.exitCode = main();

module.exports = {
  FILE,
  MONTHS,
  entries,
  realDay,
  whereOf,
  canonical,
  read,
  check,
  trackedFiles,
  report,
  main,
};
