# Move hbt's charts onto pltly's SVG backend, and drop plotly.js

From the pltly session (`~/c/js/pltly`), 2026-12-23.

## Done (2026-12-23)

pltly dist `4585811` (source `f877ff2`). Every chart renders `<SvgBackend>` (strict) through `src/components/Plot.tsx`, which also puts `figureOf` on `window` for e2e. The e2e tests and `scrns.config.ts` select the SVG DOM (`e2e/plot-dom.ts`), and plotly.js is gone.
- **Imports:** hooks come from `pltly/react/svg`, and types from `pltly/svg`: `Trace`, `Layout`, `AnnotationLayout`, `ShapeLayout`, `AxisLayout`, `LegendLayout`, `MarkerSymbol`. CrowdingChart's `symbol: string` is now `MarkerSymbol`. `autosize: true` is gone from every layout: SVG always fills its container, and the SVG `Layout` type has no `autosize`.
- **Removed:** `PlotlyProvider`, `src/plotly-basic.d.ts`, and the `plotly.js`, `@types/plotly.js` and `@types/react-plotly.js` packages. `.pds.json`'s entry is gone too, but that file is git-ignored.
- **Build:** there's no plotly chunk. plotly's 1,070 KB `index-basic` chunk is gone, and the App chunk grew 155 KB.
- **e2e:** all 142 pass against the built app under `wrangler dev`, as in CI.
  - What a chart drew comes from `figureOf`'s `data` / `layout`.
  - A solo shows as the traces with marks drawn (`drawnTraces`), and a highlight as the other groups' `opacity` (0.4).
  - Legend clicks go to `.pltly-legend-hit`.
  - The theme test reads `figureOf(el).layout.font.color`.
- **Compared with production (plotly) at 1440 px:**
  - Tick labels and legend entries match on `/`, `/?d=nynj`, `/?v=b`, `/nyc` (default, lines, percent), `/history` and `/history?cs=all`.
  - Hover rows match on the hourly chart, `/nyc`'s bubble chart, and both of CrowdingChart's panels.
  - So do `/`'s logo-legend highlight, the hourly chart's solo and highlight, and CrowdingChart's axis break.
  - A README screenshot (`scrns/history`) rendered from the new build matches production's.

### Fixed in pltly along the way

- **`fa084ab`:** an attribute that is `undefined` counts as unset (`defined()` in annotations and `mergePlotLayouts`). UnifiedChart's bus and car boxes pass `font: { size: undefined }` (`scatter-config.ts:560-580`) on desktop. On `dfa7d10` that drew them at `NaN`, so they piled up at the top left, and Chrome's `NaN` errors failed 3 e2e tests on `/`.
- **Not a bug:** `/`'s y axis looked like it was missing "40%". On plotly that label is in the DOM, yet computes to `display: none`: `margin.t` is 5, and plotly's `ticklabeloverflow: 'hide past div'` hides a label that would reach past the div's top. The SVG backend ports that rule, so both draw 0–35%.

### Fixed in hbt

- **A hand-edited `?gv=`** (below, "What still throws") blanked the page: with no error boundary, strict mode's throw unmounted the app. HistoryChart now clamps it to the slider's range, and something that isn't a number gives the default (20%). An e2e test (`url-state.spec.ts`) covers `-1`, `5` and `abc`; it failed before the fix.
- **Not fixed:** CrowdingChart's theoretical non-finite stub `x0` (below), since the data can't reach it.

## Where things stand

Every hbt chart validates against pltly's SVG schema in strict mode, in every state its UI reaches, as of pltly dist `dfa7d10` (source `f65f147`). The one exception is a hand-edited `?gv=` (below). On 12-23 pltly ran hbt `55da3ec`'s traces and layouts through the validator, using pltly's current helper output: 869 cases. They cover `seriesTraces` charts for every mode × value × `pctOf` × labels × width × theme × narrow, on year and hour axes, plus every UnifiedChart view, CrowdingChart's axis break, and the rest below.

Two things threw, and pltly now handles both:

| Chart | Attribute | Fixed in |
|---|---|---|
| UnifiedChart's default view (`/`: bubbles, entering, 1 hr, crossing, annotations on) | The bus and car boxes (`scatter-config.ts:560-580`) leave `arrowhead` at plotly's default 1, on zero-length arrows in `rgba(0,0,0,0)` | `f65f147`: any `arrowhead` passes on a fully transparent arrow. Plotly draws the arrow at its color's opacity, so nothing of it shows. It isn't drawn, but still pads the autoranges, as plotly's does |
| CrowdingChart, with a filter pair that matches no series (e.g. Staten Island + Bus, or Roosevelt Is. + Subway) | `yaxis.range` comes from an empty `Math.min` / `max` (`CrowdingChart.tsx:224-228`, `:327`): `[Infinity, -Infinity]`, or `[0, -Infinity]` from 0 | `4b9d087`: a range that isn't two finite values autoranges, as plotly's `getAutorangeDflt` does |

pltly's parity harness has configs shaped like both: "annotations: boxes on a hidden arrow (hbt Unified)", and "invalid range […] autoranges (hbt Crowding, no series matching)". They match plotly on both stock 2.35.3 and the fork, with the boxes 0 px apart.

hbt's earlier gaps, by commit:
- **Highlight:** `2ee6319` (`highlight`, NycBubbleChart's custom legend via `useTraceHighlight`).
- **Bubbles:** `e2e9328` (per-point `marker.size`, `sizemode` / `sizeref` / `sizemin`).
- **Entities and clicks:** `175bb36` (HTML entities, `clickmode`).
- **Stacked areas:** `9de09bc` (HistoryChart's `stackgroup` / `groupnorm`, and `line-ns` survey ticks).
- **Images:** `10b12ce` (`layout.images`, UnifiedChart's logos).
- **Path shapes:** `d127252` (CrowdingChart's tear: `type: 'path'`, `ysizemode: 'pixel'`).
- **Stacked panels:** `08c85a3` and `e0a2a74` (CrowdingChart's band: a stacked `yaxis2` without `overlaying`, `hoversubplots: 'axis'`, and pan / zoom per panel).

### What still throws

- **HistoryChart, from a hand-edited URL only.** The gap shapes' `opacity: 1 - gapShow` (`HistoryChart.tsx:55`, `:121`) leaves [0, 1] when `?gv=` is set past the slider's range. If `floatParam` reads garbage as `NaN`, that throws too; this wasn't checked. Plotly quietly falls back to opacity 1; strict mode throws, naming `layout.shapes[i].opacity`. If hand-edited URLs matter, clamp `gapShow` to [0, 1] where `?gv=` is decoded.
- **CrowdingChart, theoretically.** A flat segment exactly at `top === band[0]` makes `perYear` 0 and a stub's `x0` non-finite. That isn't reachable with the current data.

Everything else validates:
- **JobsChart:** dotted lines, `customdata`, `ticksuffix`, paper line shapes, `arrowhead: 0` notes.
- **PeakChart, ModeShareChart, SectorChart, ReverseChart:** `seriesTraces` plus `chartLayout`.
- **HourlyChart:** the same, on a category x with `bargap`.
- **NycBubbleChart:** bubbles, `hovermode: 'x'`, `clickmode`, `customHover` and `highlight` through JitteredPlot.
- **UnifiedChart's other views:** bar, pct-bar with `barnorm: 'percent'` and inside text, recovery, `?A`, `clean`, the repel annotations, and the narrow-screen `&lt;`.

PlotToggles and LogoLegend draw no `<Plot>`; JitteredPlot passes its props through.

## The bump changes nothing on plotly

hbt pins pltly `6a6a7ca`, a dist of source `6c024e4`. Of what changed since, these touch what hbt uses:
- **Fitted ticks** (`<Plot>`, `d7f59d2`): these apply only to x axes where the app sets none of `tickmode`, `tickvals`, `ticktext`, `dtick` and `nticks`. Every hbt chart sets them (`yearTicks` / `hourTicks` with `tickmode: 'array'`, or UnifiedChart's `dtick: 1`), so no ticks change.
- **`yearTicks`** (`6aa437f`): returns no ticks for an empty range, instead of throwing.
- **Types:** `pnpm check-consumer` on hbt gives 0 type errors on `6a6a7ca` and 0 on this build.

So the bump can land on its own, ahead of the flip.

## Plan

1. **Bump** to dist `dfa7d10`: `pds gh pltly -r dfa7d10`.
2. **Flip to `SvgBackend`.** Each chart imports `Plot` from `pltly/react` directly, and JitteredPlot imports its `PlotProps` type from there too. Add a wrapper (e.g. `src/components/Plot.tsx`) that renders `<SvgBackend>` from `pltly/react/svg` (strict, the default), and point the charts' imports at it. It's also the one place to expose `figureOf` for e2e (below). `pltly/react` imports plotly's types, so the charts can't keep importing it once plotly.js is gone.
   - **Other imports:** everything else hbt takes from `pltly/react` is also exported by `pltly/react/svg`: `useBreakpoints`, `useContainerWidth`, `usePlotAreaWidth`, `useTheme`, `useTraceHighlight`, `useCustomHover`, `SeriesIcon` and their types. `pltly/plotly` (`seriesTraces`, `yearTicks`, `hourTicks`, `themedLayout`, `legendBelow`, `repelLabels`, …), `pltly/mobile` and `pltly/core` are already plotly-free.
   - **Props:** every prop hbt passes is accepted: `soloMode`, `fadeOpacity`, `style`, `highlight`, `customHover`, and `config: mobileSafeConfig()`. In that config, `scrollZoom: false` and `doubleClick: false` apply, and `displayModeBar` and `doubleClickDelay` are ignored.
   - **All at once:** every chart validates, so they can all flip together. path skipped the `?plotly` review flag and compared against `main`'s dev server instead.
3. **Port the e2e tests** to SVG's DOM (below). The assertions stay the same; only how the tests find things changes.
4. **Remove plotly.js:**
   - `src/App.tsx:4`, `:104`, `:186`: `PlotlyProvider` (with its `deferAutoMargin`) and the `plotly.js/lib/index-basic.js` loader.
   - `src/plotly-basic.d.ts`: the `plotly.js/basic` and `plotly.js/lib/index-basic.js` shims.
   - `package.json`: `plotly.js` (the fork), `@types/plotly.js`, and `@types/react-plotly.js` (already unused). Also `.pds.json`'s `plotly.js` entry.
   - **Type imports from `plotly.js`:**
     - CrowdingChart, HistoryChart, JobsChart: `Annotations`, `Layout`, `PlotData`, `Shape`.
     - PeakChart; HourlyChart, ModeShareChart, ReverseChart, SectorChart: `Layout`.
     - JitteredPlot; NycBubbleChart `:13`, plus its inline `import('plotly.js').Data` at `:163`.
     - UnifiedChart `:3`, `:209`; `lib/plot-layout.ts:1`.

     Use `pltly/svg`'s `Trace`, `Layout`, `AnnotationLayout`, `ShapeLayout`, `AxisLayout`, `LegendLayout` instead, and `SvgBackendProps` (from `pltly/react/svg`) for JitteredPlot. Those are the types `SvgBackend` checks, so the compiler catches what strict mode would. For example, CrowdingChart's `symbol: string` narrows to `MarkerSymbol`.
   - Docs: `www/README.md:8`, `:45` and `README.md:60`, `:79`, `:141` mention Plotly.js.
   - **Check:** the build has no plotly chunk, and the type check passes with plotly.js uninstalled. pltly's `test/no-plotly` is a small app that does both.
   - vite.config, the tsconfigs, the worker and `scripts/og-data.ts` have nothing plotly-specific: they import only `pltly/plotly` types, which are plotly-free.

## e2e selectors

SVG has no graph div with `data` / `layout`. `figureOf(el)` (from `pltly/svg`) gives what a plot last drew: `data` and `layout`, given an element inside the plot or around it. A page can't import it, so have the wrapper put it on `window` (path: `window.figureOf = figureOf` in its wrapper, read through `e2e/plot-dom.ts`). Its `data` is from before legend fades and solo hides.

| Where | plotly | SVG |
|---|---|---|
| `fixtures.ts:30-31` | `.js-plotly-plot` with `data.length > 0` | `.pltly-svg-plot` whose `figureOf(el).data.length > 0` |
| `omnibar.spec.ts:27`, `section-spy.spec.ts:45,56`, `theme.spec.ts:23,41` | `#… .js-plotly-plot` visible | `#… .pltly-svg-plot` |
| `plot-controls.spec.ts:12-19` | `gd.data` (name, type, mode, textposition, opacity, y), `gd.layout` (`barmode`, `yaxis.title.text`, `annotations`) | `figureOf(el).data` / `.layout` |
| `plot-controls.spec.ts:61,65` | `#hourly .legendtoggle` | `#hourly .pltly-legend-hit` (one per item, in legend order) |
| `plot-controls.spec.ts:62-66` | after a solo, the others' `visible: 'legendonly'` in `gd.data` | a hidden trace `i` draws no `g.pltly-bars[data-trace="i"]` / `g.pltly-scatter[data-trace="i"]`, and its `.pltly-legend-item` is faded; `figureOf`'s `data` doesn't show the solo |
| `theme.spec.ts:17` | `gd.layout.font.color` | `figureOf(el).layout.font?.color` (the layout as given); colors it leaves unset come from CSS variables, in `figureOf(el).themeColors` |
| `scrns.config.ts:40` | `.js-plotly-plot .main-svg` | `svg.pltly-svg` |

## When something throws

Strict mode throws `UnsupportedFeatureError`, naming the attribute (e.g. `layout.shapes[3].opacity (value 1.5)`). Don't work around it in hbt: message the pltly session with the chart, the error, and the `file:line` that sets it. It comes back as a pltly fix and a dist SHA.

## Acceptance

Per chart, compared with plotly:
- the same tick labels;
- the same legend entries, in the same order;
- the same hover rows;
- the same interactions: hover, pin, solo, highlight, NycBubbleChart's custom hover, and CrowdingChart's per-panel hover.

The pixels needn't match. The e2e suite passes with every chart on SVG, and the build has no plotly.js.
