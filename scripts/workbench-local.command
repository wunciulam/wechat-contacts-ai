#!/bin/zsh
set -eu
cd "${0:A:h}/.."
# Reuse this preview only when the same local v27 frontend owns the port.
if curl -fsS --max-time 2 http://127.0.0.1:4181/index.tsx 2>/dev/null | grep -q 'v27-workbench.css'; then
  open 'http://127.0.0.1:4181/?view=followups'
  exit 0
fi
mkdir -p .tmp
if [[ ! -f .followup-workbench-data.local ]]; then
  node_modules/.bin/esbuild scripts/workbench-sample.ts --bundle --platform=node --outfile=.tmp/workbench-sample.cjs
  node .tmp/workbench-sample.cjs
fi
exec node node_modules/vite/bin/vite.js --mode chat-local --open '/?view=followups'
