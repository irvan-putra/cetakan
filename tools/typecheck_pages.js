#!/usr/bin/env node
// Type checks the site the way a browser loads it: one TypeScript program per page, holding only
// that page and the scripts it loads, so two pages cannot see each other's globals. Plus one
// program for any script no page loads, and the tools and server program from tsconfig.json.
// A type error is printed with the page it came from in front of it. Run: npm run types
const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, ".."),
  SHIM = path.join(__dirname, "types", "browser-node-shim.d.ts"),
  WORK = path.join(ROOT, ".tools", "tsconfig");

/** @typedef {{ name: string, files: string[] }} Program */

/**
 * The scripts a page loads, from its own directory only.
 * @param {string} html
 * @returns {string[]}
 */
function scriptsOf(html) {
  /** @type {string[]} */
  const names = [];
  for (const match of html.matchAll(/<script[^>]+src="([^"]+)"/g))
    if (!/^[a-z]+:|^\//i.test(match[1])) names.push(match[1]);
  return names;
}

/**
 * @param {string} dir
 * @returns {Record<string, string[]>} page name to the scripts it loads
 */
function pages(dir) {
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const name of fs.readdirSync(dir).sort())
    if (name.endsWith(".html"))
      out[name] = scriptsOf(fs.readFileSync(path.join(dir, name), "utf8"));
  return out;
}

/**
 * @param {Record<string, string[]>} byPage
 * @param {string[]} scripts every script in the site directory
 * @param {string} dir
 * @returns {Program[]} one program per page, plus one for the scripts no page loads
 */
function programs(byPage, scripts, dir) {
  /** @type {Program[]} */
  const out = Object.entries(byPage).map(([page, loaded]) => ({
    name: page,
    files: loaded.map((s) => path.join(dir, s)),
  }));
  const loaded = new Set(Object.values(byPage).flat());
  const orphans = scripts.filter((s) => !loaded.has(s));
  if (orphans.length)
    out.push({
      name: "no page loads",
      files: orphans.map((s) => path.join(dir, s)),
    });
  return out;
}

/**
 * @param {string[]} files
 * @returns {string} one program's tsconfig
 */
function configJson(files) {
  return (
    JSON.stringify(
      {
        compilerOptions: {
          allowJs: true,
          checkJs: true,
          noEmit: true,
          strict: true,
          target: "es2022",
          module: "commonjs",
          lib: ["es2022", "dom"],
          // No node types: a page program models a browser. The two node names the site scripts
          // use come from the shim, which is why it is listed with the page's own files.
          types: [],
        },
        files: [...files, SHIM],
      },
      null,
      2,
    ) + "\n"
  );
}

/**
 * @param {string} output tsc's output
 * @param {string} name the program it came from
 * @returns {string} the same output, with the page named in front of every line
 */
function named(output, name) {
  return output
    .split("\n")
    .filter(Boolean)
    .map((line) => name + ": " + line)
    .join("\n");
}

/**
 * @param {{ root?: string, work?: string, run?: (config: string) => { status: number | null, stdout: string, stderr: string } }} [opts]
 * @returns {number} 0 when every program is clean, 1 when any has an error
 */
function main(opts) {
  const o = Object.assign(
    {
      root: ROOT,
      work: WORK,
      run: (/** @type {string} */ config) =>
        spawnSync("npx", ["tsc", "-p", config], { encoding: "utf8" }),
    },
    opts,
  );
  const dir = path.join(o.root, "site");
  const byPage = pages(dir);
  const scripts = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
  fs.mkdirSync(o.work, { recursive: true });
  /** @type {{ name: string, config: string }[]} */
  const jobs = [
    { name: "tools and server", config: path.join(o.root, "tsconfig.json") },
  ];
  for (const program of programs(byPage, scripts, dir)) {
    const config = path.join(
      o.work,
      program.name.replace(/[^a-z0-9]+/gi, "-") + ".json",
    );
    fs.writeFileSync(config, configJson(program.files));
    jobs.push({ name: program.name, config });
  }
  let failed = 0;
  for (const job of jobs) {
    const result = o.run(job.config);
    const output = (result.stdout + result.stderr).trim();
    if (output) console.log(named(output, job.name));
    if (result.status !== 0) failed++;
  }
  console.log(jobs.length + " type program(s), " + failed + " with errors");
  return failed ? 1 : 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { SHIM, scriptsOf, pages, programs, configJson, named, main };
