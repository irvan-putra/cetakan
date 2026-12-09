#!/bin/sh
# Runs one command with the fetched tools on PATH, bootstrapping them first if needed.
# The npm scripts use this, so every check can be run on its own from a clean checkout.
set -e
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
export PATH="$root/.tools/bin:$root/.tools/venv/bin:$PATH"
node tools/bootstrap.js --quiet
exec "$@"
