// The server example: node's own http module, two endpoints, no dependencies.
// This file is the handler so the tests can drive it without opening a port.
// server/main.js is the part that listens.
const NAME = "cetakan";

/** @typedef {import("http").IncomingMessage} Request */
/** @typedef {import("http").ServerResponse} Response */

// The demo page runs on another origin (vanipy.com, or a local static server), so the
// answers carry CORS headers and a browser can read them.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type",
};

/**
 * @param {Response} res
 * @param {number} status
 * @param {unknown} body
 */
function send(res, status, body) {
  const text = JSON.stringify(body) + "\n";
  res.writeHead(status, {
    ...CORS,
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(text),
    "cache-control": "no-store",
  });
  res.end(text);
}

/**
 * The same greeting the demo page shows, so the two do not drift apart.
 * @param {string | null} name
 */
function hello(name) {
  return name ? "Hello, " + name + "." : "Hello.";
}

/**
 * @param {number} startedAt Date.now() when the process started
 * @returns {(req: Request, res: Response) => void}
 */
function createHandler(startedAt) {
  return function handle(req, res) {
    if (req.method === "OPTIONS") {
      res.writeHead(204, CORS);
      res.end();
      return;
    }
    if (req.method !== "GET") {
      send(res, 405, { error: "method not allowed", allow: "GET, OPTIONS" });
      return;
    }
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      send(res, 200, {
        status: "ok",
        name: NAME,
        uptime_seconds: Math.round((Date.now() - startedAt) / 1000),
      });
      return;
    }
    if (url.pathname === "/hello") {
      const name = url.searchParams.get("name");
      send(res, 200, { message: hello(name), name });
      return;
    }
    send(res, 404, { error: "not found", paths: ["/health", "/hello"] });
  };
}

module.exports = { NAME, CORS, hello, createHandler };
