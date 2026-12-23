# Hub Bound Travel Data

Analysis and visualization of [NYMTC's "Hub Bound Travel" reports][NYMTC HBT] — vehicle and passenger volumes into Manhattan's Central Business District (below 60th St), 2014–2024.

**Live site: [hbt.hccs.dev](https://hbt.hccs.dev)**

Reports are also mirrored in [Hudson County Complete Streets]' [Google Drive][gdrive].

## Charts

Screenshots of [hbt.hccs.dev][live], re-rendered after each deploy ([how](#readme-screenshots)); each opens its live view.

### [NJ crossings][live]

| NJ→NY (entering, 8-9am) | NY→NJ (leaving, 5-6pm) |
|:-:|:-:|
| [![NJ→NY flow map][scrn-map-nj-ny]][map-nj-ny-live] | [![NY→NJ flow map][scrn-map-ny-nj]][map-ny-nj-live] |

Geographic Sankey of CBD crossings and ferry routes. Ribbon widths are proportional to passenger counts; flows merge/split at the ferry interchanges. Hovering or pinning a flow brings it to the top of the z-stack persistently.

[![NJ→NY passengers by mode/crossing][scrn-bubble]][bubble-live]

### [All sectors][nyc-live]

| NYC-wide CBD flows | Persons entering the CBD by hour |
|:-:|:-:|
| [![NYC-wide CBD flows][scrn-nyc-map]][nyc-map-live] | [![Persons entering the CBD by hour][scrn-nyc-hourly]][nyc-hourly-live] |

### [History][history-live]

| People entering the Hub, 1932–2024 | Leaving the Hub in the morning peak |
|:-:|:-:|
| [![People entering the Hub, 1932–2024][scrn-history]][history-live] | [![People leaving the Hub in the morning peak][scrn-history-reverse]][history-reverse-live] |

## Data

12 normalized JSON files extracted from NYMTC Appendix I, II, and III Excel workbooks, totaling ~134k records, each with a Parquet copy (`data/<name>.parquet`). All extractions are idempotent, DVX-tracked, and cached to R2. Both formats are browsable at [hbt.hccs.dev/files/data](https://hbt.hccs.dev/files/data), and download from `https://hbt.hccs.dev/api/files/get?path=data/<file>` (e.g. DuckDB: `FROM 'https://hbt.hccs.dev/api/files/get?path=data/reverse.parquet'`).

| File | Records | Source | Description |
|------|---------|--------|-------------|
| `crossings.json` | 528 | Tables 14A-C, 15A-C | NJ sector per-crossing volumes by mode, direction, time period |
| `modes.json` | 165 | Quick Reference Table | NJ sector day volumes by mode |
| `vehicles.json` | 2,158 | Tables 16-17 | All 4 sectors, per-crossing motor vehicle + bus counts |
| `bus_passengers.json` | 1,191 | Tables 18-19 | All 4 sectors, local/express bus passenger counts |
| `hourly.json` | 8,736 | Tables 21A-27 | Hourly profiles by mode, sector, and aggregate category |
| `peak_accumulation.json` | 148 | Tables 21B-23B | Peak persons in Manhattan Hub, 1973–2024 |
| `appendix_iii.json` | 17,606 | AppendixIII A-F | Sector-level hourly data (bus, subway, rail, ferry) |
| `appendix_iii_detail.json` | 102,581 | AppendixIII B-G | Per-facility/line hourly data (subway lines, rail, roads, bikes) |
| `history.json` | 809 | AppendixI Table 1A | 24hr persons by mode and by sector, and motor vehicles by sector, 1932–2024 |
| `employment.json` | 34 | AppendixI Table 3 | Persons entering (24hr, 7–10 AM, 8–9 AM) vs. jobs in the Hub, 1991–2024 |
| `crowding.json` | 398 | AppendixI Table 8 | 8–9 AM sq ft per transit rider by sector and mode, 2004–2024 (merged across reports) |
| `reverse.json` | 270 | AppendixI Table 12 | Persons leaving the Hub 7–10 AM (against the morning flow) by sector and by mode, 2004–2024 (merged across reports; 2018 from the 2022 report, whose rows add up) |

See [`specs/extraction.md`] for full schema documentation and extraction notes.

The first 2024 release's Table 1A put persons in the 2024 motor-vehicle column; NYMTC's corrected release (Dec 4, 2026), which `2024/` now holds, fixed it. `extract.py` still checks Table 1A's vehicles against Table 16 and takes Table 16's sums (tagged `source: "Table 16"`) wherever they differ by more than 1%, so either release extracts the same.

## Visualizations

The [web app][live] has 6 interactive views on the main pages, plus 3 on [`/history`][history-live] — the charts are [pltly]'s SVG charts (Plotly's figure format, drawn as SVG by React, without plotly.js); the flow map uses [MapLibre GL] + [geo-sankey]:

| Chart | Description | Controls |
|-------|-------------|----------|
| **Unified Chart** | NJ→NY crossings: bubble scatter, grouped bars, stacked %, recovery index | View, direction, time period, granularity, palette |
| **Flow Map** | Geographic Sankey ribbons over a basemap of NJ↔Manhattan, width-proportional to passengers per crossing/mode (incl. multi-source ferry network) | Direction, time period, year, inline-legend, geo-scale, width-scale, hover-padding |
| **Hourly Profile** | CBD entries/exits by hour, stacked or as lines | Mode vs sector, direction, # / % of each hour, year (2012–2024, shared with the flow map) |
| **Mode Share** | Daily persons by mode across years, stacked or as lines | # / % of each year, direction |
| **Sector Vehicles** | Motor vehicles by sector: stacked, grouped or lines | # / % of each year, direction, time period |
| **Peak Accumulation** | 50-year timeline of max persons in Manhattan Hub | # / % of each series' peak |

On [`/history`][history-live]:

| Chart | Description | Controls |
|-------|-------------|----------|
| **People entering the Hub, 1932–2024** | Stacked area of 24hr entries; survey years ticked along the bottom, the spans between them faded. Expandable notes on methods and history | By mode / by sector / motor vehicles, total vs. % |
| **Jobs vs. people entering / leaving** | Jobs and crossings (24hr, AM or PM peak period and hour) indexed to 2019; jobs since 2021 are NYMTC forecasts; 1999's peak counts were lost on 9/11 | Entering (Table 3, 1991–) / leaving (Table 21A, 2012–) |
| **Room per rider** | 8–9 AM sq ft per transit rider; 2020 sits above an axis break (at the same scale when it fits in 30% of the plot's height, else smaller), or off the top | By sector / by mode, sector and mode filters, y-axis fit / from 0, axis break / clip 2020 |

The charts share their controls and axes: a stacked / grouped / lines toggle (icons from [path]'s, same shapes), # / %, hover labels with both, compact y ticks ("30k", "1.5M"), and hour and year ticks thinned to fit the plot's width, unrotated (all from [pltly]'s plot kit). Bars carry value labels ("17k", "40%") inside each segment where they fit (turned 90° when bars are too narrow to cross), or above each bar (stacked: each total; grouped: rotated 90° when narrow). On bars too narrow even for that, as on a phone, labels above go to the tallest bars first, wherever they clear their neighbors, so the peaks get theirs; a label option that can't show anything at the current width is disabled. Labels too small to read are dropped. Clicking a legend item either solos it (the others hide) or highlights it (the others fade to 40%), per a SOLO / HIGHLIGHT toggle on each chart. The 1hr / 3hr / day buttons say which hours they cover ("Peak hour: 8-9am", "Peak period: 7-10am"). The flow map highlights on hover and pins on click, with the most recently engaged flow drawn on top. Both maps zoom on scroll only once clicked (until then, scrolling moves the page and the map says so), and let go on a click elsewhere or once the page scrolls on. Toggle buttons are icons with tooltips; Shift+I, or the speed dial's "Aa", switches every button on the site to text (kept per browser).

Charts without a time axis share one year per page (`?y=`, default the latest), so moving the hourly profile's year slider moves the flow map's too. Each chart is a section: scrolling updates `?p=` (`/nyc?p=h` is the hourly profile; `p 1`…`p 6` jump between them), opening a `?p=` link lands on that chart, and links to the hourly profile, mode share and sector charts preview as a card of that chart in the linked state (`/og/nyc/{h,d,s}.png`, rendered by the Worker).

Every page has a header linking the others, and keyboard actions via [use-kbd]: `g j` / `g s` / `g h` / `g f` go to NJ crossings / all sectors / history / data, `shift+t` cycles the theme, and each chart registers its own (e.g. `c b`: room per rider on buses, by sector). `⌘K` opens the command palette; `?` lists all bindings.

## Extraction

```bash
pip install -e .
./extract.py extract    # Extract all tables → data/*.json
./extract.py parquet    # data/*.json → data/*.parquet
dvx push                # Push to R2 cache
```

Requires the source Excel files in `data/source/` (see `.dvc` files for provenance).

## Web app

```bash
cd www
pnpm install
pnpm dev                # Dev server on port 3847
```

### README screenshots

The images [above](#charts) are `hbt.hccs.dev/scrns/<name>.png`, served by the Worker from R2 (`hbt/scrns/`). After each deploy, [`scrns.yml`] renders them from production with [scrns] (the `scrns/*` entries in [`www/scrns.config.ts`]: one page section each) and overwrites them; the Worker serves them `no-cache`, so GitHub's image proxy picks up new ones. To render them locally (into `www/tmp/readme-scrns/`), or render and upload them with an R2 token that can write the bucket:

```bash
cd www
scripts/readme-scrns.sh -n   # render only
scripts/readme-scrns.sh      # render, upload (R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, CLOUDFLARE_ACCOUNT_ID), check production serves them
```

## New-report watcher

A daily [cron trigger] on the `hbt-www` Worker ([`worker/nymtc.ts`], 12:00 UTC) checks the [NYMTC page][NYMTC HBT] for the 2025 report and posts to #hbt-data-bot as the "HBT Data" Slack app ([`slack-manifest.yml`], icon at `www/public/slack/icon.png`). Quiet days stay quiet: one "Watching NYMTC…" thread holds a running log reply, and each check appends a line to it and bumps the thread's "Polled Nx, last …" (edits, which notify no one). Anything worth noticing is a new top-level post: ⚠️ when the page can't be fetched or no longer lists the 2024 report, and 🚀 when the 2025 report appears, after which the watcher goes quiet. Posts don't unfurl links. It used to be a GitHub Actions workflow, which GitHub disabled after 60 quiet days (Jul–Dec 2026).

```bash
cd www
pnpm test                                     # vitest, incl. `worker/nymtc.test.ts`
pnpm exec wrangler dev --test-scheduled       # port 3848; then:
curl 'localhost:3848/cdn-cgi/handler/scheduled?cron=0+12+*+*+*'  # one real check, logged in Slack
```

The bot token is the Worker secret `SLACK_BOT_TOKEN`; `wrangler dev` reads it from `www/.dev.vars`.

[cron trigger]: https://developers.cloudflare.com/workers/configuration/cron-triggers/
[`worker/nymtc.ts`]: www/worker/nymtc.ts
[`slack-manifest.yml`]: slack-manifest.yml

## License

Data sourced from publicly available [NYMTC Hub Bound Travel reports][NYMTC HBT].

[NYMTC HBT]: https://www.nymtc.org/hub-bound-travel
[Hudson County Complete Streets]: https://hudcostreets.org
[gdrive]: https://drive.google.com/drive/folders/16YYlcHoCA3scyvCNXfBKEf0P_41IRpJS
[live]: https://hbt.hccs.dev
[history-live]: https://hbt.hccs.dev/history
[path]: https://github.com/hudcostreets/path
[pltly]: https://github.com/runsascoded/pltly
[use-kbd]: https://github.com/runsascoded/use-kbd
[MapLibre GL]: https://maplibre.org/
[geo-sankey]: https://github.com/runsascoded/geo-sankey
[`specs/extraction.md`]: specs/done/extraction.md
[nyc-live]: https://hbt.hccs.dev/nyc
[map-nj-ny-live]: https://hbt.hccs.dev/
[map-ny-nj-live]: https://hbt.hccs.dev/?d=nynj
[bubble-live]: https://hbt.hccs.dev/?p=c
[nyc-map-live]: https://hbt.hccs.dev/nyc?p=f
[nyc-hourly-live]: https://hbt.hccs.dev/nyc?p=h
[history-reverse-live]: https://hbt.hccs.dev/history?p=o
[scrn-map-nj-ny]: https://hbt.hccs.dev/scrns/map-nj-ny.png
[scrn-map-ny-nj]: https://hbt.hccs.dev/scrns/map-ny-nj.png
[scrn-bubble]: https://hbt.hccs.dev/scrns/bubble.png
[scrn-nyc-map]: https://hbt.hccs.dev/scrns/nyc-map.png
[scrn-nyc-hourly]: https://hbt.hccs.dev/scrns/nyc-hourly.png
[scrn-history]: https://hbt.hccs.dev/scrns/history.png
[scrn-history-reverse]: https://hbt.hccs.dev/scrns/history-reverse.png
[`scrns.yml`]: .github/workflows/scrns.yml
[`www/scrns.config.ts`]: www/scrns.config.ts
[scrns]: https://github.com/runsascoded/scrns
