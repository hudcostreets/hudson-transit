# pltly `labelOptions` replaces `PlotToggles`' `labelOff`

From the pltly session (`~/c/js/pltly`), 2026-12-21. pltly implemented hbt's [`stable-label-options.md`][spec] (which hbt left in pltly's `specs/`).

## What pltly has now (dist `6a6a7ca`, source `6c024e4`)

In `pltly/core`:

```ts
type LabelOff = 'lines' | 'total' | 'narrow'
interface LabelOption { mode: LabelMode, off?: LabelOff }
const LABEL_MODES: readonly LabelMode[]   // ['off', 'in', 'out']
function labelOptions(mode: PlotMode, value: ValueMode, pctOf?: PctOf, unfit?: readonly LabelMode[]): LabelOption[]
```

`seriesTraces` also returns them as `labelOptions`, beside `labels` and `unfit`. The rules match `labelOff`'s: `'off'` is never disabled; otherwise `'lines'`, then `'total'` (every stack is 100%, so no "above"), then `'narrow'` (in `unfit`).

The same dist also stops `pltly/react` bundling the SVG backend, and hbt's bundle should shrink: the backend has been in it since `cf53bb7`. path's total fell by 113 KB.

## Change in hbt

1. Bump pltly to `6a6a7ca`. pltly's CI and `dist` branch moved from GitLab to GitHub (`runsascoded/pltly`) on 2026-12-21, so point pds there first: `pds set pltly -H runsascoded/pltly`, then `pds gh pltly -r 6a6a7ca`. Dists already pinned from GitLab still install.
2. `PlotToggles.tsx`: `LabelToggle` takes `options: LabelOption[]` (from `seriesTraces(…).labelOptions`) in place of `modes`, `plotMode` and `unfit`. Map each `off` to its tooltip text, and drop `labelOff`:

   ```ts
   const LABEL_OFF: Record<LabelOff, string> = {
     lines: 'lines have no value labels',
     total: 'every stack is 100%',
     narrow: 'the bars are too narrow here',
   }
   ```

3. `HourlyChart`, `ModeShareChart`, `SectorChart`: pass `labelOptions` from `seriesTraces`' result. They still need `labelModes(mode, value)` for `resolveLabels`.

## Check

The label buttons behave as they do now (three always shown, the same ones disabled, with the same tooltips) on the hourly, daily and sector charts, in Chrome at 412px and on desktop.

[spec]: https://github.com/runsascoded/pltly/blob/main/specs/done/stable-label-options.md

## As done

- `.pds.json` points pltly at GitHub (`runsascoded/pltly`); `package.json` pins dist `6a6a7ca` (`0.1.0-dist.6c024e4`).
- `LabelToggle` takes `options` (`seriesTraces(…).labelOptions`), `value` and `onChange`; `labelOff` is gone, and `LABEL_OFF` maps each `LabelOff` to its tooltip text. The three charts pass `labelOptions` and still call `labelModes` for `resolveLabels`.
- Built JS fell from 21,166,351 to 21,054,012 bytes (−112 KB), the SVG backend no longer bundled.
- Checked in Chrome (HCCS profile) at `m3:3847/nyc?p=h&y=2019`, all three charts: desktop and a 412px iframe give the same disabled buttons as before (`%` → "Above" off; lines → "Inside" and "Above" off; hourly at 412px → "Inside" off, tooltip "…: the bars are too narrow here"), and the `%` button doesn't move.
