#!/usr/bin/env node
// Measures what the template page runs in a real browser.
//
//     node tools/coverage.mjs
//
// Serves site/ over http, loads the page with a name in the address, then asks
// the server section about four different answers: nothing listening, the
// example answering, another program answering, and an error. The last three
// come from this harness's own server, so no network is needed. Prints the
// ranges V8 executed in site/app.js. Exits non-zero when a check fails.
//
// Needs Node 22 or newer (the CDP client is the global WebSocket) and a
// Chrome/Chromium binary (CHROME_PATH overrides the search).

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { collect } = require("./v8-coverage.cjs");

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
};

const server = createServer(async (request, response) => {
  const path = normalize(
    decodeURIComponent(new URL(request.url, "http://x").pathname),
  );
  // The three answers the page can get from a server, so every branch of its
  // sentence is measured without any network.
  if (path === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ name: "cetakan", ok: true }));
    return;
  }
  if (path === "/other/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ name: "something-else" }));
    return;
  }
  if (path === "/wrong/health") {
    response.writeHead(503, { "content-type": "application/json" });
    response.end(JSON.stringify({ name: "cetakan" }));
    return;
  }
  const file = join(SITE, path === "/" ? "index.html" : path);
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type": TYPES[extname(file)] || "application/octet-stream",
    });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const base = `${origin}/?name=Cetakan`;

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
}

async function evaluate(cdp, sessionId, expression) {
  const result = await cdp.send(
    "Runtime.evaluate",
    { expression, returnByValue: true, awaitPromise: true },
    sessionId,
  );
  if (result.exceptionDetails) {
    throw new Error(
      result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text,
    );
  }
  return result.result.value;
}

async function ask(cdp, sessionId, sleep, url) {
  await evaluate(
    cdp,
    sessionId,
    `(function () { document.getElementById("server-url").value = ${JSON.stringify(url)};` +
      ' document.getElementById("server-form").dispatchEvent(new Event("submit", {cancelable: true, bubbles: true})); })()',
  );
  let text = "";
  for (let i = 0; i < 80; i += 1) {
    text = await evaluate(
      cdp,
      sessionId,
      'document.getElementById("server-state").textContent',
    );
    if (text && !text.startsWith("Asking ")) return text;
    await sleep(100);
  }
  return text;
}

let result;
try {
  result = await collect({
    url: base,
    settleMs: 200,
    setup: async ({ cdp, sessionId, sleep }) => {
      const start = await evaluate(
        cdp,
        sessionId,
        'JSON.stringify([document.getElementById("title").textContent, document.getElementById("greeting").textContent])',
      );
      check(
        "the page names itself and greets the name in the address",
        start === '["cetakan demo","Hello, Cetakan."]',
        start,
      );

      // The page asks its default address on load, and nothing is listening there.
      const nothing = await evaluate(
        cdp,
        sessionId,
        'document.getElementById("server-state").textContent',
      );
      check(
        "a server that is not there is reported as an answer, not a failure",
        nothing.includes("No server answered at"),
        nothing.slice(0, 80),
      );

      const up = await ask(cdp, sessionId, sleep, origin);
      check(
        "the example answering is reported as running",
        up.includes("It is running."),
        up,
      );

      const other = await ask(cdp, sessionId, sleep, origin + "/other");
      check(
        "another program on the port is named as another program",
        other.includes("another program is on that port"),
        other,
      );

      const wrong = await ask(cdp, sessionId, sleep, origin + "/wrong");
      check(
        "an error from the address is reported with its status",
        wrong.includes("with 503") && wrong.includes("not the server example"),
        wrong,
      );
    },
  });
} finally {
  server.close();
}

for (const { name, ok, detail } of checks) {
  console.log(
    `${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " :: got " + detail}`,
  );
}

const totals = new Map();
for (const entry of result.scripts) {
  if (!entry.url) continue;
  let covered = 0;
  let total = 0;
  for (const fn of entry.functions) {
    for (const range of fn.ranges) {
      total += 1;
      if (range.count > 0) covered += 1;
    }
  }
  const previous = totals.get(entry.url) || { covered: 0, total: 0 };
  totals.set(entry.url, {
    covered: previous.covered + covered,
    total: previous.total + total,
  });
}
const files = [...totals.entries()]
  .map(([url, counts]) => ({ url, ...counts }))
  .sort((a, b) => a.url.localeCompare(b.url));
const covered = files.reduce((n, f) => n + f.covered, 0);
const total = files.reduce((n, f) => n + f.total, 0);
console.log(
  `browser coverage (cetakan): ${files.length} scripts, ranges ${covered}/${total}`,
);
for (const f of files)
  console.log(`  ${new URL(f.url).pathname} ${f.covered}/${f.total}`);
for (const error of result.consoleErrors) console.error(`page error: ${error}`);

process.exit(checks.every((c) => c.ok) ? 0 : 1);
