#!/bin/sh
# Every check, in one command, from a clean checkout: it fetches what it needs itself.
# The list and its order live in tools/check_groups.json, which the CI jobs read too, so this
# command and the workflow cannot drift apart.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
export PATH="$root/.tools/bin:$root/.tools/venv/bin:$PATH"
node tools/bootstrap.js
exec node tools/run_group.js all
