/**
 * Value labels on bars too narrow for pltly's `seriesTraces` to label: inside labels turn 90° when they don't fit
 * across, labels above go largest first wherever they clear the other bars and labels (so peaks get theirs), and
 * an option that can't show anything is reported, to disable its button. Meant to move into pltly's
 * `seriesTraces` (spec: pltly `specs/narrow-bar-labels.md`).
 */
import type { Annotations } from 'plotly.js'
import { fmtNum, fmtPct, type LabelMode, labelModes } from 'pltly/core'
import { type PlotSeries, seriesFractions, type SeriesTraces, seriesTraces, type SeriesTracesOpts } from 'pltly/plotly'

const { max } = Math

/** pltly's label sizes and gap above bars (`series-traces.ts`), and the px plotly keeps between a bar's edges and
 *  its inside text. */
const FONT = 11
const MIN_FONT = 8
const PAD = 4
const TEXTPAD = 3

/** Px of a label's characters, and of its line, at `FONT` in plotly's Open Sans (measured in Chrome). */
const CHAR_PX: Record<string, number> = { '.': 4, k: 6.5, M: 9.3, '%': 11.8 }
const DIGIT_PX = 7
const LINE_PX = 13.5

/** A label's px width at `FONT`. */
export const textPx = (t: string) => [...t].reduce((w, c) => w + (CHAR_PX[c] ?? DIGIT_PX), 0)

/** How inside labels fit bars `barPx` wide, at the smallest size plotly may shrink them to: across the bar, along
 *  it (rotated 90°), or not at all. */
export function insideFit(texts: readonly string[], barPx: number): 'across' | 'along' | null {
  const shrink = MIN_FONT / FONT
  if (max(0, ...texts.map(textPx)) * shrink + 2 * TEXTPAD <= barPx) return 'across'
  if (LINE_PX * shrink + 2 * TEXTPAD <= barPx) return 'along'
  return null
}

/** A bar, in px from the plot area's bottom left: its center, width and height. */
export interface Bar {
  x: number
  w: number
  top: number
}

/**
 * Which bars get a label (`widths[i]` px wide, `h` tall, `pad` above the bar), tallest first: each must stay
 * within `[xMin, xMax]` and clear every other bar and every label already placed. Returns the indices, ascending.
 */
export function placeAbove(bars: readonly Bar[], widths: readonly number[], { h, pad, xMin, xMax }: {
  h: number
  pad: number
  xMin: number
  xMax: number
}): number[] {
  const order = bars.map((_, i) => i).sort((a, b) => bars[b].top - bars[a].top || a - b)
  const placed: { i: number, l: number, r: number, b: number, t: number }[] = []
  for (const i of order) {
    const { x, top } = bars[i]
    if (top <= 0) continue
    const box = { i, l: x - widths[i] / 2, r: x + widths[i] / 2, b: top + pad, t: top + pad + h }
    if (box.l < xMin || box.r > xMax) continue
    if (bars.some((o, j) => j !== i && o.x + o.w / 2 > box.l && o.x - o.w / 2 < box.r && o.top > box.b)) continue
    if (placed.some(p => p.l < box.r && box.l < p.r && p.b < box.t && box.b < p.t)) continue
    placed.push(box)
  }
  return placed.map(p => p.i).sort((a, b) => a - b)
}

export interface FittedTraces extends SeriesTraces {
  /** The labels drawn: the requested ones, or the plot's next option when those can't fit. */
  labels: LabelMode
  /** Options that can't show any label at this width. */
  unfit: LabelMode[]
}

/** `seriesTraces`, with labels fitted to narrow bars (see above). */
export function fittedSeriesTraces(
  x: (number | string)[],
  series: readonly PlotSeries[],
  opts: SeriesTracesOpts & { labels: LabelMode },
): FittedTraces {
  const { mode, value, pctOf = 'total', plotWidth, plotHeight, bargap = 0.2 } = opts
  if (mode === 'lines' || !plotWidth || !plotHeight) {
    return { ...seriesTraces(x, series, opts), labels: opts.labels, unfit: [] }
  }
  const pct = value === 'pct'
  const fracs = seriesFractions(series, pctOf)
  const ys = series.map(({ values }, k) => (pct ? fracs[k] : values).map(v => v ?? 0))
  const fmt = pct ? fmtPct : fmtNum
  const slotPx = plotWidth / max(x.length, 1)
  const n = mode === 'group' ? max(series.length, 1) : 1
  const barPx = slotPx * (1 - bargap) / n
  const across = insideFit(ys.flat().filter(v => v > 0).map(fmt), barPx)
  const unfit: LabelMode[] = across ? [] : ['in']
  const labels = opts.labels === 'in' && !across
    ? labelModes(mode, value, pctOf).find(m => m !== 'in') ?? 'off'
    : opts.labels
  const r = seriesTraces(x, series, { ...opts, labels })
  if (labels === 'in') {
    const textangle = across === 'along' ? -90 : 0
    return { ...r, traces: r.traces.map(t => ({ ...t, textangle })), labels, unfit }
  }
  const pltlyFit = mode === 'stack' ? !!r.annotations : r.traces.some(t => t.textposition === 'outside')
  if (labels !== 'out' || pltlyFit) return { ...r, labels, unfit }

  // above: every stack's total, or every grouped bar's value; as many as fit, tallest first
  const vals = mode === 'stack'
    ? x.map((_, i) => ys.reduce((sum, vs) => sum + vs[i], 0))
    : ys.flat()
  const top = max(0, ...vals)
  if (!top) return { ...r, labels, unfit }
  const h = LINE_PX
  const rangeMax = top * plotHeight / max(plotHeight - (h + 2 * PAD), plotHeight / 2) * 1.02
  const at = (i: number, k: number) => ({
    xi: i,
    shift: mode === 'stack' ? 0 : (k - (n - 1) / 2) * barPx,
  })
  const spots = mode === 'stack' ? x.map((_, i) => at(i, 0)) : ys.flatMap((vs, k) => vs.map((_, i) => at(i, k)))
  const bars = spots.map(({ xi, shift }, j) => ({
    x: (xi + 0.5) * slotPx + shift,
    w: mode === 'stack' ? slotPx * (1 - bargap) : barPx,
    top: vals[j] / rangeMax * plotHeight,
  }))
  const texts = vals.map(fmt)
  const shown = placeAbove(bars, texts.map(textPx), { h, pad: PAD, xMin: -slotPx / 2, xMax: plotWidth + slotPx / 2 })
  const annotations = shown.map((j): Partial<Annotations> => ({
    x: x[spots[j].xi], y: vals[j], xshift: spots[j].shift, yshift: PAD, yanchor: 'bottom',
    text: texts[j], showarrow: false, font: { size: FONT },
  }))
  return { ...r, yaxis: { ...r.yaxis, range: [0, rangeMax] }, annotations, labels, unfit }
}
