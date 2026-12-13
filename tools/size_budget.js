#!/usr/bin/env node
// Size budget at page level: what a phone actually downloads for each published page, raw and
// gzip, per file and as a total for the page. A page over its total fails the run; a page in the
// warn band prints a warning and passes, so growth is noticed before it is a breach.
// `--write` builds the site and writes today's numbers plus the headroom. Run: npm run size
const fs = require("fs"),
  path = require("path"),
  zlib = require("zlib"),
  buildSite = require("./build_site.js");

const ROOT = path.join(__dirname, ".."),
  SITE = path.join(ROOT, "site"),
  OUT = path.join(ROOT, "_site"),
  CONFIG = path.join(__dirname, "size_budget.json");

/** @typedef {{ raw: number, gzip: number }} Sizes */
/** @typedef {{ total: Sizes, files: Record<string, Sizes> }} PageSizes */
/** @typedef {{ headroom_pct: number, warn_pct?: number, pages: Record<string, PageSizes> }} Config */

/**
 * The files a page loads: its scripts, and its stylesheets. Same-directory references only,
 * which is all a template's flat site/ has.
 * @param {string} html the page source
 * @returns {string[]} the file names
 */
function assetsOf(html) {
  /** @type {string[]} */
  const names = [];
  const patterns = [
    /<script[^>]+src="([^"]+)"/g,
    /<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g,
  ];
  for (const pattern of patterns)
    for (const match of html.matchAll(pattern))
      if (!/^[a-z]+:|^\//i.test(match[1])) names.push(match[1]);
  return names;
}

/**
 * @param {string} dir
 * @param {string} name
 * @returns {Sizes}
 */
function sizeOf(dir, name) {
  const body = fs.readFileSync(path.join(dir, name));
  return { raw: body.length, gzip: zlib.gzipSync(body, { level: 9 }).length };
}

/**
 * @param {string} dir
 * @param {string} page
 * @returns {PageSizes}
 */
function measurePage(dir, page) {
  /** @type {Record<string, Sizes>} */
  const files = {};
  const html = fs.readFileSync(path.join(dir, page), "utf8");
  for (const name of [page, ...assetsOf(html)]) files[name] = sizeOf(dir, name);
  const total = Object.values(files).reduce(
    (sum, size) => ({ raw: sum.raw + size.raw, gzip: sum.gzip + size.gzip }),
    { raw: 0, gzip: 0 },
  );
  return { total, files };
}

/**
 * Every page in a built site, measured.
 * @param {string} dir
 * @returns {Record<string, PageSizes>}
 */
function measure(dir) {
  /** @type {Record<string, PageSizes>} */
  const pages = {};
  for (const name of fs.readdirSync(dir).sort())
    if (name.endsWith(".html")) pages[name] = measurePage(dir, name);
  return pages;
}

/**
 * @param {Record<string, PageSizes>} pages
 * @param {Config} config
 * @returns {{ problems: string[], warnings: string[] }}
 */
function check(pages, config) {
  /** @type {string[]} */
  const problems = [],
    /** @type {string[]} */
    warnings = [];
  const warn = config.warn_pct ?? 90;
  for (const [page, measured] of Object.entries(pages)) {
    const budget = config.pages[page];
    if (!budget) {
      problems.push(page + ": no budget (" + measured.total.raw + " bytes)");
      continue;
    }
    for (const kind of /** @type {const} */ (["raw", "gzip"])) {
      const used = measured.total[kind],
        allowed = budget.total[kind];
      const share = Math.round((used / allowed) * 100);
      if (used > allowed)
        problems.push(
          page + ": " + kind + " " + used + " is over its budget of " + allowed,
        );
      else if (share >= warn)
        warnings.push(page + ": " + kind + " at " + share + "% of its budget");
    }
  }
  for (const page of Object.keys(config.pages))
    if (!(page in pages)) problems.push(page + ": budgeted but not published");
  return { problems, warnings };
}

/**
 * @param {Record<string, PageSizes>} pages
 * @param {Config} config
 * @returns {Config}
 */
function write(pages, config) {
  /** @type {Record<string, PageSizes>} */
  const out = {};
  for (const [page, measured] of Object.entries(pages))
    out[page] = {
      total: {
        raw: Math.ceil(
          (measured.total.raw * (100 + config.headroom_pct)) / 100,
        ),
        gzip: Math.ceil(
          (measured.total.gzip * (100 + config.headroom_pct)) / 100,
        ),
      },
      files: measured.files,
    };
  return {
    headroom_pct: config.headroom_pct,
    warn_pct: config.warn_pct ?? 90,
    pages: out,
  };
}

/**
 * @param {Record<string, PageSizes>} pages
 * @returns {string}
 */
function report(pages) {
  const lines = [];
  for (const [page, measured] of Object.entries(pages)) {
    for (const [name, size] of Object.entries(measured.files))
      lines.push("  " + name + "  raw " + size.raw + "  gzip " + size.gzip);
    lines.push(
      page +
        "  total raw " +
        measured.total.raw +
        "  gzip " +
        measured.total.gzip,
    );
  }
  return lines.join("\n");
}

/**
 * @param {string[]} argv
 * @param {{ build?: () => void, dir?: string, configPath?: string }} [opts]
 * @returns {number}
 */
function main(argv, opts) {
  const o = Object.assign(
    {
      build: () =>
        buildSite.build(
          SITE,
          OUT,
          fs.readFileSync(path.join(ROOT, "README.md"), "utf8"),
        ),
      dir: OUT,
      configPath: CONFIG,
    },
    opts,
  );
  o.build();
  const pages = measure(o.dir);
  const config = JSON.parse(fs.readFileSync(o.configPath, "utf8"));
  console.log(report(pages));
  if (argv.includes("--write")) {
    fs.writeFileSync(
      o.configPath,
      JSON.stringify(write(pages, config), null, 2) + "\n",
    );
    console.log("size budget: wrote " + Object.keys(pages).length + " page(s)");
    return 0;
  }
  const { problems, warnings } = check(pages, config);
  for (const w of warnings) console.log("warning: " + w);
  for (const p of problems) console.log(p);
  console.log(
    problems.length +
      " size budget breaches, " +
      warnings.length +
      " warning(s)",
  );
  return problems.length ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {
  assetsOf,
  sizeOf,
  measurePage,
  measure,
  check,
  write,
  report,
  main,
};
