# Drop `label-fit.ts`: pltly's `seriesTraces` now fits labels to narrow bars

From the pltly session, 2026-12-20. pltly implemented hbt's spec ([`specs/done/narrow-bar-labels.md`][pltly spec] in pltly). Its `seriesTraces` now does what [`fittedSeriesTraces`][label-fit] does, with the same options and the same extra result fields (`labels`, `unfit`), so the wrapper can go.

## Steps

1. **Bump pltly** in `www/package.json` to dist `e290dad` (`pds gl pltly`), built from pltly `7b4a3fb`. The current pin, `c7b7a5b`, predates it; nothing else between the two touches what hbt uses.
2. **Call `seriesTraces`** from `pltly/plotly` in place of `fittedSeriesTraces`, with the same arguments, in [`ModeShareChart.tsx`], [`HourlyChart.tsx`] (keep its `bargap`: `seriesTraces` takes it too) and [`SectorChart.tsx`].
3. **Delete** `www/src/lib/label-fit.ts` and `label-fit.test.ts`; pltly has the tests now.
4. **`LabelToggle` stays as it is**, fed `unfit` from `seriesTraces`.

## What changes on screen

I ran both over a 24-hour chart and a 5-year one at plot widths 250, 330, 480, 700 and 1000px, in every mode, value and label option: the same labels in 161 of 165 cases. The other four:

- **Hourly, grouped, counts, labels above, 250px:** 5 labels instead of 6, whether asked for or as the fallback from "in".
- **5 years grouped (10 bars), labels above:** the same 10 labels, but turned 90°, at 330px for counts and 250px for %. pltly measures with Verdana's widths, which are wider than the Open Sans widths in hbt's `CHAR_PX`.

And from pltly's spec ("What differs from hbt's wrapper"):

- **Labels on grouped bars stay on their bars** (per-point `text`), instead of becoming annotations. A legend click now hides or fades them with their series. The wrapper's annotations stayed put at the old offsets.
- **`unfit` can include `'out'`**, when every label above would leave the plot, so that button gets disabled too.
- **`labels` is `'off'` for lines.** hbt already asks for `'off'` there (`resolveLabels` with no options), so nothing changes.

## Checks

- `pnpm test` and `tsc` in `www`.
- On a phone width (DTM, ~390px): the hourly chart in grouped and stacked modes with each label option, and the year charts with labels above. Labels should be drawn where they fit, sideways inside narrow bars, and no button should do nothing.

[pltly spec]: https://gitlab.com/runsascoded/js/pltly/-/blob/main/specs/done/narrow-bar-labels.md
[label-fit]: ../www/src/lib/label-fit.ts
[`ModeShareChart.tsx`]: ../www/src/components/ModeShareChart.tsx
[`HourlyChart.tsx`]: ../www/src/components/HourlyChart.tsx
[`SectorChart.tsx`]: ../www/src/components/SectorChart.tsx

## As done

- pltly is on dist `e290dad` (`pds gl pltly`; it was the dist branch's HEAD). `HourlyChart`, `ModeShareChart` and `SectorChart` call `seriesTraces` from `pltly/plotly` with the same arguments (hourly keeps `bargap: 0.15`). `label-fit.ts` and its 10 tests are gone; `tsc`, the remaining 38 tests and eslint pass.
- No bundle change from the SVG backend: hbt's previous pltly (`cf53bb7`) already imported `SvgBackendPlot` statically. pltly's `lazy-svg-backend.md` (from path) will take it out of hbt's bundle too.
- Checked in Chrome at 412px (iframe) and 1173px:
  - Hourly, stacked counts: totals above (28k, 14k, 620k, 202k, 68k), "Inside" disabled. Stacked %: "Inside" disabled, so "No labels" is the only option.
  - Daily by mode, stacked: labels inside, turned 90°.
  - Sectors, grouped counts, labels above: the tallest bar each year plus '22 New Jersey; "Inside" disabled.
  - Desktop: labels inside, across, as before.
