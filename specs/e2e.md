# e2e: headless-browser tests before each deploy

## Status

- [x] Phase 1: harness, page loads (desktop + phone), Worker-injected meta and OG cards, section spy. 50 tests, ~16 s locally. They found one bug: `/` scrolled sideways on desktop (the logo legend's connector `<svg>` had no width, so it was 300px, past the 150px legend), fixed.
- [ ] Phase 2: CI gate in `deploy-worker.yml`; a post-deploy smoke run against production
- [ ] Phase 3: URL state, year player, legends and labels, theme, omnibar and URL parameters, flow-map hover, `/files`

## Goal

Today CI runs 38 vitest unit tests, the type checks and the production build; nothing loads a page. A Playwright suite in `www/e2e/` should catch what CIC on one page misses: another page broken by a shared change, a section that throws while drawing, a URL param that stopped round-tripping, a Worker route that stopped injecting its tags.

## Harness

- **Target: `wrangler dev`** (port 3848, `wrangler.jsonc`'s `dev.port`) serving the built `dist/` through the Worker, not `vite preview`. The Worker injects each route's and each `?p=` section's `<title>` / `og:*` tags, renders `/og/*.png`, and serves `/api/files/*` from R2, so tests of those need it. `wrangler dev` runs locally with no Cloudflare credentials (checked 2026-12-22).
- **`BASE_URL`** overrides the target, as in ctbk and path: `BASE_URL=http://localhost:3847` for the Vite dev server (Worker-dependent tests skip), `BASE_URL=https://hbt.hccs.dev` for the post-deploy smoke run.
- **WebGL:** Chromium launches with `--use-angle=swiftshader --enable-unsafe-swiftshader`. Headless Chromium then gets WebGL 2 and draws the MapLibre maps in full (checked 2026-12-22), so map tests and screenshots need no headful browser or xvfb.
- **Local R2:** `wrangler dev`'s R2 starts empty. `e2e/seed-r2.sh` puts `e2e/fixtures/files/*` (a small JSON, Parquet and PDF) into the local `hbt` bucket before the run.
- **Projects:** `desktop` (1440×900, Chromium) runs everything; `phone` (`devices['Pixel 7']`) runs the page-load and layout tests.
- Tests read routes and sections from `src/lib/pages.ts` and `src/lib/sections.ts`, so a new section is covered without editing the tests.
- `pnpm test` (vitest) excludes `e2e/`; ESLint's `react-hooks/rules-of-hooks` is off there (Playwright fixtures call `use()`).
- Assertions follow the global testing rules: exact equality on parsed structures (section id lists, meta-tag maps, URL search strings), not substring checks.

## Coverage

| File | What it checks |
|---|---|
| `pages.spec.ts` | Each route mounts with no page errors or console errors; its sections appear in `PAGE_SECTIONS` order; each section's chart has traces or its map has a canvas; on phones, nothing overflows the viewport horizontally |
| `route-meta.spec.ts` | Each route's and each `?p=` section's `<title>`, description and `og:*` tags in the served HTML (no JS); `og:image` returns a 1200×630 PNG |
| `section-spy.spec.ts` | A `?p=` link lands on its section (parked under the viewport top; a page's last section, which the page ends too soon to park, at the bottom); scrolling names the section in view; `?p=<id>` becomes `?p=<code>`; `p 1`…`p 6` jump |
| `url-state.spec.ts` | Toggles write their params without adding history entries; a reload restores them; invalid values fall back to the default; `?y=` is shared across `/nyc`'s single-year charts |
| `year-player.spec.ts` | ▶ steps `?y=` and loops; `y` pauses; `[` / `]` step; the two `/nyc` sliders stay in sync |
| `plot-controls.spec.ts` | Legend solo / highlight, value labels, `#` / `%`, plot type |
| `theme.spec.ts` | SpeedDial's theme cycle sets `?T=` and re-themes the plots |
| `omnibar.spec.ts` | Section jumps; "URL parameters" lists the page's params; a value label finds its param |
| `flow-map.spec.ts` | Hovering a ribbon shows its tooltip; direction and time toggles change the title and total |
| `files.spec.ts` | `/files` lists the seeded files; Parquet opens as a table, JSON as a tree, the PDF renders a page |

## CI

In `deploy-worker.yml`, between the type checks and the deploy: cache and install Playwright's Chromium, build, seed local R2, `pnpm e2e`; on failure, upload the HTML report and traces. After the deploy, `BASE_URL=https://hbt.hccs.dev pnpm e2e --grep @smoke` checks that production loads. Target: under 4 minutes added.
