// The browser half of the accessibility check: launch headless Chrome, drive it over the DevTools
// protocol with node's own WebSocket, and run axe-core in each page. Its own file because it is
// the part that cannot be unit-tested without a browser; tools/a11y_check.js holds the part that
// can, and the coverage gate names that one.
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  { spawn } = require("child_process");

const AXE = path.join(
  __dirname,
  "..",
  "node_modules",
  "axe-core",
  "axe.min.js",
);
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const PROFILE = "cetakan-a11y-";
// How long the browser has to say where its DevTools endpoint is before the check gives up.
const STARTUP_SECONDS = 30;

/**
 * One rule the page breaks, in the shape axe reports it.
 * @typedef {object} Violation
 * @property {string} id the rule's name
 * @property {string} impact how much it costs a reader: minor, moderate, serious, critical
 * @property {Object[]} nodes the elements it applies to
 * @property {string} help what to do about it
 */

/**
 * The two things a page needs from a browser, so the audit can be handed a fake one. `send` answers
 * with whatever the DevTools method answers with, which differs per method, so it is typed loosely.
 * @typedef {object} Cdp
 * @property {(method: string, params?: Object, sessionId?: string) => Promise<any>} send
 * @property {() => Promise<void>} navigate
 */

/**
 * One page's answer: the rules it breaks, or the reason it could not be read.
 * @typedef {{file: string, violations: Violation[], error: string|null}} Audit
 */

/** The browser's DevTools address, read from the line it prints when it is ready. */
/** @param {string} stderr @param {(url: string) => void} onReady */
function devtoolsUrl(stderr, onReady) {
  const m = String(stderr).match(/DevTools listening on (ws:\/\/\S+)/);
  if (m) onReady(m[1]);
}

/**
 * One page's audit, with the two answers a page can give: its violations, or the reason it could
 * not be read. Its own function so both answers run without a browser.
 * @param {{rel: string, base?: string, send: Cdp["send"], navigate: Cdp["navigate"], axe: (cdp: Cdp, axeSource: string) => Promise<Violation[]>, axeSource: string}} o
 * @returns {Promise<Audit>}
 */
async function auditOne(o) {
  const base = o.base || "site";
  try {
    const violations = await o.axe(
      { send: o.send, navigate: o.navigate },
      o.axeSource,
    );
    return { file: base + "/" + o.rel, violations, error: null };
  } catch (e) {
    const err = /** @type {Error} */ (e);
    return { file: base + "/" + o.rel, violations: [], error: err.message };
  }
}

/**
 * Remove the throwaway browser profile. The browser is still writing it when it is killed, so the
 * removal can fail, and a profile left behind in /tmp is not worth failing a check over.
 * @param {string} dir
 * @param {Function} rm
 */
function cleanup(dir, rm) {
  try {
    rm(dir, { recursive: true, force: true, maxRetries: 5 });
  } catch (e) {
    void e;
  }
}

/**
 * Run axe against one page in a browser that is already running, and answer with its violations.
 * @param {Cdp} cdp
 * @param {string} axeSource
 * @returns {Promise<Violation[]>}
 */
async function axeInPage(cdp, axeSource) {
  await cdp.navigate();
  const r = await cdp.send("Runtime.evaluate", {
    expression:
      axeSource + "\n;axe.run(document, {resultTypes:['violations']})",
    awaitPromise: true,
    returnByValue: true,
  });
  const value = r.result && r.result.result && r.result.result.value;
  if (!value || !Array.isArray(value.violations))
    throw new Error("axe answered with nothing");
  return value.violations;
}

/**
 * The two calls one page needs, with its own session on every message. A DevTools call without the
 * session runs against the browser instead of the page, and axe then reads about:blank and finds
 * nothing wrong with it, which is a pass the check must never give.
 * @param {(method: string, params?: Object, sessionId?: string) => Promise<any>} send
 * @param {string} sessionId
 * @param {() => Promise<void>} navigate
 * @returns {Cdp}
 */
function pageCdp(send, sessionId, navigate) {
  return {
    send: (method, params) => send(method, params, sessionId),
    navigate,
  };
}

/**
 * One browser for every page: launch it, attach a tab per page, run axe, close it. Answers with a
 * list of `{file, violations}` and one `error` per page that could not be read.
 * @param {{root: string, pages: string[], base?: string, chrome?: string, axe?: (cdp: Cdp, axeSource: string) => Promise<Violation[]>, rm?: Function, spawn?: Function, WebSocket?: Function, startupSeconds?: number}} o
 * @returns {Promise<Audit[]>}
 */
async function auditAll(o) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), PROFILE));
  const base = o.base || "site";
  // The two things a unit test cannot have are handed in: the launch and the socket. With fakes
  // for those, every line of the driver runs in the suite, so the coverage gate holds it.
  const child = (o.spawn || spawn)(
    o.chrome || CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--remote-debugging-port=0",
      "--user-data-dir=" + dir,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let buffer = "";
  const url = await new Promise((resolve, reject) => {
    // A browser that never prints its address would otherwise leave this waiting forever, and
    // the process would exit quietly with nothing said: a check that did nothing must fail.
    let settled = false;
    const done = (/** @type {Function} */ fn) => (/** @type {any} */ value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const wait =
      o.startupSeconds === undefined ? STARTUP_SECONDS : o.startupSeconds;
    const timer = setTimeout(() => {
      child.kill();
      done(reject)(
        new Error(
          "the browser printed no DevTools address within " + wait + "s",
        ),
      );
    }, wait * 1000);
    // A browser that dies before printing its address fails at once, rather than waiting out
    // the clock: a process that exited will never say anything more.
    child.on("exit", () =>
      done(reject)(
        new Error(
          "the browser exited without saying where its DevTools endpoint is",
        ),
      ),
    );
    child.on("error", done(reject));
    child.stderr.on("data", (/** @type {Buffer} */ d) => {
      buffer += d.toString();
      devtoolsUrl(buffer, done(resolve));
    });
  });
  /** @type {any} */
  const Socket = o.WebSocket || WebSocket;
  const sock = new Socket(url);
  /** @type {Map<number, (msg: Object) => void>} */
  const pending = new Map();
  /** @type {(() => void) | null} */
  let pageLoaded = null;
  let id = 0;
  sock.addEventListener("message", (/** @type {{data: string}} */ e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      /** @type {(msg: Object) => void} */ (pending.get(msg.id))(msg);
      pending.delete(msg.id);
    }
    // The one event this driver waits for, named here rather than looked up by the name the
    // browser sent: a map keyed by an incoming name would call whatever that name found.
    if (msg.method === "Page.loadEventFired" && pageLoaded) {
      const done = pageLoaded;
      pageLoaded = null;
      done();
    }
  });
  /**
   * @param {string} method
   * @param {Object} [params]
   * @param {string} [sessionId]
   */
  const send = (method, params, sessionId) =>
    new Promise((resolve) => {
      const i = ++id;
      pending.set(i, resolve);
      sock.send(JSON.stringify({ id: i, method, params, sessionId }));
    });
  await new Promise((resolve, reject) => {
    sock.addEventListener("open", () => resolve(undefined));
    // A socket that never opens would leave the driver waiting on nothing, and the process
    // would exit quietly: a check that did nothing must fail, and say what happened.
    sock.addEventListener("error", () =>
      reject(
        new Error("the browser's DevTools endpoint refused the connection"),
      ),
    );
  });
  const axeSource = fs.readFileSync(AXE, "utf8");
  /** @type {Audit[]} */
  const results = [];
  try {
    for (const rel of o.pages) {
      const target = await send("Target.createTarget", { url: "about:blank" });
      const sessionId = (
        await send("Target.attachToTarget", {
          targetId: target.result.targetId,
          flatten: true,
        })
      ).result.sessionId;
      await send("Page.enable", {}, sessionId);
      const loaded = new Promise((resolve) => {
        pageLoaded = () => resolve(undefined);
      });
      const navigate = async () => {
        await send(
          "Page.navigate",
          { url: "file://" + path.join(o.root, base, rel) },
          sessionId,
        );
        await loaded;
      };
      results.push(
        await auditOne({
          rel,
          base,
          axe: o.axe || axeInPage,
          axeSource,
          ...pageCdp(send, sessionId, navigate),
        }),
      );
      await send("Target.closeTarget", { targetId: target.result.targetId });
    }
  } finally {
    sock.close();
    child.kill();
    cleanup(dir, o.rm || fs.rmSync);
  }
  return results;
}
module.exports = {
  auditAll,
  auditOne,
  cleanup,
  axeInPage,
  devtoolsUrl,
  pageCdp,
};
