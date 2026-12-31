#!/usr/bin/env node
// The coverage gate is a ratchet: a repository holds the best number it has already recorded, and
// the bar only rises. It is not a threshold somebody picked.
//
// Irvan, 31 December 2026: "with the incomplete coverage making failures too noisy, i am beginning
// to think we should rachet them", and then "yeah yeah let's rachet them and let's see how many red
// we will still have". That reverses the 27 December rule that the gate goes on at 100 and stays
// red until it is covered: a check that is permanently red teaches everyone to ignore red.
//
//     node tools/coverage_ratchet.mjs [--summary coverage/coverage-summary.json]
//                                     [--history coverage-history.json]
//
// The floor is the best each measure has ever recorded here, so no repository gets a lower bar
// than it already has. A run passes when it is at or above the floor, fails when it drops below,
// and a repository with no history at all records its first number and passes - there is nothing
// to fall below yet. 100 stays a goal on the coverage page and in the roadmap, not a failing gate.

import { readFileSync } from "node:fs";

/** The four measures, in the order a person reads them. */
export const MEASURES = ["statements", "branches", "functions", "lines"];

/**
 * The best each measure has recorded in this repository's history.
 * @param {{points?: any[]} | null} history
 * @returns {Record<string, number | null>}
 */
export function floorOf(history) {
  /** @type {Record<string, number | null>} */
  const floor = {};
  for (const measure of MEASURES) floor[measure] = null;
  for (const point of (history && history.points) || []) {
    for (const measure of MEASURES) {
      const value = point[measure];
      if (typeof value !== "number" || Number.isNaN(value)) continue;
      if (floor[measure] === null || value > floor[measure])
        floor[measure] = value;
    }
  }
  return floor;
}

/**
 * What this run measured, as the percentages the summary reports.
 * @param {any} summary
 * @returns {Record<string, number | null>}
 */
export function currentOf(summary) {
  const total = (summary && summary.total) || {};
  /** @type {Record<string, number | null>} */
  const current = {};
  for (const measure of MEASURES) {
    const entry = total[measure];
    current[measure] =
      entry && typeof entry.pct === "number" ? entry.pct : null;
  }
  return current;
}

/**
 * Every measure that fell below its floor.
 * @param {Record<string, number | null>} current
 * @param {Record<string, number | null>} floor
 * @returns {{measure: string, current: number, floor: number}[]}
 */
export function shortfalls(current, floor) {
  /** @type {{measure: string, current: number, floor: number}[]} */
  const short = [];
  for (const measure of MEASURES) {
    const now = current[measure];
    const was = floor[measure];
    if (typeof now !== "number" || was === null) continue;
    if (now < was) short.push({ measure, current: now, floor: was });
  }
  return short;
}

/**
 * @param {string[]} argv
 * @param {{read: (path: string) => any, out: (line: string) => void}} io
 */
export function main(argv, io) {
  /**
   * @param {string} name
   * @param {string} fallback
   */
  const arg = (name, fallback) => {
    const index = argv.indexOf(name);
    return index === -1 ? fallback : argv[index + 1];
  };
  const summary = io.read(arg("--summary", "coverage/coverage-summary.json"));
  if (summary === null) {
    io.out(
      "coverage ratchet: no summary was written, so this run measured nothing",
    );
    return 1;
  }
  const history = io.read(arg("--history", "coverage-history.json"));
  const floor = floorOf(history);
  const current = currentOf(summary);
  const short = shortfalls(current, floor);
  if (short.length === 0) {
    const recorded = MEASURES.filter((m) => floor[m] !== null);
    io.out(
      recorded.length === 0
        ? "coverage ratchet: this is the first number recorded here, so there is nothing to fall below"
        : "coverage ratchet: every measure is at or above its floor",
    );
    for (const measure of MEASURES) {
      io.out(`  ${measure}: ${current[measure]}%, floor ${floor[measure]}%`);
    }
    return 0;
  }
  for (const { measure, current: now, floor: was } of short) {
    io.out(
      `coverage ratchet: ${measure} fell to ${now}%, below the ${was}% already recorded here`,
    );
  }
  return 1;
}

if (process.argv[1] && process.argv[1].endsWith("coverage_ratchet.mjs")) {
  /** @param {string} path */
  const read = (path) => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return null;
    }
  };
  process.exitCode = main(process.argv.slice(2), {
    read,
    out: (line) => console.log(line),
  });
}
