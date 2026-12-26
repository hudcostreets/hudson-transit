# Plot toggles: pltly's options, hbt's `Toggle`

From the pltly session (`~/c/js/pltly`), 2026-12-26.

## Context

pltly's plot kit (fitted ticks, `seriesTraces`, `legendBelow`, the plot modes and their icons) came from hbt and path on 2026-12-19, except the toggles, which waited for a shared toggle component. tk has since built it as `tk-toggle`, from hbt's `www/src/components/Toggle.tsx`.

Rather than toggle components, which would tie pltly to tk, pltly now gives each toggle's **options**, in the shape `tk-toggle` takes, `{ value, label, icon?, tip?, disabled? }`, built from hbt's `PlotToggles.tsx`: the same text, icons and tips. They're in `pltly/react` and `pltly/react/svg` (`src/react/plot-toggles.tsx`):

| hbt (`PlotToggles.tsx`) | pltly |
|---|---|
| `ModeToggle`'s options | `modeToggleOptions(modes)` |
| `ValueToggle`'s | `valueToggleOptions({ pctOf, pctLabel })` |
| `LabelToggle`'s, and its local `LabelIcon` | `labelToggleOptions(labelOptions)` (and `LabelIcon`, the same drawing) |
| `LegendModeToggle`'s pair | `legendModeToggleOptions(plotMode, colors)` |

The text tables (`MODE_TEXT`, `MODE_TIPS`, `LABEL_TEXT`, `LABEL_TIPS`, `LABEL_OFF`, `LEGEND_TEXT`, `LEGEND_TIPS`) are exported too, for anything that needs them outside a toggle.

## Requirements

- Bump `pltly` in `www/package.json` to `https://github.com/runsascoded/pltly#ed6fa5158dd71508b46964294cd23125f0ba63a3`. pltly's `check-consumer` found no new type errors or failing unit tests in `www/` from this build.
- **Rename `ToggleOption.tooltip` to `tip`** in `www/src/components/Toggle.tsx` (and its uses). That's `tk-toggle`'s name and pltly's, so pltly's options go straight in, and a later move to `tk-toggle` is a swap of components.
- In `PlotToggles.tsx`, build each toggle's options with pltly's functions and delete the local tables and `LabelIcon`:
  ```tsx
  import { labelToggleOptions, legendModeToggleOptions, modeToggleOptions, valueToggleOptions } from 'pltly/react/svg'

  export function ModeToggle({ modes, value, onChange }: …) {
    if (modes.length < 2) return null
    return <Toggle options={modeToggleOptions(modes)} value={value} onChange={onChange} className="mode-toggle" />
  }
  ```
  - Keep what's hbt's own: `ModeToggle` drawing nothing for one mode, `LegendModeToggle`'s one-button `'switch'` variant (it can use `LEGEND_TEXT` / `LEGEND_TIPS` from pltly), the classes, `useControlStyle`.
  - pltly's options leave `disabled` out where hbt's set `disabled: false`; same behavior.

## Implementation notes

- Import from `pltly/react/svg`, as `PlotToggles.tsx` already does for `SeriesIcon` (it has no plotly.js imports).
- Optional, later: adopt `tk-toggle` itself (path's `specs/tk-toggle.md` is the recipe, with a site-wide icons/text setting replacing `useControlStyle`). Not needed for this spec.

## Acceptance criteria

- Every plot's toggles look and behave as before: the same icons, text in text mode, tips, and disabled label options with their reasons.
- `PlotToggles.tsx` has no text tables or icon drawings of its own, except for the legend switch's use of pltly's.
- `pnpm build` and hbt's e2e tests pass.

## What landed

- `pltly` pinned to dist `ed6fa51`; `PlotToggles.tsx` builds every toggle's options with `modeToggleOptions`, `valueToggleOptions`, `labelToggleOptions` and `legendModeToggleOptions`. Its text tables and `LabelIcon` are gone; the legend switch uses pltly's `LEGEND_TEXT` / `LEGEND_TIPS`.
- `ToggleOption.tooltip` is `tip`, in `Toggle.tsx` and every option that set it (`NycFlowMap`, `ReverseChart`, `UnifiedChart`, `CrowdingChart`, `HistoryChart`, `PalettePicker`'s list, `timeOptions`, and `dirOptions`, whose `tooltips` argument is `tips`). `ToggleButton`'s `tooltip` prop is `tip` too, so one name means one thing.
- pltly's `LabelIcon` has no `series-icon` class (nor does its `SeriesIcon`), so `Toggle.scss` drops `.series-icon` from its `display: block` rule; the icon is a flex item in its button either way.
- Checked in Chrome on `/history` (the reverse-commute chart) and `/`: the same icons, and in text mode the same words; in Lines mode Inside and Above are disabled, their tip saying "lines have no value labels"; `ToggleButton`'s tip ("Hide annotations") and the palette list ("Semantic colors", …) show. `pnpm build`, 36 unit tests and 146 e2e tests pass.
