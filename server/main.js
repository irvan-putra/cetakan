#!/usr/bin/env node
// Starts the server example. `node server/main.js`, or `docker compose up` for the image.
// PORT picks the port; it defaults to 8080. Ctrl-C or a container stop shuts it down.
const http = require("http");
const { createHandler } = require("./app.js");

/**
 * @param {Record<string, string | undefined>} env
 */
function port(env) {
  return Number(env.PORT || 8080);
}

if (require.main === module) {
  const server = http.createServer(createHandler(Date.now()));
  server.listen(port(process.env), () => {
    console.log("server example listening on port " + port(process.env));
  });
  /** @param {string} signal */
  const stop = (signal) => {
    console.log("stopping on " + signal);
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));
}

module.exports = { port };
