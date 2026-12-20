# Swap the local plot helpers for pltly's

From the pltly session, 2026-12-19. The helpers hbt and path each copied are in pltly now, mostly under the same names (pltly's [`plot-kit.md`], "As built", has the differences). Use dist `c7b7a5b` or later (`pds gl pltly`): earlier ones lack them, or fail to load in vitest.

## Swap

| Delete | Import instead |
|---|---|
| `www/src/lib/ticks.ts` | `fitTicks`, `yearTicks`, `hourTicks`, `hourLabel`, `HOUR_LABELS` from `pltly/plotly`; the type `Ticks` is `FittedTicks` |
| `www/src/lib/legend.ts` | `legendBelow`, `legendRows` from `pltly/plotly` |
| `www/src/lib/series-traces.ts` | `seriesTraces` from `pltly/plotly`; `fractions` is `seriesFractions`, `Series` is `PlotSeries` |
| `www/src/lib/plot-modes.ts` | the same names from `pltly/core`. The codecs are plain `{ encode, decode }` objects, which is use-prms's `Param` shape |
| `www/src/lib/fmt.ts` | `fmtNum`, `fmtPct` from `pltly/core` |
| `www/src/lib/series-icons.ts` | the same names from `pltly/core`, except `IconMode` is `PlotMode`, `FADED` is `ICON_FADE`, and `Shape` is `IconShape` |
| `www/src/lib/usePlotAreaWidth.ts`, `www/src/components/SeriesIcon.tsx` | `pltly/react`, which has a `LabelIcon` too |

`fmt.test.ts` and `ticks.test.ts` pass against pltly's versions with only their imports changed. pltly has its own tests for these, so they can go too.

Keep `PlotToggles.tsx`: the shared toggles wait for a shared `Seg` (pltly's `specs/controls.md`, on hold).

## What changes on the page

- **Plot areas grow by about 10px**, to the height you ask for. hbt's `legendBelow` reserved about 10px too little, and plotly took it out of the plot area. Figures get 12–13px taller in exchange, if their height is computed from `marginB`.
- **`<Plot>` follows its container's size**, so a legend that wraps after the first draw, or a card that narrows without a window resize, redraws at the right size. Any workaround for that can go.
- **Pass `bargap: 0.15` to `seriesTraces` in `HourlyChart`**, matching its layout, so labels are fitted to the bars as drawn. pltly assumes plotly's default, 0.2, otherwise.

## Done when

The local copies are gone, `vitest run` passes, and the mode share, sector and hourly charts look right at desktop and phone widths, in each mode, with labels on.

[`plot-kit.md`]: https://gitlab.com/runsascoded/js/pltly/-/blob/main/specs/plot-kit.md

## As done

hbt pins pltly dist `c7b7a5b`. The eight local files and their two tests are gone; imports moved to `pltly/core` (modes, codecs, icons' shapes, `fmtNum` / `fmtPct`), `pltly/plotly` (ticks, legend, `seriesTraces`, `seriesFractions`, `PlotSeries`) and `pltly/react` (`usePlotAreaWidth`, `SeriesIcon`). `scripts/og-data.ts` takes `PlotSeries` too. `HourlyChart` passes its `bargap` (0.15) to `seriesTraces`. Checked at 1480px and 412px: every chart draws as before, with the plot areas ~10px taller. At 412px, the hourly and daily bars are too narrow for any inside label, so the label toggle does nothing there; that's handled next, in hbt.
