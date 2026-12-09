// Lint for the site and tool scripts. CI only; nothing here changes the page.
const js = require("@eslint/js"),
  globals = require("globals");
module.exports = [
  { ignores: [".tools/**", "_site/**"] },
  {
    files: ["site/**/*.js"],
    languageOptions: {
      sourceType: "script",
      ecmaVersion: 2022,
      globals: { ...globals.browser, module: "writable" },
    },
    rules: { ...js.configs.recommended.rules },
  },
  {
    files: ["tools/**/*.js", "eslint.config.js"],
    languageOptions: {
      sourceType: "commonjs",
      ecmaVersion: 2022,
      globals: { ...globals.node },
    },
    rules: { ...js.configs.recommended.rules },
  },
];
