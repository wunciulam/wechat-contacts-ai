#!/bin/zsh
set -eu
cd "${0:A:h}/.."

url='http://127.0.0.1:4183'
label='com.baobao.workbench-v29'

ready() {
  local source
  source="$(curl -fsS --max-time 2 "$url/index.tsx" 2>/dev/null)" || return 1
  [[ "$source" == *"v28-shell.css"* ]]
}

if ! ready; then
  # macOS launched via Finder need not inherit the developer shell PATH.
  export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
  node_bin="$(command -v node)" || { echo "找不到 Node.js，无法启动预览。"; exit 1; }
  mkdir -p .tmp
  if [[ ! -f .followup-workbench-data.local ]]; then
    node_modules/.bin/esbuild scripts/workbench-sample.ts --bundle --platform=node --outfile=.tmp/workbench-sample.cjs
    "$node_bin" .tmp/workbench-sample.cjs
  fi
  if ! /bin/launchctl list "$label" >/dev/null 2>&1; then
    /bin/launchctl submit -l "$label" -o "$PWD/.tmp/preview.log" -e "$PWD/.tmp/preview-error.log" \
      -- /bin/zsh -c 'cd "$1"; exec "$2" node_modules/vite/bin/vite.js --mode chat-local --host 127.0.0.1' buddy-preview "$PWD" "$node_bin"
  else
    /bin/launchctl start "$label"
  fi
  for attempt in {1..20}; do
    ready && break
    sleep .4
  done
  if ! ready; then
    echo "本机预览未能启动：请确认 4183 端口未被其他项目占用。"
    exit 1
  fi
fi
/usr/bin/open "$url/?view=followups"
