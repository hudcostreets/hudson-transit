#!/usr/bin/env bash
# Wait until `$BASE_URL` serves this build: its `/` names `dist/index.html`'s entry script, and every file in
# `dist/assets/` comes back as itself (200, not the `index.html` fallback). A deploy takes a minute or so to reach every
# machine at Cloudflare's edges, and until it has, requests can land on one still serving the old build: a check
# can pass while the next request 404s. So this build must be served cleanly for `AWAIT_DEPLOY_STABLE` seconds
# straight (default 30), checking every 5s.
set -euo pipefail
cd "$(dirname "$0")/.."
base=${BASE_URL:?set BASE_URL}
timeout=${AWAIT_DEPLOY_TIMEOUT:-240}
stable=${AWAIT_DEPLOY_STABLE:-30}
entry=$(grep -o '/assets/index-[^"]*\.js' dist/index.html | head -1)

served() {
  curl -sf "$base/" | grep -qF "$entry" || return 1
  local f got
  for f in dist/assets/*; do
    got=$(curl -so /dev/null -w '%{http_code} %{content_type}' "$base/assets/${f##*/}")
    [[ $got == "200 "* && $got != *text/html* ]] || return 1
  done
}

since=-1
while :; do
  if served; then
    if (( since < 0 )); then since=$SECONDS; fi
    if (( SECONDS - since >= stable )); then break; fi
  else
    since=-1
  fi
  if (( SECONDS >= timeout )); then
    echo "$base isn't serving this build ($entry) steadily after ${timeout}s" >&2
    exit 1
  fi
  sleep 5
done
echo "$base serves this build ($entry, $(ls dist/assets | wc -l | tr -d ' ') assets): first at ${since}s, steadily for ${stable}s after" >&2
