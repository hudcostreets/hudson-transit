# e2e: headless-browser tests before each deploy

## Status

- [x] Phase 1: harness, page loads (desktop + phone), Worker-injected meta and OG cards, section spy. 50 tests, ~16 s locally. They found one bug: `/` scrolled sideways on desktop (the logo legend's connector `<svg>` had no width, so it was 300px, past the 150px legend), fixed.
- [x] Phase 2: CI gate in `deploy-worker.yml`; a post-deploy smoke run against production. First green run: #51088047351 (209 s, install to smoke run).
- [x] Phase 3: URL state, year player, plot controls, theme, omnibar and URL parameters, flow-map subtitles, `/files`. 135 tests (desktop + phone), ~1.2 min locally. They found one bug: `/nyc`'s flow map said "1001k total" (4-7pm, leaving), now "1.00M" via a shared `lib/format.ts` `fmtCount`.

## Goal

Today CI runs 38 vitest unit tests, the type checks and the production build; nothing loads a page. A Playwright suite in `www/e2e/` should catch what CIC on one page misses: another page broken by a shared change, a section that throws while drawing, a URL param that stopped round-tripping, a Worker route that stopped injecting its tags.

## Harness

- **Target: `wrangler dev`** (port 3848, `wrangler.jsonc`'s `dev.port`) serving the built `dist/` through the Worker, not `vite preview`. The Worker injects each route's and each `?p=` section's `<title>` / `og:*` tags, renders `/og/*.png`, and serves `/api/files/*` from R2, so tests of those need it. `wrangler dev` runs locally with no Cloudflare credentials (checked 2026-12-22).
- **`BASE_URL`** overrides the target, as in ctbk and path: `BASE_URL=http://localhost:3847` for the Vite dev server (Worker-dependent tests skip), `BASE_URL=https://hbt.hccs.dev` for the post-deploy smoke run.
- **WebGL:** Chromium launches with `--use-angle=swiftshader --enable-unsafe-swiftshader`. Headless Chromium then gets WebGL 2 and draws the MapLibre maps in full (checked 2026-12-22), so map tests and screenshots need no headful browser or xvfb.
- **Local R2:** `wrangler dev`'s R2 starts empty. `e2e/seed-r2.sh` puts `e2e/fixtures/files/**` (`data/reverse.{json,parquet}`, copied from `data/`, and a one-page `raw/2024/sample.pdf`) into the local `hbt` bucket; the Playwright `webServer` command runs it before `wrangler dev`. `files.spec.ts` skips on any other target (`seededR2` in `fixtures.ts`).
- **Projects:** `desktop` (1440×900, Chromium) runs everything; `phone` (`devices['Pixel 7']`) runs tests tagged `@phone`: page loads and layout, the maps' toggles, `/files`.
- **Types:** `tsconfig.e2e.json` (referenced from `tsconfig.json`, so `tsc -b` and `pnpm build` check it) covers `e2e/` and `playwright.config.ts`.
- Tests read routes and sections from `src/lib/pages.ts` and `src/lib/sections.ts`, so a new section is covered without editing the tests.
- `pnpm test` (vitest) excludes `e2e/`; ESLint's `react-hooks/rules-of-hooks` is off there (Playwright fixtures call `use()`).
- Assertions follow the global testing rules: exact equality on parsed structures (section id lists, meta-tag maps, URL search strings), not substring checks.

## Coverage

| File | What it checks |
|---|---|
| `pages.spec.ts` | Each route mounts with no page errors or console errors; its sections appear in `PAGE_SECTIONS` order; each section's chart has traces or its map has a canvas; on phones, nothing overflows the viewport horizontally |
| `route-meta.spec.ts` | Each route's and each `?p=` section's `<title>`, description and `og:*` tags in the served HTML (no JS); `og:image` returns a 1200×630 PNG |
| `section-spy.spec.ts` | A `?p=` link lands on its section (parked under the viewport top; a page's last section, which the page ends too soon to park, at the bottom); scrolling names the section in view; `?p=<id>` becomes `?p=<code>`; `p 1`…`p 6` jump |
| `url-state.spec.ts` | Each of the 49 toggles on `/`, `/nyc` and `/history` writes exactly its param (`[section, button, param, value]` table), presses, adds no history entry, and survives a reload; an invalid value falls back to the default; `/nyc`'s two year sliders share `?y=` |
| `year-player.spec.ts` | On Playwright's fake clock (paused after load): ▶ at the latest year restarts at 2014 and steps; from 2022 it loops through the latest year back to 2014; `y` plays / pauses; `[` / `]` step; both sliders follow |
| `plot-controls.spec.ts` | `/nyc`'s hourly figure: stacked bars by mode with labels inside; `hm=l` lines; `hv=p` shares summing to 1 per hour; `hn=0` / `hn=o` (24 totals above); a legend click solos, or with `hl=h` highlights (others at 0.4) |
| `theme.spec.ts` | Shift+T cycles dark → light → system → dark (`?T=` and `<html data-theme>`), and the plots' ink follows; SpeedDial's "Cycle theme" sets `?T=l` |
| `omnibar.spec.ts` | A section's title jumps to it; on each page, every param in "URL parameters" has a label; the dialog marks params canonical / absent / malformed / unknown; a value label ("Leaving the CBD") finds the four direction params |
| `flow-map.spec.ts` | Both maps' subtitles (direction, period, total, year) for 7 URLs, with a map canvas and no errors; the maps' own toggles change them |
| `assets.spec.ts` | The entry script is served as JavaScript; a missing `/assets/*` file is a `404` with `no-store` (`@smoke`); a lazy chunk that 404s once reloads the page, which then draws |
| `files.spec.ts` | `/files` and `/files/data/` listings; Parquet: summary, pager, first rows, filter (`?q=`), sort (`?sort=-persons`), breadcrumb back; JSON tree (270 records); the PDF draws its page |

## CI

In `deploy-worker.yml`, between the type checks and the deploy: install Playwright's Chromium (`--with-deps`), then `pnpm e2e`, whose `webServer` builds, seeds local R2 and starts `wrangler dev`. After the deploy, `e2e/await-deploy.sh` waits (up to 4 min) until production's HTML names this build's entry script and every `dist/assets/*` file comes back as itself, for 30 s straight (requests can still reach machines on the old build after one clean check), then `BASE_URL=https://hbt.hccs.dev pnpm e2e --grep @smoke` checks that production loads. On failure, the HTML report and traces upload as an artifact (14 days). The job runs on `ubuntu-24.04`: `ubuntu-latest` is 26.04, where Playwright 1.58 has no Chromium build.

## As done

- **Not covered: hovering a flow-map ribbon.** The maps don't expose their MapLibre instance, so a hover test would aim at hard-coded pixels of a software-WebGL render. Subtitles and toggles are tested instead.
- **The fake clock keeps time with the wall clock until `pauseAt`**, and it fakes `requestAnimationFrame` too: each 900 ms step replays ~1 s of map and chart frames. Unpaused, a loaded machine played extra years between steps; one 13-step test overran 30 s. The player tests pause after load, poll each read (React commits on a `MessageChannel`, outside the fake clock), and take at most 4 steps each.
- **The first post-deploy smoke run caught a real bug** (run #51095939165). It started inside the seconds the deploy took to reach the runner's edge: the new HTML loaded, its lazy `App-*.js` didn't exist there yet, and the asset server's SPA fallback answered with `index.html`, `200`, and (as for every `/assets/*` response in production, not in `wrangler dev`) `cache-control: public, max-age=31536000, immutable`. A browser in that window would keep HTML as that chunk for a year. Now `/assets/*` runs the Worker first, which turns a fallback into `404` + `no-store`; the app reloads when a lazy chunk fails (`vite:preloadError`, which also rescues tabs left open across a deploy); and the smoke run waits for the deploy.
- **The next deploy's smoke run (#51161648354) showed the deploy isn't atomic across an edge's machines.** `await-deploy.sh` saw every file served 38 s after the deploy, yet for the next ~25 s the browser's requests for a new chunk still 404'd now and then. So the wait now requires 30 s of clean checks, and the app's reloads back off (2, 4, 8, 16, 32 s, then stop) rather than stopping after one, which would leave a visitor whose reload also hit an old machine with a blank page.
- A directory link in the listing goes to `/files/data/`, the breadcrumb to `/files/data`; both load the same view.
