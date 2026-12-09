#!/usr/bin/env node
// Builds the published site into _site/: copies site/ and renders README.md into the
// "Read the README" section, so the live page shows the template's own documentation.
// The page has a marker comment where the README goes. Run: npm run build
const fs = require("fs"),
  path = require("path"),
  { marked } = require("marked");

const ROOT = path.join(__dirname, ".."),
  SITE = path.join(ROOT, "site"),
  OUT = path.join(ROOT, "_site"),
  MARK = "<!-- BUILD:README -->";

/** @param {string} markdown */
function render(markdown) {
  return marked.parse(markdown, { async: false });
}

/**
 * @param {string} html the page source
 * @param {string} markdown the README
 */
function inject(html, markdown) {
  if (!html.includes(MARK))
    throw new Error(
      "site/index.html has no " + MARK + " marker to put the README in",
    );
  return html.replace(MARK, render(markdown));
}

/**
 * @param {string} src
 * @param {string} out
 * @param {string} readme
 */
function build(src, out, readme) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const name of fs.readdirSync(src))
    fs.copyFileSync(path.join(src, name), path.join(out, name));
  const page = path.join(out, "index.html");
  fs.writeFileSync(page, inject(fs.readFileSync(page, "utf8"), readme));
  return page;
}

if (require.main === module) {
  const page = build(
    SITE,
    OUT,
    fs.readFileSync(path.join(ROOT, "README.md"), "utf8"),
  );
  console.log("built " + path.relative(ROOT, page));
}

module.exports = { MARK, render, inject, build };
