#!/usr/bin/env node
// Starts the server example. `node server/main.js`, or `docker compose up` for the image.
// PORT picks the port; it defaults to 8080. Ctrl-C or a container stop shuts it down.
const http = require("http");
const { createHandler } = require("./app.js");

/**
 * The port to listen on: PORT when it is set, 8080 when it is not. A PORT that is not a port
 * number stops the server with a message, rather than listening somewhere nobody asked for.
 * @param {Record<string, string | undefined>} env
 */
function port(env) {
  const asked = env.PORT;
  if (asked === undefined || asked === "") return 8080;
  const n = Number(asked);
  if (!Number.isInteger(n) || n < 0 || n > 65535)
    throw new Error("PORT is not a port number: " + JSON.stringify(asked));
  return n;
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
