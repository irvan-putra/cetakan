#!/usr/bin/env node
// Unit tests for the site script and the tools, no browser. Run: npm run unit
// Uses node:test. Under `npm run coverage` (c8) every line, branch and function must be hit.
const assert = require("assert"),
  fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { spawnSync } = require("child_process"),
  { test: t } = require("node:test");

const { greeting } = require("../site/app.js");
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

const budget = require("./size_budget.js");
t("size_budget.check passes within budget", () =>
  assert.deepStrictEqual(budget.check({ a: 5 }, { files: { a: 5 } }), []),
);
t("size_budget.check flags over, unlisted and missing files", () => {
  const p = budget.check({ a: 6, b: 1 }, { files: { a: 5, c: 3 } });
  assert.strictEqual(p.length, 3);
});
t("size_budget.write adds the headroom", () =>
  assert.deepStrictEqual(
    budget.write({ a: 100 }, { headroom_pct: 5, files: {} }),
    {
      headroom_pct: 5,
      files: { a: 105 },
    },
  ),
);
t("size_budget.measure reads file sizes", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-"));
  fs.writeFileSync(path.join(d, "x.txt"), "abc");
  assert.deepStrictEqual(budget.measure(d), { "x.txt": 3 });
});
t("size_budget.main passes on the real site and rewrites on --write", () => {
  const log = console.log;
  console.log = () => {};
  const cfg = path.join(__dirname, "size_budget.json");
  const before = fs.readFileSync(cfg, "utf8");
  try {
    assert.strictEqual(budget.main([]), 0);
    assert.strictEqual(budget.main(["--write"]), 0);
    fs.writeFileSync(cfg, before.replace(/"app.js": \d+/, '"app.js": 1'));
    assert.strictEqual(budget.main([]), 1);
  } finally {
    fs.writeFileSync(cfg, before);
    console.log = log;
  }
});

t("size_budget.js run as a script exits 0 on the real site", () => {
  const r = spawnSync(process.execPath, [
    path.join(__dirname, "size_budget.js"),
  ]);
  assert.strictEqual(r.status, 0);
});
