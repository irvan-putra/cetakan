// The one script the template page loads. Replace it with your own; keep the
// `module.exports` line so tools/unit_tests.js can load it without a browser.

/** @param {string | null} name */
function greeting(name) {
  return name ? "Hello, " + name + "." : "Hello.";
}

// Where the server example lives unless the address says otherwise.
const DEFAULT_SERVER = "http://localhost:8080";

// What the server example calls itself in /health. The page needs it to tell the example
// apart from whatever else might be listening on that port.
const SERVER_NAME = "cetakan";

/**
 * Where to look for the server: ?server=... in the address wins, then the default.
 * Trailing slashes go, so paths join cleanly.
 * @param {string} search
 */
function serverUrl(search) {
  const asked = new URLSearchParams(search).get("server");
  return (asked || DEFAULT_SERVER).replace(/\/+$/, "");
}

/**
 * Ask the server example how it is. A server that is not running is an answer too, not a
 * failure: the published page has nothing behind it and says so. Only a 200 that names
 * cetakan counts as the example running; another program on the same port is reported as
 * another program.
 * @param {string} base
 * @param {(input: string, init?: { signal?: AbortSignal }) => Promise<Response>} doFetch
 * @returns {Promise<{ state: "up" | "other" | "wrong" | "nothing", status: number }>}
 */
async function probe(base, doFetch) {
  let res;
  try {
    res = await doFetch(base + "/health", {
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    return { state: "nothing", status: 0 };
  }
  /** @type {any} */
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const named = body !== null && body.name === SERVER_NAME;
  if (res.ok && named) return { state: "up", status: res.status };
  if (res.ok) return { state: "other", status: res.status };
  return { state: "wrong", status: res.status };
}

/**
 * The one sentence the page shows under the address field.
 * @param {string} base
 * @param {{ state: "up" | "other" | "wrong" | "nothing", status: number }} result
 */
function describe(base, result) {
  if (result.state === "up")
    return "The server at " + base + " answered /health. It is running.";
  if (result.state === "other")
    return (
      "Something answered at " +
      base +
      " with a 200, but it is not the server example: another program is on that port."
    );
  if (result.state === "wrong")
    return (
      "Something answered at " +
      base +
      " with " +
      result.status +
      ", but not the server example's /health."
    );
  return (
    "No server answered at " +
    base +
    ". Either nothing is running there, or it does not let this page read it. That is what " +
    "this published page expects: it is only a static site. Run the container on your own " +
    "machine (docker compose up, or node server/main.js), then ask again."
  );
}

/**
 * Wire the server section: fill the field, ask once, ask again on submit.
 * @param {Document} doc
 * @param {Location} loc
 * @param {(input: string, init?: { signal?: AbortSignal }) => Promise<Response>} doFetch
 */
function init(doc, loc, doFetch) {
  const status = doc.getElementById("server-state");
  const form = /** @type {HTMLFormElement | null} */ (
    doc.getElementById("server-form")
  );
  const input = /** @type {HTMLInputElement | null} */ (
    doc.getElementById("server-url")
  );
  if (!status || !form || !input) return;
  /** @param {string} base */
  const ask = async (base) => {
    status.textContent = "Asking " + base + " ...";
    status.textContent = describe(base, await probe(base, doFetch));
  };
  input.value = serverUrl(loc.search);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    ask(serverUrl("?server=" + encodeURIComponent(input.value)));
  });
  ask(input.value);
}

if (typeof document !== "undefined") {
  const target = document.getElementById("greeting");
  if (target)
    target.textContent = greeting(
      new URLSearchParams(location.search).get("name"),
    );
  init(document, location, fetch);
}
if (typeof module !== "undefined")
  module.exports = { greeting, serverUrl, probe, describe, init };
