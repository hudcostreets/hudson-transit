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
