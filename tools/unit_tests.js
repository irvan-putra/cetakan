#!/usr/bin/env node
// Unit tests for the site script and the tools, no browser. Run: npm run unit
// Uses node:test. Under `npm run coverage` (c8) every line, branch and function must be hit.
const assert = require("assert"),
  httpServer = require("http"),
  fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { spawn, spawnSync } = require("child_process"),
  a11y = require("./a11y_check.js"),
  mutation = require("./mutation_check.js"),
  a11yBrowser = require("./a11y_browser.js"),
  boot = require("./bootstrap.js"),
  buildSite = require("./build_site.js"),
  job = require("./scheduled_job.js"),
  serverApp = require("../server/app.js"),
  serverMain = require("../server/main.js"),
  { test: t } = require("node:test");

const common = require("./check_common.js");

const app = require("../site/app.js");
const { greeting } = app;
t("greeting with a name", () =>
  assert.strictEqual(greeting("Ani"), "Hello, Ani."),
);
t("greeting without a name", () =>
  assert.strictEqual(greeting(null), "Hello."),
);

t("app.js fills the page when a document exists", () => {
  /** @type {Record<string, { textContent: string }>} */
  const nodes = { greeting: { textContent: "" } };
  /** @type {any} */ (global).document = {
    getElementById: (/** @type {string} */ id) => nodes[id],
  };
  /** @type {any} */ (global).location = { search: "?name=Budi" };
  const file = require.resolve("../site/app.js");
  delete require.cache[file];
  require(file);
  assert.strictEqual(nodes.greeting.textContent, "Hello, Budi.");
  delete (/** @type {any} */ (global).document);
  delete (/** @type {any} */ (global).location);
});
t("app.js does nothing when the page has no greeting element", () => {
  /** @type {any} */ (global).document = { getElementById: () => null };
  /** @type {any} */ (global).location = { search: "" };
  const file = require.resolve("../site/app.js");
  delete require.cache[file];
  require(file);
  delete (/** @type {any} */ (global).document);
  delete (/** @type {any} */ (global).location);
});
t("app.js runs without module.exports in a bare script", () => {
  const src = fs.readFileSync(require.resolve("../site/app.js"), "utf8");
  const run = new Function(
    "module",
    "document",
    "URLSearchParams",
    "location",
    src,
  );
  run(undefined, undefined, URLSearchParams, undefined);
});

// --- tools/check_links.js: the link check that fails when it checked nothing ---
const links = require("./check_links.js");
/** @param {number} total @param {number} successful @param {number} excludes @param {number} errors */
const report = (total, successful, excludes, errors) => ({
  total,
  successful,
  excludes,
  errors,
});
t("check_links.judge passes a run that checked links", () => {
  const r = links.judge(report(3, 2, 1, 0), "", false);
  assert.strictEqual(r.code, 0);
  assert.match(r.message, /2 link\(s\) checked, 1 excluded/);
  assert.match(r.message, /local only/);
});
t("check_links.judge says when external hosts were included", () =>
  assert.match(
    links.judge(report(1, 1, 0, 0), "", true).message,
    /external hosts included/,
  ),
);
t("check_links.judge fails a run that checked nothing", () => {
  const r = links.judge(report(5, 0, 5, 0), "", false);
  assert.strictEqual(r.code, 1);
  assert.match(r.message, /looked at nothing/);
  assert.match(r.message, /5 link\(s\) found, all 5 excluded/);
});
t("check_links.judge names broken links and fails", () => {
  const r = links.judge(
    Object.assign(report(2, 1, 0, 1), {
      error_map: { "README.md": [{ url: "https://example.invalid/x" }] },
    }),
    "",
    false,
  );
  assert.strictEqual(r.code, 1);
  assert.match(r.message, /broken: https:\/\/example.invalid\/x in README.md/);
  assert.match(r.message, /1 broken link/);
});
t("check_links.judge copes with a report that has no error map", () =>
  assert.match(
    links.judge(report(1, 0, 0, 1), "", false).message,
    /1 broken link/,
  ),
);
t("check_links.judge reports lychee that returned no JSON", () => {
  const r = links.judge(undefined, "lychee: command not found\n", false);
  assert.strictEqual(r.code, 1);
  assert.match(r.message, /command not found/);
});
t("check_links.argsFor leaves --offline out only for the web run", () => {
  assert.ok(links.argsFor(["a.md"], false).includes("--offline"));
  assert.ok(!links.argsFor(["a.md"], true).includes("--offline"));
  assert.deepStrictEqual(links.argsFor(["a.md"], true).slice(-1), ["a.md"]);
});
/** @param {string} body a shell script standing in for lychee @returns {string} its directory */
function fakeLychee(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-l-"));
  fs.writeFileSync(path.join(dir, "lychee"), "#!/bin/sh\n" + body + "\n");
  fs.chmodSync(path.join(dir, "lychee"), 0o755);
  return dir;
}
/** @returns {string} a git repository holding one Markdown file */
function linksRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-g-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "a.md"), "[x](#y)\n");
  spawnSync("git", ["add", "a.md"], { cwd: dir });
  return dir;
}
/** @type {string[]} What the last linksIn() call wrote to stderr. */
let linksSaid = [];

/**
 * Runs check_links.main in a repository with a stand-in lychee.
 * @param {string} body the stand-in's shell script
 * @param {string[]} argv
 * @param {string} [dir]
 * @returns {number}
 */
function linksIn(body, argv = [], dir) {
  const repo = dir || linksRepo(),
    shim = fakeLychee(body),
    cwd = process.cwd(),
    env = String(process.env.PATH),
    log = console.error;
  process.chdir(repo);
  process.env.PATH = shim + ":" + env;
  linksSaid = [];
  console.error = (/** @type {unknown} */ line) => {
    linksSaid.push(String(line));
  };
  try {
    return links.main(argv);
  } finally {
    process.chdir(cwd);
    process.env.PATH = env;
    console.error = log;
  }
}
t("check_links.main passes when a link was checked", () =>
  assert.strictEqual(
    linksIn('echo \'{"total":1,"successful":1,"excludes":0,"errors":0}\''),
    0,
  ),
);
t("check_links.main fails when every link was excluded", () =>
  assert.strictEqual(
    linksIn('echo \'{"total":5,"successful":0,"excludes":5,"errors":0}\''),
    1,
  ),
);
t("check_links.main fails on a broken link", () =>
  assert.strictEqual(
    linksIn(
      'echo \'{"total":1,"successful":0,"excludes":0,"errors":1,"error_map":{"a.md":[{"url":"https://example.invalid"}]}}\'',
    ),
    1,
  ),
);
t("check_links.main fails when lychee printed no JSON", () =>
  assert.strictEqual(linksIn("echo not-json"), 1),
);
t("check_links.main fails with the reason when lychee itself fails", () => {
  // The policy, as a test: a check that cannot run fails the run and says what broke. A catch
  // that turned this into a pass, or dropped lychee's words, fails here.
  const code = linksIn('echo "lychee: could not read lychee.toml" >&2; exit 3');
  assert.strictEqual(code, 1);
  assert.match(linksSaid.join("\n"), /lychee did not return a report/);
  assert.match(linksSaid.join("\n"), /could not read lychee\.toml/);
});
t("check_links.main fails when the repository tracks no pages", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-e-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  assert.strictEqual(linksIn("echo '{}'", [], dir), 1);
});
t("check_links.main hands --web through to lychee", () => {
  const repo = linksRepo();
  assert.strictEqual(
    linksIn(
      'echo "$@" > argv.txt\necho \'{"total":1,"successful":1,"excludes":0,"errors":0}\'',
      ["--web"],
      repo,
    ),
    0,
  );
  const argv = fs.readFileSync(path.join(repo, "argv.txt"), "utf8");
  assert.ok(!argv.includes("--offline"));
  assert.match(argv, /a\.md/);
});
t("check_links runs as a script on this repository", () => {
  const shim = fakeLychee(
    'echo \'{"total":1,"successful":1,"excludes":0,"errors":0}\'',
  );
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "check_links.js")],
    {
      cwd: path.join(__dirname, ".."),
      env: Object.assign({}, process.env, {
        PATH: shim + ":" + String(process.env.PATH),
      }),
      encoding: "utf8",
    },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /1 link\(s\) checked/);
});

// --- tools/check_sources.js: the link list, read as a list ---
const sources = require("./check_sources.js");

t("check_sources.entries reads list items and skips fenced examples", () => {
  const text = [
    "# Links",
    "- 9 December 2026: <https://a.test> - one. Not used in this repo.",
    "```text",
    "- not an entry, it is an example",
    "```",
    "  - 9 December 2026: <https://b.test> - nested, still an entry. Not used in this repo.",
    "prose, not an entry",
    "~~~",
    "- 9 December 2026: <https://c.test> - fenced with tildes. Not used in this repo.",
    "~~~",
  ].join("\n");
  assert.deepStrictEqual(
    sources.entries(text).map((e) => e.line),
    [2, 6],
  );
});
t("check_sources.whereOf reads both fourth parts", () => {
  assert.deepStrictEqual(
    sources.whereOf("x. Used in `README.md`, `ROADMAP.md`."),
    {
      start: 3,
      files: ["README.md", "ROADMAP.md"],
    },
  );
  assert.deepStrictEqual(sources.whereOf("x. Not used in this repo."), {
    start: 3,
    files: null,
  });
  assert.strictEqual(sources.whereOf("x. Used in the release workflow."), null);
});
t("check_sources.canonical drops what SOURCES.md says to drop", () => {
  assert.strictEqual(
    sources.canonical("https://www.example.com/page/?utm_source=x"),
    "example.com/page",
  );
  assert.strictEqual(
    sources.canonical("https://example.com/page/v2/"),
    "example.com/page",
  );
});

/** @param {string} text one entry line @returns {import("./check_sources.js").Read} */
const readEntry = (text) => sources.read({ line: 7, text }, () => true);

t("check_sources.read passes an entry with its four parts", () => {
  const r = readEntry(
    "- 9 December 2026: <https://a.test> - one. Used in `README.md`.",
  );
  assert.deepStrictEqual(r.missing, []);
  assert.strictEqual(r.link, "https://a.test");
  assert.strictEqual(r.line, 7);
});
t("check_sources.read names a missing date", () => {
  const r = readEntry("- <https://a.test> - one. Used in `README.md`.");
  assert.match(r.missing[0], /a date at the start/);
});
t("check_sources.read names a date that is not a day", () => {
  const r = readEntry(
    "- 31 February 2026: <https://a.test> - one. Not used in this repo.",
  );
  assert.match(r.missing[0], /is not a day/);
});
t("check_sources.read names a month that is not a month", () => {
  const r = readEntry(
    "- 9 Foo 2026: <https://a.test> - one. Not used in this repo.",
  );
  assert.match(r.missing[0], /is not a day/);
});
t("check_sources.read names a missing link", () => {
  const r = readEntry("- 9 December 2026: one. Not used in this repo.");
  assert.match(r.missing.join(" "), /a link/);
  assert.strictEqual(r.link, null);
});
t(
  "check_sources.read names what it is when the line goes straight to the files",
  () => {
    const r = readEntry(
      "- 9 December 2026: <https://a.test> Used in `README.md`.",
    );
    assert.match(r.missing.join(" "), /what it is/);
  },
);
t("check_sources.read names a missing fourth part", () => {
  const r = readEntry("- 9 December 2026: <https://a.test> - one.");
  assert.match(r.missing.join(" "), /where this repo uses it/);
});
t("check_sources.read tells a line everything it is missing at once", () => {
  const r = readEntry("- <https://a.test>");
  assert.strictEqual(r.missing.length, 3);
});
t("check_sources.read accepts a dead link written in backticks", () => {
  const r = readEntry(
    "- 9 December 2026: `https://gone.test/x` - a 404 now. Not used in this repo.",
  );
  assert.deepStrictEqual(r.missing, []);
  assert.strictEqual(r.link, "https://gone.test/x");
});
t(
  "check_sources.read accepts Not used in this repo without looking for files",
  () => {
    const r = sources.read(
      {
        line: 1,
        text: "- 9 December 2026: <https://a.test> - one. Not used in this repo.",
      },
      () => false,
    );
    assert.deepStrictEqual(r.missing, []);
  },
);
t("check_sources.read names a file this repo does not have", () => {
  const r = sources.read(
    {
      line: 1,
      text: "- 9 December 2026: <https://a.test> - one. Used in `docs/gone.md`.",
    },
    () => false,
  );
  assert.match(r.missing.join(" "), /a file this repo has: `docs\/gone.md`/);
});
t("check_sources.check reports the same link under two spellings", () => {
  const r = sources.check({
    text: [
      "- 9 December 2026: <https://example.com/page/> - one. Not used in this repo.",
      "- 10 December 2026: <https://www.example.com/page?x=1> - the same page. Not used in this repo.",
    ].join("\n"),
    has: () => true,
  });
  assert.deepStrictEqual(r.findings, [
    { line: 2, why: "the same link as line 1, written differently" },
  ]);
  assert.strictEqual(r.count, 2);
});
t("check_sources.check reads a line with no link and keeps going", () => {
  const r = sources.check({
    text: [
      "- 9 December 2026: one with no link. Not used in this repo.",
      "- 9 December 2026: <https://a.test> - one. Not used in this repo.",
    ].join("\n"),
    has: () => true,
  });
  assert.strictEqual(r.count, 2);
  assert.match(r.findings[0].why, /a link/);
});
t(
  "check_sources.main counts entries in the plural and reports a duplicate",
  () => {
    const dir = sourcesRepo(
      [
        "- 9 December 2026: <https://example.com/page/> - one. Not used in this repo.",
        "- 10 December 2026: <https://www.example.com/page?x=1> - the same page. Not used in this repo.",
      ].join("\n"),
    );
    assert.strictEqual(sourcesIn(dir), 1);
    assert.match(sourcesSaid.join("\n"), /2 entries checked/);
    assert.match(
      sourcesSaid.join("\n"),
      /SOURCES\.md:2: the same link as line 1/,
    );
  },
);
t("check_sources.check refuses a file with no entries", () => {
  const r = sources.check({
    text: "# Links\n\nnothing yet\n",
    has: () => true,
  });
  assert.match(String(r.error), /lists no link/);
  assert.strictEqual(r.count, 0);
});

/**
 * @param {string} body SOURCES.md's content
 * @param {string[]} [files] other files to create and track
 * @returns {string} a repository holding that file
 */
function sourcesRepo(body, files = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-s-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "SOURCES.md"), body);
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "x\n");
  }
  spawnSync("git", ["add", "-A"], { cwd: dir });
  return dir;
}
/** @type {string[]} What the last sourcesIn() call printed. */
let sourcesSaid = [];
/**
 * Runs check_sources.main in a repository.
 * @param {string} dir
 * @returns {number}
 */
function sourcesIn(dir) {
  const cwd = process.cwd(),
    log = console.log;
  process.chdir(dir);
  sourcesSaid = [];
  console.log = (/** @type {unknown} */ line) => {
    sourcesSaid.push(String(line));
  };
  try {
    return sources.main();
  } finally {
    process.chdir(cwd);
    console.log = log;
  }
}
const ONE_ENTRY =
  "- 9 December 2026: <https://a.test> - one. Used in `README.md`.\n";

t("check_sources.main passes this repository's own SOURCES.md", () => {
  assert.strictEqual(sourcesIn(path.join(__dirname, "..")), 0);
  assert.match(sourcesSaid.join("\n"), /every one with its four parts/);
});
t(
  "check_sources.main fails a bad entry with its line and what is missing",
  () => {
    const dir = sourcesRepo(
      "# Links\n\n- <https://b.test> - two. Used in `README.md`.\n",
      ["README.md"],
    );
    assert.strictEqual(sourcesIn(dir), 1);
    assert.match(
      sourcesSaid.join("\n"),
      /SOURCES\.md:3: .*a date at the start/,
    );
  },
);
t("check_sources.main passes an entry whose file is here", () => {
  assert.strictEqual(sourcesIn(sourcesRepo(ONE_ENTRY, ["README.md"])), 0);
  assert.match(sourcesSaid.join("\n"), /1 entry checked/);
});
t("check_sources.main fails an entry naming a file that is not here", () => {
  const dir = sourcesRepo(
    "- 9 December 2026: <https://a.test> - one. Used in `docs/gone.md`.\n",
  );
  assert.strictEqual(sourcesIn(dir), 1);
  assert.match(
    sourcesSaid.join("\n"),
    /a file this repo has: `docs\/gone\.md`/,
  );
});
t("check_sources.main fails a file with no entries", () => {
  assert.strictEqual(sourcesIn(sourcesRepo("# Links\n")), 1);
  assert.match(sourcesSaid.join("\n"), /lists no link/);
});
t("check_sources.main says so when SOURCES.md is missing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-s-"));
  spawnSync("git", ["init", "-q"], { cwd: dir });
  assert.strictEqual(sourcesIn(dir), 1);
  assert.match(sourcesSaid.join("\n"), /SOURCES\.md is missing/);
});
t("check_sources runs as a script on this repository", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "check_sources.js")],
    { cwd: path.join(__dirname, ".."), encoding: "utf8" },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /every one with its four parts/);
});

// --- tools/fallback_findings.js: the count a warning sweep watches ---
const fallbacks = require("./fallback_findings.js");

/** @param {string} file @param {string | null} ruleId @returns {string} eslint's JSON shape */
const eslintJson = (file, ruleId) =>
  JSON.stringify([
    {
      filePath: file,
      messages: [
        { ruleId: "no-empty", line: 1, column: 1 },
        { ruleId, line: 2, column: 3 },
      ],
    },
  ]);

/** @param {string} body @returns {string} a directory holding a stand-in npx */
function fakeNpx(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-n-"));
  fs.writeFileSync(path.join(dir, "npx"), "#!/bin/sh\n" + body + "\n");
  fs.chmodSync(path.join(dir, "npx"), 0o755);
  return dir;
}

/** @param {string} body @returns {{ status: number | null, stdout: string, stderr: string }} */
function runFallbacks(body) {
  const shim = fakeNpx(body);
  return spawnSync(
    process.execPath,
    [path.join(__dirname, "fallback_findings.js")],
    {
      env: Object.assign({}, process.env, {
        PATH: shim + ":" + String(process.env.PATH),
      }),
      encoding: "utf8",
    },
  );
}

t("fallback_findings counts only its own rule", () =>
  assert.deepStrictEqual(
    fallbacks.findings([
      {
        filePath: "/r/a.js",
        messages: [
          { ruleId: "no-empty", line: 1, column: 1 },
          { ruleId: fallbacks.RULE, line: 2, column: 3 },
        ],
      },
    ]),
    [{ file: "/r/a.js", line: 2, column: 3 }],
  ),
);
t("fallback_findings says 0 when nothing is left", () =>
  assert.strictEqual(
    fallbacks.report([], "/r"),
    "no-inventing-fallback: 0 findings left",
  ),
);
t("fallback_findings lists where the rest are", () => {
  const text = fallbacks.report(
    [{ file: "/r/server/main.js", line: 9, column: 4 }],
    "/r",
  );
  assert.match(text, /server\/main\.js:9:4/);
  assert.match(text, /1 finding\(s\) left/);
});
t("fallback_findings throws when eslint printed no JSON", () =>
  assert.throws(() => fallbacks.parse("not json"), /printed no JSON/),
);
t("fallback_findings prints the count eslint reported", () => {
  const log = console.log;
  /** @type {string[]} */
  const said = [];
  console.log = (/** @type {unknown} */ line) => {
    said.push(String(line));
  };
  try {
    assert.strictEqual(
      fallbacks.main({
        run: () => ({ stdout: eslintJson("/r/a.js", fallbacks.RULE) }),
      }),
      0,
    );
  } finally {
    console.log = log;
  }
  assert.match(said.join("\n"), /1 finding\(s\) left/);
});
t("fallback_findings runs as a script and counts what eslint says", () => {
  const r = runFallbacks(
    "echo '" + eslintJson("/r/a.js", fallbacks.RULE).replace(/'/g, "") + "'",
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /1 finding\(s\) left/);
});
t("fallback_findings fails loudly when eslint printed no JSON", () => {
  const r = runFallbacks("echo not-json");
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /printed no JSON/);
});

// --- tools/typecheck_pages.js: one TypeScript program per page ---
const typecheck = require("./typecheck_pages.js");

t("typecheck scriptsOf takes the page's own scripts and nothing remote", () =>
  assert.deepStrictEqual(
    typecheck.scriptsOf(
      '<script src="a.js"></script><script src="https://x/y.js"></script>' +
        '<script src="/abs.js"></script><script src="b.js"></script>',
    ),
    ["a.js", "b.js"],
  ),
);
t("typecheck pages reads every page's scripts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-t-"));
  fs.writeFileSync(path.join(dir, "b.html"), '<script src="b.js"></script>');
  fs.writeFileSync(path.join(dir, "a.html"), '<script src="a.js"></script>');
  fs.writeFileSync(path.join(dir, "notes.txt"), "not a page");
  assert.deepStrictEqual(typecheck.pages(dir), {
    "a.html": ["a.js"],
    "b.html": ["b.js"],
  });
});
t("typecheck programs adds one program for scripts no page loads", () => {
  const dir = "/site";
  const byPage = { "a.html": ["a.js"] };
  assert.deepStrictEqual(typecheck.programs(byPage, ["a.js"], dir), [
    { name: "a.html", files: ["/site/a.js"] },
  ]);
  assert.deepStrictEqual(typecheck.programs(byPage, ["a.js", "b.js"], dir), [
    { name: "a.html", files: ["/site/a.js"] },
    { name: "no page loads", files: ["/site/b.js"] },
  ]);
});
t(
  "typecheck configJson models a browser with the shim and no node types",
  () => {
    const config = JSON.parse(typecheck.configJson(["/site/a.js"]));
    assert.deepStrictEqual(config.files, ["/site/a.js", typecheck.SHIM]);
    assert.deepStrictEqual(config.compilerOptions.lib, ["es2022", "dom"]);
    assert.deepStrictEqual(config.compilerOptions.types, []);
    assert.strictEqual(config.compilerOptions.checkJs, true);
  },
);
t("typecheck named puts the page in front of every line", () =>
  assert.strictEqual(
    typecheck.named(
      "a.js(1,2): error TS1: x\n\nb.js(3,4): error TS2: y\n",
      "p.html",
    ),
    "p.html: a.js(1,2): error TS1: x\np.html: b.js(3,4): error TS2: y",
  ),
);
t(
  "typecheck main runs one program per page and fails when one has an error",
  () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-t-"));
    const site = path.join(root, "site");
    fs.mkdirSync(site);
    fs.writeFileSync(path.join(site, "a.html"), '<script src="a.js"></script>');
    fs.writeFileSync(path.join(site, "a.js"), "// a");
    fs.writeFileSync(path.join(site, "orphan.js"), "// nobody loads me");
    const log = console.log;
    /** @type {string[]} */
    const said = [];
    console.log = (/** @type {unknown} */ line) => said.push(String(line));
    /** @type {string[]} */
    const ran = [];
    try {
      const clean = typecheck.main({
        root,
        work: path.join(root, "work"),
        run: (config) => {
          ran.push(path.basename(config));
          return { status: 0, stdout: "", stderr: "" };
        },
      });
      assert.strictEqual(clean, 0);
      assert.deepStrictEqual(ran, [
        "tsconfig.json",
        "a-html.json",
        "no-page-loads.json",
      ]);
      const broken = typecheck.main({
        root,
        work: path.join(root, "work"),
        run: () => ({
          status: 2,
          stdout: "a.js(1,1): error TS1: x",
          stderr: "",
        }),
      });
      assert.strictEqual(broken, 1);
    } finally {
      console.log = log;
    }
    assert.match(said.join("\n"), /a\.html: a\.js\(1,1\): error TS1: x/);
  },
);
t("typecheck runs as a script over this repository", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "typecheck_pages.js")],
    { encoding: "utf8" },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /type program\(s\), 0 with errors/);
});

// --- tools/lighthouse_entry.js: one entry per Lighthouse run, appended to the history ---
const lighthouse = require("./lighthouse_entry.js");

/**
 * @param {Record<string, unknown>} lhr
 * @returns {string} a directory holding one Lighthouse result
 */
function lhrDir(lhr) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-lh-"));
  fs.writeFileSync(path.join(dir, "lhr-1.json"), JSON.stringify(lhr));
  return dir;
}

/** @type {Record<string, unknown>} a result shaped like Lighthouse's */
const lhr = {
  fetchTime: "2026-12-14T03:24:00Z",
  finalDisplayedUrl: "https://example.test/",
  categories: { performance: { score: 0.98 } },
  audits: {
    "largest-contentful-paint": { numericValue: 1200 },
    "total-blocking-time": { numericValue: 30 },
    "cumulative-layout-shift": { numericValue: 0.01 },
  },
};

t(
  "lighthouse_entry reads a result into one entry and skips other files",
  () => {
    const dir = lhrDir(lhr);
    fs.writeFileSync(path.join(dir, "manifest.json"), "{}");
    assert.deepStrictEqual(lighthouse.entries(dir), [
      {
        at: "2026-12-14T03:24:00Z",
        url: "https://example.test/",
        score: 0.98,
        lcp_ms: 1200,
        tbt_ms: 30,
        cls: 0.01,
      },
    ]);
  },
);
t(
  "lighthouse_entry falls back to finalUrl and fails when nothing was measured",
  () => {
    const dir = lhrDir(
      Object.assign({}, lhr, {
        finalDisplayedUrl: undefined,
        finalUrl: "https://example.test/y",
      }),
    );
    assert.strictEqual(
      lighthouse.entries(dir)[0].url,
      "https://example.test/y",
    );
    assert.throws(
      () =>
        lighthouse.entries(
          fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-lh-")),
        ),
      /nothing to record/,
    );
  },
);
t(
  "lighthouse_entry appends, starting a history when the file is not there",
  () => {
    const file = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-lh-")),
      "history.json",
    );
    /** @type {any} */
    const entry = { at: "a", url: "u", score: 1, lcp_ms: 1, tbt_ms: 1, cls: 0 };
    assert.strictEqual(lighthouse.append(file, [entry]).runs.length, 1);
    assert.strictEqual(lighthouse.append(file, [entry]).runs.length, 2);
    assert.strictEqual(
      JSON.parse(fs.readFileSync(file, "utf8")).runs.length,
      2,
    );
  },
);
t(
  "lighthouse_entry runs as a script, and refuses a mode it does not have",
  () => {
    const dir = lhrDir(lhr);
    const entryFile = path.join(dir, "entry.json");
    const historyFile = path.join(dir, "history.json");
    const wrote = spawnSync(
      process.execPath,
      [path.join(__dirname, "lighthouse_entry.js"), "entry", dir],
      { encoding: "utf8" },
    );
    assert.strictEqual(wrote.status, 0);
    fs.writeFileSync(entryFile, wrote.stdout);
    const appended = spawnSync(
      process.execPath,
      [
        path.join(__dirname, "lighthouse_entry.js"),
        "append",
        historyFile,
        entryFile,
      ],
      { encoding: "utf8" },
    );
    assert.strictEqual(appended.status, 0);
    assert.match(appended.stdout, /1 run\(s\) in/);
    const bad = spawnSync(
      process.execPath,
      [path.join(__dirname, "lighthouse_entry.js"), "nonsense"],
      { encoding: "utf8" },
    );
    assert.strictEqual(bad.status, 1);
    assert.match(bad.stderr, /use `entry <dir>` or `append/);
  },
);

// --- tools/run_group.js and tools/changed_groups.js: the list the local command and CI share ---
const runGroup = require("./run_group.js");
const changed = require("./changed_groups.js");

/** @param {string} body @returns {string} a directory holding a stand-in mise */
function fakeMise(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-m-"));
  fs.writeFileSync(path.join(dir, "mise"), "#!/bin/sh\n" + body + "\n");
  fs.chmodSync(path.join(dir, "mise"), 0o755);
  return dir;
}

/**
 * @param {string} file
 * @param {string[]} args
 * @returns {{ status: number | null, stdout: string, stderr: string }}
 */
function runScript(file, args) {
  const shim = fakeMise('echo "ran mise $*"');
  return spawnSync(process.execPath, [path.join(__dirname, file), ...args], {
    env: Object.assign({}, process.env, {
      PATH: shim + ":" + String(process.env.PATH),
    }),
    encoding: "utf8",
  });
}

t("run_group reads the group list from one file, in order", () =>
  assert.deepStrictEqual(Object.keys(runGroup.config().groups), [
    "js",
    "web",
    "python",
    "yaml",
    "secrets",
  ]),
);
t(
  "run_group expands all to every group, and rejects a group it does not have",
  () => {
    const cfg = { groups: { a: ["x"], b: ["y", "z"] } };
    assert.deepStrictEqual(runGroup.stepsFor(cfg, "all"), ["x", "y", "z"]);
    assert.deepStrictEqual(runGroup.stepsFor(cfg, "b"), ["y", "z"]);
    assert.throws(() => runGroup.stepsFor(cfg, "nope"), /no group named nope/);
  },
);
t("run_group runs each step and stops at the first failure", () => {
  const log = console.log;
  console.log = () => {};
  const cfg = { groups: { a: ["one", "two"] } };
  /** @type {string[]} */
  const ran = [];
  assert.strictEqual(
    runGroup.main("a", {
      cfg,
      run: (step) => {
        ran.push(step);
        return 0;
      },
    }),
    0,
  );
  assert.deepStrictEqual(ran, ["one", "two"]);
  /** @type {string[]} */
  const stopped = [];
  assert.strictEqual(
    runGroup.main("a", {
      cfg,
      run: (step) => {
        stopped.push(step);
        return step === "one" ? 3 : 0;
      },
    }),
    3,
  );
  assert.deepStrictEqual(stopped, ["one"]);
  console.log = log;
});
t("run_group runs one group as a script", () => {
  const r = runScript("run_group.js", ["js"]);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /== lint/);
});
t("run_group runs every group as a script when given no argument", () => {
  const r = runScript("run_group.js", []);
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /all checks passed/);
});

t("changed_groups runs nothing for a file another workflow owns", () => {
  assert.deepStrictEqual(
    changed.groupsFor(["android/java/a.java", "rust/src/lib.rs"]),
    [],
  );
  assert.deepStrictEqual(changed.groupsFor(["Dockerfile"]), []);
});
t(
  "changed_groups runs every group when the machinery changed, or the file is new",
  () => {
    assert.deepStrictEqual(
      changed.groupsFor([".github/workflows/code-checks.yml"]),
      changed.GROUPS,
    );
    assert.deepStrictEqual(
      changed.groupsFor(["tools/run_group.js"]),
      changed.GROUPS,
    );
    assert.deepStrictEqual(
      changed.groupsFor(["a-file-nobody-knows"]),
      changed.GROUPS,
    );
    assert.deepStrictEqual(changed.groupsFor([]), changed.GROUPS);
  },
);
t(
  "changed_groups keeps the groups a file touches, and always the secret scan",
  () => {
    assert.deepStrictEqual(changed.groupsFor(["README.md"]), [
      "web",
      "secrets",
    ]);
    assert.deepStrictEqual(changed.groupsFor(["package.json"]), [
      "js",
      "secrets",
    ]);
    assert.deepStrictEqual(changed.groupsFor(["site/app.js"]), [
      "js",
      "web",
      "secrets",
    ]);
    assert.deepStrictEqual(
      changed.groupsFor(["tests_py/test_check_titles.py"]),
      ["python", "secrets"],
    );
    assert.deepStrictEqual(changed.groupsFor(["tools/unit_tests.js"]), [
      "js",
      "python",
      "secrets",
    ]);
  },
);
t("run_group fails when a step cannot run at all", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "run_group.js"), "yaml"],
    { env: Object.assign({}, process.env, { PATH: "" }), encoding: "utf8" },
  );
  assert.strictEqual(r.status, 1);
});

t("changed_groups says plainly when it will run nothing", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "changed_groups.js")],
    { input: "rust/src/lib.rs\n", encoding: "utf8" },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stderr, /running nothing/);
  assert.match(r.stdout, /secrets=false/);
});

t("changed_groups prints one line per group for the workflow", () =>
  assert.strictEqual(
    changed.lines(["js"]),
    "js=true\nweb=false\npython=false\nyaml=false\nsecrets=false",
  ),
);
t("changed_groups runs as a script on stdin", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "changed_groups.js")],
    { input: "README.md\n", encoding: "utf8" },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /web=true/);
  assert.match(r.stderr, /1 changed file\(s\), running web, secrets/);
});

// --- tools/bootstrap.js: the fetch of gitleaks, lychee and the Python tools ---
/** @param {string} member */
const fakeTool = (member) => ({
  name: "fake",
  version: "1.0.0",
  url: "https://example.invalid/fake.tgz",
  sha256: boot.sha256(Buffer.from("payload")),
  member: member,
});

/** @param {string[]} log */
function fakeRun(log) {
  return (/** @type {string} */ cmd, /** @type {string[]} */ args) => {
    log.push([cmd, ...args].join(" "));
    if (cmd === "tar") {
      const i = args.indexOf("-C");
      const member = args[args.length - 1];
      const file = path.join(args[i + 1], member);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, "binary");
    }
    if (cmd === "python3")
      fs.mkdirSync(args[args.length - 1], { recursive: true });
    if (path.basename(cmd) === "pip")
      fs.mkdirSync(path.dirname(cmd), { recursive: true });
  };
}

/** @param {string} dir */
function tmpOpts(dir) {
  return {
    root: dir,
    tools: path.join(dir, ".tools"),
    bin: path.join(dir, ".tools", "bin"),
    platform: "linux",
    arch: "x64",
    say: () => {},
  };
}

t("bootstrap sha256 matches the known digest", () =>
  assert.strictEqual(
    boot.sha256(Buffer.alloc(0)),
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  ),
);

t(
  "bootstrap get reads a body, follows a redirect and rejects a bad status",
  async () => {
    const server = httpServer.createServer((req, res) => {
      if (req.url === "/redirect") {
        res.writeHead(302, { location: "/body" });
        return res.end();
      }
      if (req.url === "/body") return res.end("hello");
      res.writeHead(404);
      res.end("no");
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
    const port = /** @type {any} */ (server.address()).port;
    try {
      assert.strictEqual(
        (await boot.get("http://127.0.0.1:" + port + "/body")).toString(),
        "hello",
      );
      assert.strictEqual(
        (await boot.get("http://127.0.0.1:" + port + "/redirect")).toString(),
        "hello",
      );
      await assert.rejects(
        boot.get("http://127.0.0.1:" + port + "/missing"),
        /404/,
      );
    } finally {
      server.closeAllConnections();
      server.close();
    }
    await assert.rejects(boot.get("http://127.0.0.1:1/none"), /./);
    await assert.rejects(boot.get("https://127.0.0.1:1/none"), /./);
  },
);

t("bootstrap fetches a pinned binary once", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-b-"));
  /** @type {string[]} */
  const log = [];
  const o = Object.assign(tmpOpts(dir), {
    get: () => Promise.resolve(Buffer.from("payload")),
    run: fakeRun(log),
  });
  await boot.ensureBinary(fakeTool("pkg/bin"), o);
  assert.ok(fs.existsSync(path.join(o.bin, "fake")));
  assert.ok(log[0].startsWith("tar xzf "));
  const before = log.length;
  await boot.ensureBinary(fakeTool("pkg/bin"), o);
  assert.strictEqual(log.length, before);
});

t("bootstrap refuses a wrong checksum and a foreign platform", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-b-"));
  const o = Object.assign(tmpOpts(dir), {
    get: () => Promise.resolve(Buffer.from("tampered")),
    run: fakeRun([]),
  });
  await assert.rejects(boot.ensureBinary(fakeTool("pkg/bin"), o), /checksum/);
  const other = Object.assign(tmpOpts(dir), { platform: "darwin" });
  await assert.rejects(
    boot.ensureBinary(fakeTool("pkg/bin"), other),
    /linux-x64/,
  );
});

t(
  "bootstrap main prepares everything, and the cli reports a failure",
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-b-"));
    /** @type {string[]} */
    const log = [];
    fs.mkdirSync(path.join(dir, ".tools", "bin"), { recursive: true });
    for (const tool of boot.BINARIES)
      fs.writeFileSync(path.join(dir, ".tools", "bin", tool.name), "");
    await boot.main(Object.assign(tmpOpts(dir), { run: fakeRun(log) }));
    // every pinned binary is already there, so nothing was fetched again
    assert.deepStrictEqual(log, []);
    const oldCode = process.exitCode;
    const oldError = console.error;
    console.error = () => {};
    const blocker = path.join(dir, "blocker");
    fs.writeFileSync(blocker, "not a directory");
    try {
      await boot.cli(["--quiet"], {
        root: dir,
        tools: path.join(dir, "nope"),
        bin: path.join(blocker, "bin"),
        run: fakeRun([]),
      });
      assert.strictEqual(process.exitCode, 1);
      await boot.cli([], {
        root: dir,
        tools: dir,
        bin: path.join(blocker, "b2"),
      });
      assert.strictEqual(process.exitCode, 1);
    } finally {
      console.error = oldError;
      process.exitCode = oldCode;
    }
  },
);

t("bootstrap runs as a script", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-b-"));
  fs.mkdirSync(path.join(dir, ".tools", "bin"), { recursive: true });
  for (const tool of boot.BINARIES)
    fs.writeFileSync(path.join(dir, ".tools", "bin", tool.name), "");
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "bootstrap.js"), "--quiet"],
    {
      env: Object.assign({}, process.env, { CETAKAN_TOOLS_ROOT: dir }),
      encoding: "utf8",
    },
  );
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, "");
});

// --- tools/build_site.js: the README rendered into the published page ---
t("build_site renders Markdown and injects it at the marker", () => {
  assert.match(buildSite.render("**bold**"), /<strong>bold<\/strong>/);
  const page = buildSite.inject("<p>" + buildSite.MARK + "</p>", "# Hi");
  assert.match(page, /<h1[^>]*>Hi<\/h1>/);
  assert.throws(() => buildSite.inject("<p>no marker</p>", "# Hi"), /marker/);
});

t("build_site copies the site and renders the README into it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-s-"));
  const src = path.join(dir, "site"),
    out = path.join(dir, "_site");
  fs.mkdirSync(src);
  fs.writeFileSync(
    path.join(src, "index.html"),
    "<body>" + buildSite.MARK + "</body>",
  );
  fs.writeFileSync(path.join(src, "app.js"), "// app");
  const page = buildSite.build(src, out, "# Title");
  assert.match(fs.readFileSync(page, "utf8"), /<h1[^>]*>Title<\/h1>/);
  assert.ok(fs.existsSync(path.join(out, "app.js")));
});

t("build_site runs as a script", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "build_site.js")],
    {
      encoding: "utf8",
    },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /built _site/);
});

// --- site/app.js: the server section on the demo page ---
t(
  "serverUrl reads ?server=, falls back to the default and drops slashes",
  () => {
    assert.strictEqual(app.serverUrl(""), "http://localhost:8080");
    assert.strictEqual(
      app.serverUrl("?server=http://127.0.0.1:9000/"),
      "http://127.0.0.1:9000",
    );
  },
);

t(
  "probe tells the server example apart from anything else on the port",
  async () => {
    /** @param {any} r */
    const answer = (r) => () => Promise.resolve(r);
    /** @param {string | null} name */
    const named = (name) =>
      answer({ ok: true, status: 200, json: () => Promise.resolve({ name }) });
    assert.deepStrictEqual(await app.probe("http://x", named("cetakan")), {
      state: "up",
      status: 200,
    });
    assert.deepStrictEqual(
      await app.probe("http://x", named("something-else")),
      {
        state: "other",
        status: 200,
      },
    );
    assert.deepStrictEqual(await app.probe("http://x", named(null)), {
      state: "other",
      status: 200,
    });
    const notJson = answer({
      ok: true,
      status: 200,
      json: () => Promise.reject(new Error("not json")),
    });
    assert.deepStrictEqual(await app.probe("http://x", notJson), {
      state: "other",
      status: 200,
    });
    const notFound = answer({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
    });
    assert.deepStrictEqual(await app.probe("http://x", notFound), {
      state: "wrong",
      status: 404,
    });
    assert.deepStrictEqual(
      await app.probe("http://x", () => Promise.reject(new Error("refused"))),
      { state: "nothing", status: 0 },
    );
  },
);

t("describe says what happened in words a person can act on", () => {
  assert.match(
    app.describe("http://a", { state: "up", status: 200 }),
    /answered \/health/,
  );
  assert.match(
    app.describe("http://a", { state: "other", status: 200 }),
    /not the server example/,
  );
  assert.match(
    app.describe("http://a", { state: "wrong", status: 500 }),
    /500/,
  );
  assert.match(
    app.describe("http://a", { state: "nothing", status: 0 }),
    /No server answered/,
  );
});

/** @param {{ status?: boolean, form?: boolean, input?: boolean }} which */
function fakePage(which) {
  /** @type {Record<string, any>} */
  const nodes = {};
  /** @type {Record<string, (event: any) => void>} */
  const listeners = {};
  if (which.status !== false) nodes["server-state"] = { textContent: "" };
  if (which.form !== false)
    nodes["server-form"] = {
      addEventListener: (/** @type {string} */ type, /** @type {any} */ fn) => {
        listeners[type] = fn;
      },
    };
  if (which.input !== false) nodes["server-url"] = { value: "" };
  return {
    doc: { getElementById: (/** @type {string} */ id) => nodes[id] || null },
    nodes,
    listeners,
  };
}

t(
  "init asks the server, then asks again where the address points",
  async () => {
    const page = fakePage({});
    /** @type {string[]} */
    const asked = [];
    const doFetch = (/** @type {string} */ url) => {
      asked.push(url);
      return Promise.resolve(
        /** @type {any} */ ({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ name: "cetakan" }),
        }),
      );
    };
    app.init(
      /** @type {any} */ (page.doc),
      /** @type {any} */ ({ search: "" }),
      doFetch,
    );
    assert.strictEqual(page.nodes["server-url"].value, "http://localhost:8080");
    await new Promise((r) => setTimeout(r, 0));
    assert.match(page.nodes["server-state"].textContent, /answered \/health/);
    page.nodes["server-url"].value = "http://127.0.0.1:9000/";
    page.listeners.submit({ preventDefault: () => {} });
    await new Promise((r) => setTimeout(r, 0));
    assert.deepStrictEqual(asked, [
      "http://localhost:8080/health",
      "http://127.0.0.1:9000/health",
    ]);
  },
);

t("init leaves the page alone when the server section is not there", () => {
  for (const which of [{ status: false }, { form: false }, { input: false }]) {
    const page = fakePage(which);
    app.init(
      /** @type {any} */ (page.doc),
      /** @type {any} */ ({ search: "" }),
      () => Promise.reject(new Error("never called")),
    );
  }
});

// --- server/: the handler, and the process that listens ---
/**
 * @param {(req: any, res: any) => void} handler
 * @param {string} method
 * @param {string | undefined} url
 */
function call(handler, method, url) {
  return new Promise((resolve) => {
    const res = {
      status: 0,
      headers: /** @type {Record<string, string>} */ ({}),
      writeHead(
        /** @type {number} */ status,
        /** @type {Record<string, string>} */ headers,
      ) {
        this.status = status;
        this.headers = headers;
        return this;
      },
      end(/** @type {string | undefined} */ text) {
        resolve({
          status: this.status,
          headers: this.headers,
          body: text ? JSON.parse(text) : null,
        });
      },
    };
    handler({ method, url }, res);
  });
}

t("the server answers /health with CORS headers", async () => {
  const handler = serverApp.createHandler(Date.now() - 5000);
  const r = await call(handler, "GET", "/health");
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers["access-control-allow-origin"], "*");
  assert.strictEqual(r.body.status, "ok");
  assert.strictEqual(r.body.name, "cetakan");
  assert.ok(r.body.uptime_seconds >= 5);
});

t("the server greets with a name and without one", async () => {
  const handler = serverApp.createHandler(Date.now());
  assert.strictEqual(
    (await call(handler, "GET", "/hello?name=Ani")).body.message,
    "Hello, Ani.",
  );
  assert.strictEqual(
    (await call(handler, "GET", "/hello")).body.message,
    "Hello.",
  );
});

t(
  "the server allows a preflight and refuses other methods and paths",
  async () => {
    const handler = serverApp.createHandler(Date.now());
    const preflight = await call(handler, "OPTIONS", "/health");
    assert.strictEqual(preflight.status, 204);
    assert.strictEqual(preflight.body, null);
    assert.strictEqual((await call(handler, "POST", "/health")).status, 405);
    assert.strictEqual((await call(handler, "GET", "/nope")).status, 404);
    assert.strictEqual((await call(handler, "GET", undefined)).status, 404);
  },
);

t("server/main.js port reads PORT, and defaults to 8080", () => {
  assert.strictEqual(serverMain.port({}), 8080);
  assert.strictEqual(serverMain.port({ PORT: "" }), 8080);
  assert.strictEqual(serverMain.port({ PORT: "9000" }), 9000);
});

t("server/main.js port stops on a PORT that is not a port", () => {
  // The fallback this replaced was `env.PORT || 8080`, which invented a port. A bad value now
  // says so instead of listening on NaN.
  for (const bad of ["abc", "-1", "70000"])
    assert.throws(() => serverMain.port({ PORT: bad }), /PORT is not a port/);
});

/** @returns {Promise<number>} a port nothing is using right now */
function freePort() {
  return new Promise((resolve) => {
    const probe = httpServer.createServer();
    probe.listen(0, "127.0.0.1", () => {
      const port = /** @type {any} */ (probe.address()).port;
      probe.close(() => resolve(port));
    });
  });
}

/** @param {() => boolean} done */
async function waitFor(done) {
  for (let i = 0; i < 100; i++) {
    if (done()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("gave up waiting");
}

/** @param {string} url */
function getJson(url) {
  return new Promise((resolve) => {
    httpServer.get(url, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () =>
        resolve({ status: Number(res.statusCode), body: JSON.parse(body) }),
      );
    });
  });
}

t("server/main.js listens, answers /health and stops on a signal", async () => {
  const port = await freePort();
  for (const signal of /** @type {NodeJS.Signals[]} */ ([
    "SIGTERM",
    "SIGINT",
  ])) {
    const child = spawn(
      process.execPath,
      [path.join(__dirname, "..", "server", "main.js")],
      { env: Object.assign({}, process.env, { PORT: String(port) }) },
    );
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    await waitFor(() => out.includes("listening on port " + port));
    const health = await getJson("http://127.0.0.1:" + port + "/health");
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.body.status, "ok");
    child.kill(signal);
    const code = await new Promise((resolve) => child.on("exit", resolve));
    assert.strictEqual(code, 0);
    assert.match(out, new RegExp("stopping on " + signal));
  }
});

// --- tools/scheduled_job.js: the work the cron runs ---
t("scheduled_job reports what is in site/", () => {
  const text = job.report();
  assert.match(text, /## Scheduled job/);
  assert.match(text, /Files in site\/: \d+ \(\d+ bytes\)/);
});

t(
  "scheduled_job prints, and writes the run page when the env says where",
  () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-j-"));
    const summary = path.join(dir, "summary.md");
    /** @type {string[]} */
    const said = [];
    assert.strictEqual(
      job.main({}, (s) => said.push(s)),
      0,
    );
    assert.strictEqual(said.length, 1);
    assert.strictEqual(fs.existsSync(summary), false);
    job.main({ GITHUB_STEP_SUMMARY: summary }, (s) => said.push(s));
    assert.match(fs.readFileSync(summary, "utf8"), /## Scheduled job/);
  },
);

t("scheduled_job runs as a script", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-j-"));
  const summary = path.join(dir, "summary.md");
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "scheduled_job.js")],
    {
      env: Object.assign({}, process.env, { GITHUB_STEP_SUMMARY: summary }),
      encoding: "utf8",
    },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /## Scheduled job/);
  assert.match(fs.readFileSync(summary, "utf8"), /## Scheduled job/);
});

// --- tools/a11y_check.js and tools/a11y_browser.js: the accessibility check ---
t(
  "a11y_browser reads the DevTools address out of what the browser prints",
  () => {
    /** @type {string[]} */
    const got = [];
    a11yBrowser.devtoolsUrl(
      "noise\nDevTools listening on ws://127.0.0.1:9222/devtools/browser/abc\n",
      (u) => got.push(u),
    );
    assert.deepStrictEqual(got, ["ws://127.0.0.1:9222/devtools/browser/abc"]);
    a11yBrowser.devtoolsUrl("nothing to read here", (u) => got.push(u));
    assert.strictEqual(got.length, 1);
  },
);

t(
  "a11y_browser.auditOne answers with violations, or with why it could not",
  async () => {
    const clean = await a11yBrowser.auditOne({
      rel: "index.html",
      axe: async () => [
        { id: "region", impact: "moderate", nodes: [], help: "Use landmarks" },
      ],
      send: async () => ({}),
      navigate: async () => {},
      axeSource: "",
    });
    assert.deepStrictEqual(clean, {
      file: "site/index.html",
      violations: [
        { id: "region", impact: "moderate", nodes: [], help: "Use landmarks" },
      ],
      error: null,
    });
    const broke = await a11yBrowser.auditOne({
      rel: "index.html",
      base: "_site",
      axe: async () => {
        throw new Error("axe answered with nothing");
      },
      send: async () => ({}),
      navigate: async () => {},
      axeSource: "",
    });
    assert.deepStrictEqual(broke, {
      file: "_site/index.html",
      violations: [],
      error: "axe answered with nothing",
    });
  },
);

t(
  "a11y_browser.pageCdp puts the page's own session on every message",
  async () => {
    /** @type {any[]} */
    const sent = [];
    const cdp = a11yBrowser.pageCdp(
      async (
        /** @type {string} */ m,
        /** @type {Object|undefined} */ p,
        /** @type {string|undefined} */ s,
      ) => sent.push([m, p, s]),
      "session-1",
      async () => {},
    );
    await cdp.send("Runtime.evaluate", { expression: "1" });
    await cdp.navigate();
    assert.deepStrictEqual(sent, [
      ["Runtime.evaluate", { expression: "1" }, "session-1"],
    ]);
  },
);

t(
  "a11y_browser.cleanup removes the profile and swallows a removal that fails",
  () => {
    /** @type {any[]} */
    const calls = [];
    a11yBrowser.cleanup(
      "/tmp/x",
      (/** @type {string} */ d, /** @type {any} */ o) =>
        calls.push([d, o.recursive, o.force]),
    );
    assert.deepStrictEqual(calls, [["/tmp/x", true, true]]);
    a11yBrowser.cleanup("/tmp/x", () => {
      throw new Error("still writing");
    });
  },
);

t(
  "a11y_check.main turns violations into findings and page errors into one error",
  async () => {
    const ok = await a11y.main({
      root: "/nowhere",
      pages: ["index.html"],
      audit: async () => [
        {
          file: "_site/index.html",
          error: null,
          violations: [
            {
              id: "region",
              impact: "moderate",
              nodes: [1, 2],
              help: "Use landmarks",
            },
          ],
        },
      ],
    });
    assert.deepStrictEqual(ok, {
      pages: 1,
      findings: [
        {
          file: "_site/index.html",
          rule: "region",
          impact: "moderate",
          nodes: 2,
          help: "Use landmarks",
        },
      ],
      error: null,
    });
    const broken = await a11y.main({
      root: "/nowhere",
      pages: ["index.html", "other.html"],
      audit: async () => [
        {
          file: "_site/index.html",
          error: "chrome would not start",
          violations: [],
        },
        {
          file: "_site/other.html",
          error: "axe answered with nothing",
          violations: [],
        },
      ],
    });
    assert.strictEqual(broken.pages, 2);
    assert.deepStrictEqual(broken.findings, []);
    assert.match(
      String(broken.error),
      /chrome would not start; _site\/other\.html/,
    );
    const none = await a11y.main({
      root: "/nowhere",
      pages: [],
      audit: async () => [],
    });
    assert.strictEqual(none.pages, 0);
    assert.match(String(none.error), /found no page/);
  },
);

t("a11y_check.report prints the findings and sets the code", () => {
  const old = console.log;
  /** @type {string[]} */
  const said = [];
  console.log = (/** @type {string} */ s) => said.push(s);
  try {
    assert.strictEqual(a11y.report({ pages: 1, findings: [], error: null }), 0);
    assert.strictEqual(
      a11y.report({
        pages: 1,
        error: null,
        findings: [
          {
            file: "_site/index.html",
            rule: "region",
            impact: "moderate",
            nodes: 11,
            help: "Use landmarks",
          },
        ],
      }),
      1,
    );
    assert.strictEqual(
      a11y.report({ pages: 0, findings: [], error: "no page" }),
      1,
    );
  } finally {
    console.log = old;
  }
  assert.ok(
    said.some((s) => /1 accessibility violation across 1 pages/.test(s)),
  );
  assert.ok(said.some((s) => /_site\/index\.html: region/.test(s)));
});

t(
  "a11y_check.main reads this repository's own page list when none is given",
  async () => {
    const r = await a11y.main({
      audit: async (pages) =>
        pages.map((p) => ({
          file: a11y.BASE + "/" + p,
          violations: [],
          error: null,
        })),
    });
    assert.strictEqual(r.pages, 1);
    assert.deepStrictEqual(r.findings, []);
    assert.strictEqual(r.error, null);
  },
);

t(
  "a11y_check.pagesUnder builds _site and finds the page; no site, no page",
  () => {
    assert.deepStrictEqual(a11y.pagesUnder(path.join(__dirname, "..")), [
      "index.html",
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-a-"));
    assert.deepStrictEqual(a11y.pagesUnder(dir), []);
  },
);

t("a11y_check.cli and entry report through the exit code", async () => {
  const oldCode = process.exitCode;
  const old = console.log;
  console.log = () => {};
  try {
    const pass = await a11y.cli({
      root: "/nowhere",
      pages: ["index.html"],
      audit: async () => [
        { file: "_site/index.html", error: null, violations: [] },
      ],
    });
    assert.strictEqual(pass, 0);
    assert.strictEqual(process.exitCode, oldCode);
    const fail = await a11y.cli({
      root: "/nowhere",
      pages: ["index.html"],
      audit: async () => [
        {
          file: "_site/index.html",
          error: null,
          violations: [
            { id: "region", impact: "moderate", nodes: [1], help: "h" },
          ],
        },
      ],
    });
    assert.strictEqual(fail, 1);
    assert.strictEqual(process.exitCode, 1);
    /** @type {string[][]} */
    const seen = [];
    await a11y.entry(["--page", "index.html"], {
      root: "/nowhere",
      audit: async (/** @type {string[]} */ pages) => {
        seen.push(pages);
        return [];
      },
    });
    await a11y.entry([], {
      root: "/nowhere",
      pages: ["index.html"],
      audit: async (/** @type {string[]} */ pages) => {
        seen.push(pages);
        return [];
      },
    });
    assert.deepStrictEqual(seen, [["index.html"], ["index.html"]]);
  } finally {
    console.log = old;
    process.exitCode = oldCode;
  }
});

// --- tools/check_common.js: the walk every file-reading check shares ---
t(
  "check_common.walk lists files under a root, in order, skipping what it is told to",
  () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-w-"));
    fs.mkdirSync(path.join(dir, "b", "deeper"), { recursive: true });
    fs.mkdirSync(path.join(dir, "skipme"), { recursive: true });
    fs.writeFileSync(path.join(dir, "a.txt"), "");
    fs.writeFileSync(path.join(dir, "b", "c.txt"), "");
    fs.writeFileSync(path.join(dir, "b", "deeper", "d.txt"), "");
    fs.writeFileSync(path.join(dir, "skipme", "e.txt"), "");
    fs.writeFileSync(path.join(dir, "skipme", "f.md"), "");
    const found = common.walk(dir, {
      skip: new Set(["skipme"]),
      accept: (name) => name.endsWith(".txt"),
    });
    assert.deepStrictEqual(found, ["a.txt", "b/c.txt", "b/deeper/d.txt"]);
  },
);

t(
  "a11y_browser.axeInPage answers with the violations axe found, or throws",
  async () => {
    const got = await a11yBrowser.axeInPage(
      {
        navigate: async () => {},
        send: async () => ({
          result: {
            result: {
              value: {
                violations: [
                  { id: "region", impact: "moderate", nodes: [], help: "h" },
                ],
              },
            },
          },
        }),
      },
      "var axe = {};",
    );
    assert.deepStrictEqual(got, [
      { id: "region", impact: "moderate", nodes: [], help: "h" },
    ]);
    await assert.rejects(
      () =>
        a11yBrowser.axeInPage(
          { navigate: async () => {}, send: async () => ({}) },
          "",
        ),
      /axe answered with nothing/,
    );
  },
);

// --- tools/mutation_check.js: the check that asks whether the tests would notice ---
t(
  "mutation_check reads the list, and refuses an entry that does not apply exactly once",
  () => {
    assert.strictEqual(mutation.mutants(path.join(__dirname, "..")).length, 3);
    // with no root it reads this repository's own list
    assert.strictEqual(mutation.mutants().length, 3);
    const m = { find: "a", replace: "b", file: "f", group: "g", why: "w" };
    assert.deepStrictEqual(mutation.apply("xax", m), { ok: true, text: "xbx" });
    assert.deepStrictEqual(mutation.apply("xx", m), {
      ok: false,
      why: "its text is not in the file",
    });
    assert.deepStrictEqual(mutation.apply("xaxa", m), {
      ok: false,
      why: "its text is in the file more than once",
    });
    assert.strictEqual(mutation.lineOf("one\ntwo", "two"), 2);
    assert.strictEqual(mutation.lineOf("one", "missing"), 0);
  },
);

t(
  "mutation_check.plant puts the source back, whether the fault was caught or not",
  () => {
    /** @type {Record<string, string>} */
    const files = { "/r/tools/x.js": "keep this\n" };
    const o = {
      root: "/r",
      read: (/** @type {string} */ f) => files[f],
      write: (/** @type {string} */ f, /** @type {string} */ t) => {
        files[f] = t;
      },
    };
    const m = {
      file: "tools/x.js",
      find: "keep",
      replace: "drop",
      group: "g",
      why: "w",
    };
    const caught = mutation.plant(m, Object.assign({ runCheck: () => 1 }, o));
    assert.deepStrictEqual(caught, {
      file: "tools/x.js",
      line: 1,
      killed: true,
      stale: false,
      why: "",
    });
    assert.strictEqual(files["/r/tools/x.js"], "keep this\n");
    const survivor = mutation.plant(m, Object.assign({ runCheck: () => 0 }, o));
    assert.strictEqual(survivor.killed, false);
    assert.match(survivor.why, /tests passed against the planted fault/);
    assert.strictEqual(files["/r/tools/x.js"], "keep this\n");
    const stale = mutation.plant(
      Object.assign({}, m, { find: "gone" }),
      Object.assign({ runCheck: () => 1 }, o),
    );
    assert.strictEqual(stale.stale, true);
    assert.strictEqual(stale.line, 0);
  },
);

/**
 * A throwaway root for the mutation tests: one file to plant a fault in, and one test file for the
 * runner to find.
 * @param {string} [tests] what the test file says
 * @returns {string}
 */
function mutationRoot(tests) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-m-"));
  fs.mkdirSync(path.join(dir, "tools"), { recursive: true });
  fs.writeFileSync(path.join(dir, "tools", "a.js"), "const a = 1;\n");
  fs.writeFileSync(
    path.join(dir, "tools", "unit_tests.js"),
    tests || 'require("node:test")("the one test", () => {});\n',
  );
  return dir;
}

t("mutation_check runs the tests a fault names in their own process", () => {
  const dir = mutationRoot();
  assert.strictEqual(mutation.runGroup(dir, "the one test"), 0);
  fs.writeFileSync(
    path.join(dir, "tools", "unit_tests.js"),
    'require("node:test")("the one test", () => { throw new Error("no"); });\n',
  );
  assert.notStrictEqual(mutation.runGroup(dir, "the one test"), 0);
});

t(
  "mutation_check.main plants every entry and names the ones nothing caught",
  () => {
    const dir = mutationRoot('require("node:test")("caught", () => {});\n');
    /** @type {any[]} */
    const groups = [];
    const clean = mutation.main({
      root: dir,
      list: [
        {
          file: "tools/a.js",
          find: "const a = 1;",
          replace: "const a = 2;",
          group: "caught",
          why: "w",
        },
      ],
      runCheck: (/** @type {string} */ g) => {
        groups.push(g);
        return 1;
      },
    });
    assert.deepStrictEqual(clean, { count: 1, findings: [], error: null });
    assert.deepStrictEqual(groups, ["caught"]);
    assert.strictEqual(
      fs.readFileSync(path.join(dir, "tools", "a.js"), "utf8"),
      "const a = 1;\n",
    );
    const survivor = mutation.main({
      root: dir,
      list: [
        {
          file: "tools/a.js",
          find: "const a = 1;",
          replace: "const a = 2;",
          group: "caught",
          why: "w",
        },
        {
          file: "tools/a.js",
          find: "not here",
          replace: "x",
          group: "caught",
          why: "w",
        },
      ],
      runCheck: () => 0,
    });
    assert.strictEqual(survivor.count, 2);
    assert.strictEqual(survivor.findings.length, 2);
    assert.match(survivor.findings[1].why, /no longer applies/);
    const none = mutation.main({ root: dir, list: [] });
    assert.strictEqual(none.count, 0);
    assert.match(String(none.error), /no fault to plant/);
  },
);

t(
  "mutation_check.main falls back to this repository's own reader and runner",
  () => {
    const dir = mutationRoot(
      'require("node:test")("nothing here", () => {});\n',
    );
    const r = mutation.main({
      root: dir,
      list: [
        {
          file: "tools/a.js",
          find: "const a = 1;",
          replace: "const a = 2;",
          group: "a test that does not exist",
          why: "w",
        },
      ],
    });
    // a pattern that matches no test caught nothing, so the fault survived
    assert.strictEqual(r.findings.length, 1);
    assert.strictEqual(
      fs.readFileSync(path.join(dir, "tools", "a.js"), "utf8"),
      "const a = 1;\n",
    );
  },
);

t("mutation_check.report prints the survivors and sets the code", () => {
  const old = console.log;
  /** @type {string[]} */
  const said = [];
  console.log = (/** @type {string} */ s) => said.push(s);
  try {
    assert.strictEqual(
      mutation.report({ count: 2, findings: [], error: null }),
      0,
    );
    assert.strictEqual(
      mutation.report({
        count: 2,
        findings: [{ file: "tools/a.js", line: 3, why: "its tests passed" }],
        error: null,
      }),
      1,
    );
    assert.strictEqual(
      mutation.report({ count: 0, findings: [], error: "no fault" }),
      1,
    );
  } finally {
    console.log = old;
  }
  assert.ok(said.some((s) => /tools\/a\.js:3: its tests passed/.test(s)));
  assert.ok(said.some((s) => /1 of 2 planted faults were caught/.test(s)));
});

t("mutation_check.listMode says whether every entry still applies", () => {
  const dir = mutationRoot();
  /** @param {string} find */
  const list = (find) =>
    JSON.stringify({
      mutants: [
        { file: "tools/a.js", find, replace: "x", group: "g", why: "w" },
      ],
    });
  const old = console.log;
  /** @type {string[]} */
  const said = [];
  console.log = (/** @type {string} */ s) => said.push(s);
  try {
    fs.writeFileSync(path.join(dir, "tools", "mutants.json"), list("const a"));
    assert.strictEqual(mutation.listMode({ root: dir }), 0);
    fs.writeFileSync(path.join(dir, "tools", "mutants.json"), list("const b"));
    assert.strictEqual(mutation.listMode({ root: dir }), 1);
    assert.strictEqual(mutation.entry(["--list"], { root: dir }), 1);
    // with no list handed in, main reads the one in the root
    const fromFile = mutation.main({ root: dir, runCheck: () => 1 });
    assert.strictEqual(fromFile.count, 1);
    assert.strictEqual(fromFile.findings.length, 1);
    const oldCode = process.exitCode;
    try {
      // an empty list is a finding, and the entry sets the exit code for it
      assert.strictEqual(mutation.entry([], { root: dir, list: [] }), 1);
    } finally {
      process.exitCode = oldCode;
    }
  } finally {
    console.log = old;
  }
  assert.ok(said.some((s) => /^ok {4}tools\/a\.js:1 w$/.test(s)));
  assert.ok(said.some((s) => /^stale tools\/a\.js:0 w/.test(s)));
});

t("mutation_check.cli reports through the exit code", () => {
  const oldCode = process.exitCode;
  const old = console.log;
  console.log = () => {};
  try {
    const code = mutation.cli({ list: [] });
    assert.strictEqual(code, 1);
    assert.strictEqual(process.exitCode, 1);
  } finally {
    console.log = old;
    process.exitCode = oldCode;
  }
});

t("mutation_check runs as a script", () => {
  const r = spawnSync(
    process.execPath,
    [path.join(__dirname, "mutation_check.js"), "--list"],
    { encoding: "utf8" },
  );
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /^ok {4}tools\//m);
});
