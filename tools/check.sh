#!/bin/sh
# Every check, in one command, from a clean checkout: it fetches what it needs itself.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
export PATH="$root/.tools/bin:$root/.tools/venv/bin:$PATH"
node tools/bootstrap.js
for step in lint fallbacks format html css markdown types coverage size titles python pytest yaml links secrets build; do
  echo "== $step"
  npm run --silent "$step"
done
echo "all checks passed"
