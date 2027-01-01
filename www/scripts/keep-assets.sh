#!/usr/bin/env bash
# Keep the build's hashed files (`dist/assets/*`) in R2, at `assets/<name>` in the `hbt` bucket, where the Worker serves
# any a later deploy drops (`serveAsset` in `worker/index.ts`). A page loaded before a deploy, or a crawler running HTML
# it fetched hours earlier, still asks for the files its HTML names. `pnpm deploy:worker` runs this between building
# and deploying, so a failed upload stops the deploy.
#
# Production's current files go up too (found from its `index.html`, then from each file that names others), in case
# the deploy being replaced didn't run this. Every upload restarts its file's clock, and files no deploy has uploaded
# for `KEEP_DAYS` (30) days are deleted.
#
# Uploads go through R2's S3 API, as in `readme-scrns.sh`: `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (an R2 token
# that can write the `hbt` bucket), and `CLOUDFLARE_ACCOUNT_ID`. `-n`: list what would go up and be deleted, changing
# nothing (and needing no R2 token for the upload list).
set -euo pipefail
cd "$(dirname "$0")/.."

dry=
if [ "${1:-}" = -n ]; then dry=1; fi
site=${SITE:-https://hbt.hccs.dev}
keep_days=${KEEP_DAYS:-30}
out=tmp/keep-assets
rm -rf "$out"
mkdir -p "$out/live"

# A Vite output name: `<name>-<8-character hash>.<ext>`
name_re='[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(m?js|css|woff2?|ttf|png|svg|jpe?g|webp|wasm)'
: > "$out/seen"
todo=$(curl -fsS "$site/" | grep -oE "$name_re" | sort -u || true)
while [ -n "$todo" ]; do
  found=
  for f in $todo; do
    echo "$f" >> "$out/seen"
    # A match that isn't a file (a string in the code that happens to look like one) is a 404, and skipped
    if curl -fsS -o "$out/live/$f" "$site/assets/$f" 2> /dev/null; then
      case "$f" in
        *.js|*.mjs|*.css) found+=$'\n'$(grep -oE "$name_re" "$out/live/$f" | sort -u || true) ;;
      esac
    else
      rm -f "$out/live/$f"
    fi
  done
  todo=$(echo "$found" | grep -v '^$' | sort -u | grep -vxF -f "$out/seen" || true)
done
echo "production serves $(ls "$out/live" | wc -l | tr -d ' ') files; this build has $(ls dist/assets | wc -l | tr -d ' ')" >&2

s3() {
  # Not a shell's `AWS_PROFILE`, whose config (region, endpoint, keys) isn't R2's
  env -u AWS_PROFILE AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
    AWS_DEFAULT_REGION=auto aws --endpoint-url "https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com" "$@"
}
cutoff=$(node -e "console.log(new Date(Date.now() - $keep_days * 864e5).toISOString())")

if [ -n "$dry" ]; then
  echo "would upload:" >&2
  { ls "$out/live"; ls dist/assets; } | sort -u | sed 's/^/  /' >&2
  echo "would delete what no deploy has uploaded since $cutoff" >&2
  exit 0
fi

# Each of a directory's files, as `assets/<name>`
up() {
  local dir=$1; shift
  s3 s3 cp "$dir" s3://hbt/assets --recursive --no-progress --only-show-errors \
    --cache-control 'public, max-age=31536000, immutable' "$@"
}
# Production's files first, then this build's (the same name is the same bytes)
for dir in "$out/live" dist/assets; do
  up "$dir" --exclude '*' --include '*.js' --include '*.mjs' --content-type text/javascript
  up "$dir" --exclude '*' --include '*.css' --content-type text/css
  up "$dir" --exclude '*.js' --exclude '*.mjs' --exclude '*.css'
done
echo "uploaded to hbt/assets/" >&2

# Cleaning up can wait for the next deploy: a failure here warns rather than stops this one
if ! stale=$(s3 s3api list-objects-v2 --bucket hbt --prefix assets/ --query "Contents[?LastModified<'$cutoff'].Key" --output text); then
  echo "::warning::keep-assets: couldn't list hbt/assets/ to delete stale files" >&2
  stale=
fi
for key in $stale; do
  if [ "$key" != None ]; then
    s3 s3 rm "s3://hbt/$key" --only-show-errors || echo "::warning::keep-assets: couldn't delete hbt/$key" >&2
    echo "deleted hbt/$key" >&2
  fi
done
