#!/usr/bin/env node
// Which groups of checks a set of changed files can affect, read from stdin one path per line.
// A group whose inputs did not change is skipped in CI and reports as skipped, never as passed.
// Anything this does not recognise runs every group: a new kind of file is not a reason to
// check less.
//   git diff --name-only base HEAD | node tools/changed_groups.js
const fs = require("fs");

/** Every group, in the order tools/check_groups.json lists them. */
const GROUPS = ["js", "web", "python", "yaml", "secrets"];

// The files each group depends on. Prefixes and exact names on purpose: a list of globs would
// need its own tests to trust, and this has to be readable by a person at 3am.
/** @type {Record<string, string[]>} */
const INPUTS = {
  js: [
    "package.json",
    "package-lock.json",
    "eslint.config.js",
    "tsconfig.json",
    ".c8rc.json",
    "site/",
    "server/",
    "tools/",
  ],
  web: [
    "site/",
    "README.md",
    "ROADMAP.md",
    "SOURCES.md",
    "AI-DECLARATION.md",
    "tools/build_site.js",
    "tools/check_links.js",
    "tools/check_sources.js",
    "tools/check_titles.py",
    "tools/a11y_check.js",
    "tools/a11y_browser.js",
    "tools/bombadil_check.js",
    // The versions the fetched binaries are pinned to live here, bombadil's among them, so a bump
    // has to run the checks that use them.
    "tools/bootstrap.js",
    "lychee.toml",
    ".htmlvalidate.json",
    ".stylelintrc.json",
    ".markdownlint-cli2.jsonc",
  ],
  python: [
    "mise.toml",
    "ruff.toml",
    "pyrightconfig.json",
    "pytest.ini",
    ".coveragerc",
    "tools/",
    "tests_py/",
  ],
  yaml: [".github/", ".yamllint.yml"],
  secrets: [], // a secret can arrive in any file, so this group always runs
};

// A change here means the machinery itself changed, so every group runs.
const MACHINERY = [
  ".github/",
  "mise.toml",
  "mise.lock",
  "tools/check_groups.json",
  "tools/run_group.js",
  "tools/changed_groups.js",
  "tools/check.sh",
];

// Files with their own workflows, or with no check here. A change to these runs nothing.
const IGNORED = [
  "android/",
  "rust/",
  "Dockerfile",
  "compose.yaml",
  ".dockerignore",
];

/**
 * @param {string} file
 * @param {string[]} patterns
 * @returns {boolean}
 */
function matches(file, patterns) {
  return patterns.some((p) =>
    p.endsWith("/") ? file.startsWith(p) : file === p,
  );
}

/**
 * @param {string[]} files the changed paths
 * @returns {string[]} the groups to run, in order
 */
function groupsFor(files) {
  if (files.length === 0) return GROUPS;
  if (files.some((f) => matches(f, MACHINERY))) return GROUPS;
  const interesting = files.filter((f) => !matches(f, IGNORED));
  if (interesting.length === 0) return [];
  const known = GROUPS.filter(
    (g) => g === "secrets" || interesting.some((f) => matches(f, INPUTS[g])),
  );
  const recognised = interesting.every((f) =>
    GROUPS.some((g) => matches(f, INPUTS[g])),
  );
  return recognised ? known : GROUPS;
}

/**
 * @param {string[]} groups
 * @returns {string} the lines GitHub reads as step outputs
 */
function lines(groups) {
  return GROUPS.map((g) => g + "=" + groups.includes(g)).join("\n");
}

/**
 * @param {string} stdin the changed paths, one per line
 * @returns {number}
 */
function main(stdin) {
  const files = stdin
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const groups = groupsFor(files);
  console.log(lines(groups));
  console.error(
    "changed_groups: " +
      files.length +
      " changed file(s), running " +
      (groups.length ? groups.join(", ") : "nothing"),
  );
  return 0;
}

if (require.main === module)
  process.exitCode = main(fs.readFileSync(0, "utf8"));

module.exports = {
  GROUPS,
  INPUTS,
  MACHINERY,
  IGNORED,
  matches,
  groupsFor,
  lines,
  main,
};
