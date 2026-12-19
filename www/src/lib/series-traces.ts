import type { Annotations, LayoutAxis, PlotData } from 'plotly.js'
import { fmtNum, fmtPct } from './fmt'
import type { LabelMode, PlotMode, ValueMode } from './plot-modes'

const { max } = Math

/** Value labels' font px, and the smallest Plotly may shrink inside labels to before hiding them. */
const LABEL_FONT = 11
const LABEL_MIN_FONT = 8
/** Px per character of a label at `LABEL_FONT`, and between a label and its bar. */
const LABEL_CHAR_PX = 6.6
const LABEL_PAD_PX = 4
/** Plotly's default gap between bar groups, as a fraction of each x's slot. */
const BARGAP = 0.2

/** One series over a chart's x values; `null` where it has no value. */
export interface Series {
  name: string
  color: string
  values: (number | null)[]
}

/** What a % is of: each x's total over the series (shares, which stack to 100%), or each series' own peak. */
export type PctOf = 'total' | 'peak'

export interface SeriesTracesOpts {
  mode: PlotMode
  value: ValueMode
  pctOf?: PctOf
  /** After the count in hover labels, e.g. " vehicles". */
  unit?: string
  /** Bar value labels (see `labelModes`); and the plot area's px size, which places them: horizontal where they fit
   *  their bar's width, else rotated, else none, with room above the tallest bar for those above bars. */
  labels?: LabelMode
  plotWidth?: number
  plotHeight?: number
}

/** Each value as a fraction of its base (`pctOf`); `null` stays `null`, and a zero base gives 0. */
export function fractions(series: Series[], pctOf: PctOf): (number | null)[][] {
  if (pctOf === 'peak') {
    return series.map(({ values }) => {
      const peak = Math.max(...values.map(v => v ?? 0))
      return values.map(v => v === null ? null : peak > 0 ? v / peak : 0)
    })
  }
  const n = series[0]?.values.length ?? 0
  const totals = Array.from({ length: n }, (_, i) => series.reduce((s, { values }) => s + (values[i] ?? 0), 0))
  return series.map(({ values }) => values.map((v, i) => v === null ? null : totals[i] > 0 ? v / totals[i] : 0))
}

/** How labels `texts` fit over bars `barPx` wide: across, rotated (when one character's height fits), or not at all;
 *  and the px they stand above their bars. */
function labelFit(texts: string[], barPx: number): { angle: 0 | -90, abovePx: number } | null {
  const widest = max(0, ...texts.map(t => t.length)) * LABEL_CHAR_PX
  if (widest <= barPx) return { angle: 0, abovePx: LABEL_FONT + 2 * LABEL_PAD_PX }
  if (LABEL_FONT + 2 <= barPx) return { angle: -90, abovePx: widest + 2 * LABEL_PAD_PX }
  return null
}

/** Plotly traces for `series` drawn in `mode` (stacked / grouped bars, lines), as counts or %; every hover label
 *  shows both. Also the layout's `barmode`, y axis format and range, and value labels' `uniformtext` and
 *  `annotations` (stacks' totals). */
export function seriesTraces(x: (number | string)[], series: Series[], {
  mode, value, pctOf = 'total', unit = '', labels = 'off', plotWidth, plotHeight,
}: SeriesTracesOpts): {
  traces: Partial<PlotData>[]
  barmode: 'stack' | 'group'
  yaxis: Partial<LayoutAxis>
  /** Plotly's `layout.uniformtext` (missing from `@types/plotly.js`) */
  uniformtext?: { mode: 'hide', minsize: number }
  annotations?: Partial<Annotations>[]
} {
  const fracs = fractions(series, pctOf)
  const pct = value === 'pct'
  const pctText = pctOf === 'peak' ? ' of peak' : ''
  const ys = series.map(({ values }, k) => pct ? fracs[k] : values)
  const fmt = pct ? fmtPct : fmtNum
  const texts = ys.map(vs => vs.map(v => v === null ? '' : fmt(v)))
  const slotPx = plotWidth ? plotWidth / max(x.length, 1) * (1 - BARGAP) : 0
  const barPx = mode === 'group' ? slotPx / max(series.length, 1) : slotPx
  const totals = x.map((_, i) => ys.reduce((s, vs) => s + (vs[i] ?? 0), 0))
  // Above-bar labels: each bar's (grouped), or each stack's total; their fit sets the headroom over the tallest bar
  const outside = mode !== 'lines' && labels === 'out' && plotWidth && plotHeight
    ? mode === 'group'
      ? { fit: labelFit(texts.flat(), barPx), top: max(0, ...ys.flat().map(v => v ?? 0)) }
      : { fit: labelFit(totals.map(fmt), slotPx), top: max(0, ...totals) }
    : null
  // Inside labels: across stacked segments (short and wide); across grouped bars if they fit, else along them
  const inside = mode !== 'lines' && labels === 'in'
    ? { angle: mode === 'group' ? labelFit(texts.flat(), barPx)?.angle ?? 0 : 0 }
    : null
  const traces = series.map(({ name, color, values }, k): Partial<PlotData> => {
    const common = {
      name,
      x,
      y: ys[k],
      customdata: values.map((v, i) => [v, fracs[k][i]]) as unknown as PlotData['customdata'],
      hovertemplate: pct
        ? `%{customdata[1]:.1%}${pctText} (%{customdata[0]:,.0f}${unit})<extra>${name}</extra>`
        : `%{customdata[0]:,.0f}${unit} (%{customdata[1]:.1%}${pctText})<extra>${name}</extra>`,
    }
    // Lines bridge a missing year (e.g. 1999's survey gap) rather than break
    return mode === 'lines'
      ? { ...common, type: 'scatter', mode: 'lines+markers', connectgaps: true, line: { color, width: 2 }, marker: { color, size: 5 } }
      : {
        ...common,
        type: 'bar',
        marker: { color },
        ...inside
          ? { text: texts[k], texttemplate: '%{text}', textposition: 'inside', insidetextanchor: 'middle', textangle: inside.angle, textfont: { size: LABEL_FONT } }
          : outside?.fit && mode === 'group'
            ? { text: texts[k], texttemplate: '%{text}', textposition: 'outside', textangle: outside.fit.angle, textfont: { size: LABEL_FONT }, cliponaxis: false }
            : { textposition: 'none' },
      } as Partial<PlotData>
  })
  const annotations: Partial<Annotations>[] | undefined = outside?.fit && mode === 'stack'
    ? x.map((xi, i) => ({
      x: xi, y: totals[i], text: fmt(totals[i]), showarrow: false, yanchor: 'bottom', yshift: LABEL_PAD_PX,
      textangle: String(outside.fit!.angle), font: { size: LABEL_FONT },
    }))
    : undefined
  // Above-bar labels need room over the tallest bar; Plotly's autorange doesn't leave it
  const range = outside?.fit && plotHeight && outside.top > 0
    ? [0, outside.top * plotHeight / max(plotHeight - outside.fit.abovePx, plotHeight / 2) * 1.02]
    : undefined
  return {
    traces,
    barmode: mode === 'group' ? 'group' : 'stack',
    yaxis: pct
      ? { tickformat: '.0%', rangemode: 'tozero', ...(mode === 'stack' && pctOf === 'total' ? { range: [0, 1] } : range ? { range } : {}) }
      : { tickformat: '~s', rangemode: 'tozero', ...range ? { range } : {} },
    ...inside ? { uniformtext: { mode: 'hide', minsize: LABEL_MIN_FONT } } : {},
    ...annotations ? { annotations } : {},
  }
}
