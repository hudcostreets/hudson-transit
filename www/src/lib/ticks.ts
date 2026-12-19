/** Width-adaptive tick labels for evenly spaced axes (hours, years): as many labels as fit, unrotated.
 *
 *  `fitTicks`, `hourLabel` and `hourTicks` match path's `www/src/ticks.ts` / `hour-of-week.ts` (same API), pending a
 *  move into pltly (`~/c/js/pltly/specs/plot-kit.md`). */

/** One way to label the axis: a tick every `step` slots from slot `start` (default 0), slot `i` labeled `label(i)`. */
export interface TickOption {
  step: number
  start?: number
  label: (i: number) => string
}

export interface Ticks {
  /** The ticked slots. */
  idxs: number[]
  text: string[]
}

/** Px of Plotly's default tick font (12px Open Sans) per character; its digits are tabular, and "a" / "p" are as wide. */
export const TICK_CHAR_PX = 7.6

export interface FitTicksOpts {
  /** Labels' px widths; default `TICK_CHAR_PX` per character. */
  measure?: (text: string) => number
  /** Ticks closer than this read as clutter even when their labels fit. */
  minSpacing?: number
  /** Px between adjacent labels. */
  gap?: number
}

/** Ticks for `n` evenly spaced slots across `width` px: the first of `options` (most to least preferred) whose ticks are
 *  at least `minSpacing` apart, and whose adjacent labels (centered on their ticks) keep `gap` px between them; else
 *  the last option. */
export function fitTicks(n: number, width: number, options: TickOption[], opts: FitTicksOpts = {}): Ticks {
  const { measure = (t: string) => t.length * TICK_CHAR_PX, minSpacing = 26, gap = 6 } = opts
  for (const [k, { step, start = 0, label }] of options.entries()) {
    const idxs = Array.from({ length: Math.ceil((n - start) / step) }, (_, j) => start + j * step)
    const text = idxs.map(label)
    const spacing = width / n * step
    const widths = text.map(measure)
    const fits = spacing >= minSpacing && widths.every((w, j) => j === 0 || (widths[j - 1] + w) / 2 + gap <= spacing)
    if (fits || k === options.length - 1) return { idxs, text }
  }
  throw new Error('fitTicks: no options')
}

export const HOUR_LABELS = [
  '12a', '1a', '2a', '3a', '4a', '5a', '6a', '7a', '8a', '9a', '10a', '11a',
  '12p', '1p', '2p', '3p', '4p', '5p', '6p', '7p', '8p', '9p', '10p', '11p',
]

/** Hour `h`'s tick label: "1a" … "11p", or (`short`) "1" … "11". Midnight and noon keep their suffix either way, so a
 *  short axis still reads AM / PM. */
export function hourLabel(h: number, short = false): string {
  return short && h % 12 ? String(h % 12) : HOUR_LABELS[h]
}

/** Each step with full labels, then short ones: fewer ticks before shorter labels. */
const ladder = (steps: number[], label: (i: number, short: boolean) => string): TickOption[] =>
  steps.flatMap(step => [false, true].map(short => ({ step, label: (i: number) => label(i, short) })))

/** The 24h axis's ticks, across `width` px of plot: every hour on wide plots, every 2nd, 3rd … on narrower ones,
 *  dropping "a" / "p" where that fits more. */
export function hourTicks(width: number): Ticks {
  return fitTicks(24, width, ladder([1, 2, 3, 4, 6], hourLabel))
}

const YEAR_STEPS = [1, 2, 5, 10, 20, 25, 50]

/** Year-axis ticks for `first`…`last`, across `width` px of plot showing `span` years (default `last - first + 1`, as
 *  for a range padded half a year each side): every year where they fit, else every 2nd, 5th, 10th … year, on round
 *  years. Labels are 'yy; on an axis spanning two centuries, the first tick and the new century's first read in full
 *  ("1980 '90 2000 '10"). */
export function yearTicks(first: number, last: number, width: number, span = last - first + 1): { tickvals: number[], ticktext: string[] } {
  const n = last - first + 1
  const centuries = Math.floor(first / 100) !== Math.floor(last / 100)
  const options: TickOption[] = YEAR_STEPS.map(step => {
    const start = (step - first % step) % step
    return {
      step,
      start,
      label: i => {
        const y = first + i
        const full = centuries && (i === start || Math.floor(y / 100) !== Math.floor((y - step) / 100))
        return full ? String(y) : `'${String(y).slice(2)}`
      },
    }
  })
  const { idxs, text } = fitTicks(n, width * n / span, options)
  return { tickvals: idxs.map(i => first + i), ticktext: text }
}
