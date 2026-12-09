// The one script the template page loads. Replace it with your own; keep the
// `module.exports` line so tools/unit_tests.js can load it without a browser.

/** @param {string | null} name */
function greeting(name) {
  return name ? "Hello, " + name + "." : "Hello.";
}

// Where the server example lives unless the address says otherwise.
const DEFAULT_SERVER = "http://localhost:8080";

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
 * failure: the published page has nothing behind it and says so.
 * @param {string} base
 * @param {(input: string, init?: { signal?: AbortSignal }) => Promise<Response>} doFetch
 * @returns {Promise<{ ok: boolean, status: number }>} status 0 means nothing answered
 */
async function probe(base, doFetch) {
  try {
    const res = await doFetch(base + "/health", {
      signal: AbortSignal.timeout(2500),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

/**
 * The one sentence the page shows under the address field.
 * @param {string} base
 * @param {{ ok: boolean, status: number }} result
 */
function describe(base, result) {
  if (result.ok)
    return "The server at " + base + " answered /health. It is running.";
  if (result.status)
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
    ". Nothing is running there, which is what this published page expects: it is only a " +
    "static site. Run the container on your own machine (docker compose up, or node " +
    "server/main.js), then ask again."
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
