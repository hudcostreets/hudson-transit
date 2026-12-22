#!/usr/bin/env bash
# Wait until `$BASE_URL` serves this build: its `/` names `dist/index.html`'s entry script, and every file in
# `dist/assets/` comes back as itself (200, not the `index.html` fallback). A deploy takes a few seconds to reach
# Cloudflare's edges, and a smoke run inside that window loads new HTML whose chunks aren't there yet.
set -euo pipefail
cd "$(dirname "$0")/.."
base=${BASE_URL:?set BASE_URL}
timeout=${AWAIT_DEPLOY_TIMEOUT:-180}
entry=$(grep -o '/assets/index-[^"]*\.js' dist/index.html | head -1)

served() {
  curl -sf "$base/" | grep -qF "$entry" || return 1
  local f got
  for f in dist/assets/*; do
    got=$(curl -so /dev/null -w '%{http_code} %{content_type}' "$base/assets/${f##*/}")
    [[ $got == "200 "* && $got != *text/html* ]] || return 1
  done
}

until served; do
  if (( SECONDS >= timeout )); then
    echo "$base isn't serving this build ($entry) after ${timeout}s" >&2
    exit 1
  fi
  sleep 5
done
echo "$base serves this build ($entry, $(ls dist/assets | wc -l | tr -d ' ') assets) after ${SECONDS}s" >&2
