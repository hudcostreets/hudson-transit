/** Plot modes (stacked or grouped bars, lines) and value modes (counts or %), as URL params. `PlotMode`, `modeParam`
 *  and `resolveMode` match path's `www/src/series-order.ts`, pending a move into pltly
 *  (`~/c/js/pltly/specs/plot-kit.md`). */
import { codeParam, type Param } from 'use-prms'

export type PlotMode = 'lines' | 'stack' | 'group'

const MODE_CODES: Record<PlotMode, string> = { lines: 'l', stack: 's', group: 'g' }
const CODE_MODES: Record<string, PlotMode> = { l: 'lines', s: 'stack', g: 'group' }

/** `?<key>=l|s|g`; absent: the view's default. */
export const modeParam: Param<PlotMode | null> = {
  encode: m => m === null ? undefined : MODE_CODES[m],
  decode: s => (s && CODE_MODES[s]) || null,
}

/** The requested mode, if the view allows it; else the view's default, `allowed[0]`. */
export function resolveMode(requested: PlotMode | null, allowed: readonly PlotMode[]): PlotMode {
  return requested && allowed.includes(requested) ? requested : allowed[0]
}

/** Counts, or percentages (each plot says of what: a year's total, a series' peak). */
export type ValueMode = 'n' | 'pct'
/** `?<key>=p` for %; absent: counts. */
export const valueParam = codeParam<ValueMode>('n', [['n', 'n'], ['pct', 'p']])

/** Bar value labels: none, inside each bar (where they fit), or above it (each bar, or each stack's total). */
export type LabelMode = 'off' | 'in' | 'out'
const LABEL_CODES: Record<LabelMode, string> = { off: '0', in: 'i', out: 'o' }
const CODE_LABELS: Record<string, LabelMode> = { 0: 'off', i: 'in', o: 'out' }
/** `?<key>=0|i|o`; absent: the plot mode's default (`labelModes(…)[0]`). */
export const labelParam: Param<LabelMode | null> = {
  encode: m => m === null ? undefined : LABEL_CODES[m],
  decode: s => (s && CODE_LABELS[s]) || null,
}

/** The label modes a plot offers, its default first: none for lines; inside segments for stacked bars (plus each
 *  stack's total above it, except for shares of the total, which all stack to 100%); above each bar for grouped. */
export function labelModes(mode: PlotMode, value: ValueMode, pctOf: 'total' | 'peak' = 'total'): LabelMode[] {
  if (mode === 'lines') return []
  if (mode === 'group') return ['out', 'in', 'off']
  return value === 'pct' && pctOf === 'total' ? ['in', 'off'] : ['in', 'out', 'off']
}

export function resolveLabels(requested: LabelMode | null, allowed: readonly LabelMode[]): LabelMode {
  if (!allowed.length) return 'off'
  return requested && allowed.includes(requested) ? requested : allowed[0]
}

/** What clicking a legend item does to the other series: hide them (SOLO), or fade them (HIGHLIGHT). As path's
 *  `LegendModeToggle.tsx`. */
export type LegendMode = 'solo' | 'highlight'
/** `?<key>=h` for HIGHLIGHT; absent: SOLO. */
export const legendModeParam = codeParam<LegendMode>('solo', [['solo', 's'], ['highlight', 'h']])
/** Faded series' opacity under HIGHLIGHT (path's too). */
export const FADE_OPACITY = 0.4
