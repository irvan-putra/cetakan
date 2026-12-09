#!/usr/bin/env node
// Unit tests for the site script and the tools, no browser. Run: npm run unit
// Uses node:test. Under `npm run coverage` (c8) every line, branch and function must be hit.
const assert = require("assert"),
  httpServer = require("http"),
  fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { spawnSync } = require("child_process"),
  boot = require("./bootstrap.js"),
  buildSite = require("./build_site.js"),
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
    venv: path.join(dir, ".tools", "venv"),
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

t("bootstrap installs the Python tools once", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cetakan-b-"));
  /** @type {string[]} */
  const log = [];
  const o = Object.assign(tmpOpts(dir), { run: fakeRun(log) });
  boot.ensurePython(o);
  assert.ok(fs.existsSync(path.join(o.venv, ".ready")));
  assert.ok(log.some((c) => c.includes("venv")));
  const before = log.length;
  boot.ensurePython(o);
  assert.strictEqual(log.length, before);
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
    assert.ok(fs.existsSync(path.join(dir, ".tools", "venv", ".ready")));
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
        venv: path.join(dir, "v"),
        run: fakeRun([]),
      });
      assert.strictEqual(process.exitCode, 1);
      await boot.cli([], {
        root: dir,
        tools: dir,
        bin: path.join(blocker, "b2"),
        venv: dir,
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
  fs.mkdirSync(path.join(dir, ".tools", "venv"), { recursive: true });
  for (const tool of boot.BINARIES)
    fs.writeFileSync(path.join(dir, ".tools", "bin", tool.name), "");
  fs.writeFileSync(path.join(dir, ".tools", "venv", ".ready"), "");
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
