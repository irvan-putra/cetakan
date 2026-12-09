// The one script the template page loads. Replace it with your own; keep the
// `module.exports` line so tools/unit_tests.js can load it without a browser.
/** @param {string | null} name */
function greeting(name) {
  return name ? "Hello, " + name + "." : "Hello.";
}
if (typeof document !== "undefined") {
  const target = document.getElementById("greeting");
  if (target)
    target.textContent = greeting(
      new URLSearchParams(location.search).get("name"),
    );
}
if (typeof module !== "undefined") module.exports = { greeting };
