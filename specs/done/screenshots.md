# README screenshots: rendered after each deploy, at fixed URLs

## Status

- [x] 7 README images, one page section each (`scrns/*` in `www/scrns.config.ts`)
- [x] R2 `hbt/scrns/<name>.png`, served by the Worker at `hbt.hccs.dev/scrns/<name>.png` (`serveScrn`)
- [x] `www/scripts/readme-scrns.sh`: render from production, upload, check production serves each as uploaded
- [x] `.github/workflows/scrns.yml`: runs it after each successful deploy, and on dispatch
- [x] README links the fixed URLs; the git-tracked `www/public/screenshots/` (Mar–Apr renders of `/` only, plus 2 GIFs) is gone
- [x] The workflow's R2 keys: repo secrets `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`, already set (Sep 27)

## Design

The README points at fixed, human-readable URLs, and CI overwrites the images behind them after each deploy, so the README shows the live site without commits.

- **Not git- or DVX-tracked.** CI would have to commit pointers back to `main` on every deploy (double deploys, push races; ctbk tried and dropped it), and the map renders aren't byte-identical from run to run, so the pointers would churn anyway.
- **No history (for now).** If wanted later: CI also writes a content-addressed copy plus a log line (date, commit, name, hash) to R2, and the daily cron thins old copies on a doubling schedule. Nothing in the README changes.
- **Caching:** `cache-control: public, no-cache` plus the R2 etag, with `If-None-Match` answered by a 304. GitHub's image proxy (camo) revalidates rather than keeping a stale copy.
- **Rendered from production** after the deploy (and its stable-serving wait and smoke run) succeeds, so the images show what's live. A failure doesn't affect the deploy; the images just stay at the last good render.

## Images

| Name | Page | Section |
|------|------|---------|
| `map-nj-ny` | `/` | `#map` |
| `map-ny-nj` | `/?d=nynj` | `#map` |
| `bubble` | `/` | `#chart` |
| `nyc-map` | `/nyc` | `#nyc-flow-map` |
| `nyc-hourly` | `/nyc` | `#hourly` |
| `history` | `/history` | `#history` |
| `history-reverse` | `/history` | `#reverse` |

Each is the section cropped with 16px around it (scrns `crop`, `scrns` dist `2ff6b32`) from a 1200px-wide page, dark theme (the default). Headless, with WebGL from SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`, as the e2e tests use) for the maps. The viewport is 5000px tall, taller than any page, so the speed dial (fixed to the viewport's bottom right) sits below the last section, out of every crop; `?clean` would hide it too, but also drops the controls and enlarges text. A side effect: `/nyc`'s flow map is `min(85% of the window, 1000px)` tall, so its image shows it at 1000px.

## Credentials

The deploy token (`CLOUDFLARE_API_TOKEN`) can't write R2 (403), and neither can the "hbt RW" R2 token's value through wrangler's REST object API. That token's S3 keys can (`aws s3 cp --endpoint-url https://<account>.r2.cloudflarestorage.com`), so the workflow uses S3 keys: the repo secrets `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, which were already set (Sep 27, presumably the same token's), and the repo variable `CLOUDFLARE_ACCOUNT_ID`.

## Tests

`www/e2e/scrns.spec.ts`, against the local `wrangler dev` with `e2e/fixtures/files/scrns/e2e.png` seeded into its R2: the image with its type, `no-cache` and etag; a 304 for a matching `If-None-Match`; and a `no-store` 404 (not the app) for missing or malformed paths.
