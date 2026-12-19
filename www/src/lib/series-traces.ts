import type { LayoutAxis, PlotData } from 'plotly.js'
import type { PlotMode, ValueMode } from './plot-modes'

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

/** Plotly traces for `series` drawn in `mode` (stacked / grouped bars, lines), as counts or %; every hover label
 *  shows both. Also the layout's `barmode` and y axis format for them. */
export function seriesTraces(x: (number | string)[], series: Series[], { mode, value, pctOf = 'total', unit = '' }: SeriesTracesOpts): {
  traces: Partial<PlotData>[]
  barmode: 'stack' | 'group'
  yaxis: Partial<LayoutAxis>
} {
  const fracs = fractions(series, pctOf)
  const pct = value === 'pct'
  const pctText = pctOf === 'peak' ? ' of peak' : ''
  const traces = series.map(({ name, color, values }, k): Partial<PlotData> => {
    const common = {
      name,
      x,
      y: pct ? fracs[k] : values,
      customdata: values.map((v, i) => [v, fracs[k][i]]) as unknown as PlotData['customdata'],
      hovertemplate: pct
        ? `%{customdata[1]:.1%}${pctText} (%{customdata[0]:,.0f}${unit})<extra>${name}</extra>`
        : `%{customdata[0]:,.0f}${unit} (%{customdata[1]:.1%}${pctText})<extra>${name}</extra>`,
    }
    // Lines bridge a missing year (e.g. 1999's survey gap) rather than break
    return mode === 'lines'
      ? { ...common, type: 'scatter', mode: 'lines+markers', connectgaps: true, line: { color, width: 2 }, marker: { color, size: 5 } }
      : { ...common, type: 'bar', marker: { color } }
  })
  return {
    traces,
    barmode: mode === 'group' ? 'group' : 'stack',
    yaxis: pct
      ? { tickformat: '.0%', rangemode: 'tozero', ...(mode === 'stack' && pctOf === 'total' ? { range: [0, 1] } : {}) }
      : { tickformat: '~s', rangemode: 'tozero' },
  }
}
