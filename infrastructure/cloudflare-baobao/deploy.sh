#!/bin/sh
set -eu

HERE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
ROOT="$(CDPATH= cd -- "$HERE/../.." && pwd)"
OUT="$HERE/public"

trap 'rm -rf "$OUT"' EXIT
rm -rf "$OUT"
cp -R "$ROOT/dist" "$OUT"
cp "$HERE/_worker.js" "$OUT/_worker.js"
cd "$HERE"
npx wrangler pages deploy ./public --project-name baobao --branch main
