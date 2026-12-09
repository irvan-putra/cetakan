#!/usr/bin/env node
// Size budget: raw bytes per file in site/ against tools/size_budget.json. Fails when a file
// is over its budget, or when a file in site/ has no budget at all (so growth is a choice).
// `--write` sets each budget to today's size plus the headroom. Run: npm run size
const fs = require("fs"),
  path = require("path");
const SITE = path.join(__dirname, "..", "site");
const CONFIG = path.join(__dirname, "size_budget.json");

function measure(dir) {
  const sizes = {};
  for (const f of fs.readdirSync(dir))
    sizes[f] = fs.statSync(path.join(dir, f)).size;
  return sizes;
}
function check(sizes, config) {
  const problems = [];
  for (const [f, size] of Object.entries(sizes)) {
    const budget = config.files[f];
    if (budget === undefined)
      problems.push(f + ": no budget (" + size + " bytes)");
    else if (size > budget)
      problems.push(f + ": " + size + " bytes, budget " + budget);
  }
  for (const f of Object.keys(config.files))
    if (!(f in sizes)) problems.push(f + ": budgeted but not in site/");
  return problems;
}
function write(sizes, config) {
  const files = {};
  for (const [f, size] of Object.entries(sizes))
    files[f] = Math.ceil((size * (100 + config.headroom_pct)) / 100);
  return { headroom_pct: config.headroom_pct, files };
}
function main(argv) {
  const config = JSON.parse(fs.readFileSync(CONFIG, "utf8"));
  const sizes = measure(SITE);
  if (argv.includes("--write")) {
    fs.writeFileSync(
      CONFIG,
      JSON.stringify(write(sizes, config), null, 2) + "\n",
    );
    return 0;
  }
  const problems = check(sizes, config);
  for (const p of problems) console.log(p);
  console.log(problems.length + " size budget breaches");
  return problems.length ? 1 : 0;
}
if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { measure, check, write, main };
