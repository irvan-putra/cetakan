// The one script the template page loads. Replace it with your own; keep the
// `module.exports` line so tools/unit_tests.js can load it without a browser.
function greeting(name) {
  return name ? "Hello, " + name + "." : "Hello.";
}
if (typeof document !== "undefined") {
  document.getElementById("greeting").textContent = greeting(
    new URLSearchParams(location.search).get("name"),
  );
}
if (typeof module !== "undefined") module.exports = { greeting };
