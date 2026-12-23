#!/usr/bin/env bash
# Render the README's screenshots (`scrns.config.ts`' `scrns/*`) from production, overwrite them in R2
# (`hbt/scrns/<name>.png`), and check production serves each as uploaded (the Worker's `/scrns/<name>.png`).
# `-n`: render only, into `tmp/readme-scrns/scrns/`.
#
# Uploads go through R2's S3 API, with an R2 token that can write the `hbt` bucket (`R2_ACCESS_KEY_ID`,
# `R2_SECRET_ACCESS_KEY`) and `CLOUDFLARE_ACCOUNT_ID`. CI runs this after each deploy (`.github/workflows/scrns.yml`).
set -euo pipefail
cd "$(dirname "$0")/.."
upload=1
if [ "${1:-}" = -n ]; then upload=; fi
host=hbt.hccs.dev
out=tmp/readme-scrns
rm -rf "$out"
pnpm exec scrns -h "$host" --https -o "$out" -i '^scrns/'
ls -l "$out/scrns"
[ -n "$upload" ] || exit 0

# Not a shell's `AWS_PROFILE`, whose config (region, endpoint, keys) isn't R2's
env -u AWS_PROFILE AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=auto \
  aws s3 cp "$out/scrns" s3://hbt/scrns --recursive --content-type image/png --no-progress \
  --endpoint-url "https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com"

served="$out/served"
mkdir -p "$served"
for f in "$out"/scrns/*.png; do
  name="$(basename "$f")"
  curl -sSf -o "$served/$name" "https://$host/scrns/$name"
  cmp "$f" "$served/$name"
  echo "https://$host/scrns/$name: as uploaded"
done
