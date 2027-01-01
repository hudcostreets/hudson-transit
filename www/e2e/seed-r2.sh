#!/usr/bin/env bash
# Put `e2e/fixtures/files/**` into `wrangler dev`'s local R2 bucket `hbt`, at the same keys, for `/files`', `/scrns`'
# and `/assets`' tests.
# (`pnpm exec` runs wrangler from `www/`, where `wrangler dev` keeps its local state, so file paths are absolute.)
set -euo pipefail
cd "$(dirname "$0")/fixtures/files"
find . -type f | sed 's|^\./||' | sort | while read -r key; do
  case "$key" in
    *.js) type=text/javascript ;;
    *.json) type=application/json ;;
    *.parquet) type=application/vnd.apache.parquet ;;
    *.pdf) type=application/pdf ;;
    *.png) type=image/png ;;
    *) type=application/octet-stream ;;
  esac
  pnpm exec wrangler r2 object put "hbt/$key" --local --file "$PWD/$key" --content-type "$type" > /dev/null
  echo "seeded hbt/$key" >&2
done
