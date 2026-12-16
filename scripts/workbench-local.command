#!/bin/zsh
set -eu
cd "${0:A:h}/.."
mkdir -p .tmp
if [[ ! -f .followup-workbench-data.local ]]; then
  node_modules/.bin/esbuild scripts/workbench-sample.ts --bundle --platform=node --outfile=.tmp/workbench-sample.cjs
  node .tmp/workbench-sample.cjs
fi
exec node node_modules/vite/bin/vite.js --mode chat-local --open '/?view=followups'
