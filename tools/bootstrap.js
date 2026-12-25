#!/usr/bin/env node
// Fetches the binaries the checks need, once, into .tools/ (gitignored). Pinned versions,
// sha256 checked. Safe to run every time: what is already there is skipped.
// The Python tools are not here: mise installs those from mise.toml, at the same versions the
// CI job gets, which is the point of pinning them in one file.
const crypto = require("crypto"),
  fs = require("fs"),
  http = require("http"),
  https = require("https"),
  path = require("path"),
  cp = require("child_process");

// CETAKAN_TOOLS_ROOT points the tools somewhere else; the tests use it to stay offline.
const ROOT = process.env.CETAKAN_TOOLS_ROOT || path.join(__dirname, "..");

const BINARIES = [
  {
    name: "gitleaks",
    version: "8.30.1",
    url: "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz",
    sha256: "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
    member: "gitleaks",
  },
  {
    name: "lychee",
    version: "0.24.2",
    url: "https://github.com/lycheeverse/lychee/releases/download/lychee-v0.24.2/lychee-x86_64-unknown-linux-musl.tar.gz",
    sha256: "73657a111819a30c47c08352896796f23d64e4eb2b3ed39b6d32149241566fc5",
    member: "lychee-x86_64-unknown-linux-musl/lychee",
  },
  {
    name: "bombadil",
    version: "0.8.1",
    url: "https://github.com/antithesishq/bombadil/releases/download/v0.8.1/bombadil-x86_64-linux",
    sha256: "5a776ff47bf7408dda3878abd13b8e7757bdf05ec3a7249fcb95b9764181023f",
    // This release publishes the binary itself rather than an archive, so there is no member to
    // extract: the body is written straight to .tools/bin.
    member: null,
  },
];

/** @param {Buffer} buf */
function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/**
 * @param {string} url
 * @returns {Promise<Buffer>}
 */
function get(url) {
  const client = new URL(url).protocol === "http:" ? http : https;
  return new Promise((resolve, reject) => {
    client
      .get(url, { headers: { "user-agent": "cetakan-bootstrap" } }, (res) => {
        const code = Number(res.statusCode);
        if (code >= 300 && code < 400 && res.headers.location)
          return resolve(get(new URL(res.headers.location, url).href));
        if (code !== 200) return reject(new Error(url + " answered " + code));
        /** @type {Buffer[]} */
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      })
      .on("error", reject);
  });
}

/**
 * @param {{ name: string, version: string, url: string, sha256: string, member: string|null }} tool
 * @param {any} o
 */
async function ensureBinary(tool, o) {
  const target = path.join(o.bin, tool.name);
  if (fs.existsSync(target))
    return o.say("have " + tool.name + " " + tool.version);
  if (o.platform !== "linux" || o.arch !== "x64")
    throw new Error(
      tool.name + " is pinned for linux-x64; put it on PATH on this platform",
    );
  const body = await o.get(tool.url);
  const got = sha256(body);
  if (got !== tool.sha256)
    throw new Error(
      tool.name + " checksum mismatch: " + got + " is not " + tool.sha256,
    );
  fs.mkdirSync(o.tools, { recursive: true });
  fs.mkdirSync(o.bin, { recursive: true });
  if (tool.member === null) {
    fs.writeFileSync(target, body);
    fs.chmodSync(target, 0o755);
    o.say("fetched " + tool.name + " " + tool.version);
    return;
  }
  const tgz = path.join(o.tools, tool.name + ".tar.gz");
  fs.writeFileSync(tgz, body);
  o.run("tar", ["xzf", tgz, "-C", o.tools, tool.member]);
  fs.renameSync(path.join(o.tools, tool.member), target);
  fs.chmodSync(target, 0o755);
  fs.rmSync(tgz, { force: true });
  o.say("fetched " + tool.name + " " + tool.version);
}

/**
 * @param {any} [opts]
 */
async function main(opts) {
  const o = Object.assign(
    {
      root: ROOT,
      tools: path.join(ROOT, ".tools"),
      bin: path.join(ROOT, ".tools", "bin"),
      platform: process.platform,
      arch: process.arch,
      quiet: false,
      get,
      run: cp.execFileSync,
      say: () => {},
    },
    opts,
  );
  if (!o.quiet) o.say = console.log;
  fs.mkdirSync(o.bin, { recursive: true });
  for (const tool of BINARIES) await ensureBinary(tool, o);
  o.say("tools are ready in .tools/");
}

/**
 * @param {string[]} argv
 * @param {any} [opts]
 */
function cli(argv, opts) {
  const o = Object.assign({ quiet: argv.includes("--quiet") }, opts);
  return main(o).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = {
  BINARIES,
  sha256,
  get,
  ensureBinary,
  main,
  cli,
};
