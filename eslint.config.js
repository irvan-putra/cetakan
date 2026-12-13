// Lint for the site and tool scripts. CI only; nothing here changes the page.
const js = require("@eslint/js"),
  globals = require("globals"),
  noInventingFallback = require("./tools/eslint_rules/no-inventing-fallback.js");

// The rules that stop a failure going quiet, shared by every block below. The policy they are
// the mechanical half of is in the README, "What a failure does".
const failuresSurface = {
  "no-empty": ["error", { allowEmptyCatch: false }],
  "no-useless-catch": "error",
  "no-throw-literal": "error",
  "no-empty-function": "error",
};

module.exports = [
  { ignores: [".tools/**", "_site/**", "coverage/**"] },
  {
    files: ["site/**/*.js"],
    languageOptions: {
      sourceType: "script",
      ecmaVersion: 2022,
      globals: { ...globals.browser, module: "writable" },
    },
    rules: { ...js.configs.recommended.rules, ...failuresSurface },
  },
  {
    files: ["tools/**/*.js", "server/**/*.js", "eslint.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      ecmaVersion: 2022,
      globals: { ...globals.node },
    },
    plugins: {
      local: { rules: { "no-inventing-fallback": noInventingFallback } },
    },
    rules: {
      ...js.configs.recommended.rules,
      ...failuresSurface,
      // A literal fallback on a read of state invents a value. `roots` names the state objects
      // to watch, and cetakan reads one: `env`, in server/main.js. Point it at your own state
      // when you clone this. It is a warning, with the count printed by `npm run fallbacks`; the
      // rule's own header says when to make it an error.
      "local/no-inventing-fallback": ["warn", { roots: ["env"] }],
    },
  },
  {
    // Two files carry an empty function body on purpose. bootstrap.js's default `say` says
    // nothing until a caller gives it a logger, and the tests' stubs (a console that accepts
    // and drops, a fake event's preventDefault) exist to be silent. Named file by file, and
    // only the kind those stubs are written as, rather than turning the rule off for all of
    // tools.
    files: ["tools/bootstrap.js", "tools/unit_tests.js"],
    rules: { "no-empty-function": ["error", { allow: ["arrowFunctions"] }] },
  },
];
