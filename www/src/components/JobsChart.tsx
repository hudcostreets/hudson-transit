import { useMemo } from 'react'
import type { Annotations, Layout, PlotData, Shape } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { themedLayout } from 'pltly/plotly'
import type { EmploymentRecord } from '../lib/history-types'
import { Abbr } from './Tooltip'

const BASE_YEAR = 2019
/** Jobs for these years come from NYMTC's forecasts, not counts (Table 3's notes). */
const FORECAST_FROM = 2021
/** NYMTC changed how it estimates Hub jobs at the start of 2011. */
const METHOD_CHANGE = 2011

type Field = 'hub_jobs' | 'entries_24hr' | 'entries_peak_period' | 'entries_peak_hour'

const SERIES: { field: Field, label: string, color?: string }[] = [
  { field: 'hub_jobs', label: 'Jobs in the Hub' },
  { field: 'entries_24hr', label: 'People entering, 24 hours', color: '#3366cc' },
  { field: 'entries_peak_period', label: 'Entering 7–10 AM', color: '#ff9900' },
  { field: 'entries_peak_hour', label: 'Entering 8–9 AM', color: '#dc3912' },
]

export default function JobsChart({ data }: { data: EmploymentRecord[] }) {
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()

  const records = useMemo(() => [...data].sort((a, b) => a.year - b.year), [data])
  const base = records.find(r => r.year === BASE_YEAR)
  const latest = records[records.length - 1]

  const traces = useMemo(() => {
    if (!base) return []
    const index = (r: EmploymentRecord, f: Field) => {
      const v = r[f], b = base[f]
      return v === null || b === null ? null : 100 * v / b
    }
    return SERIES.flatMap(({ field, label, color }) => {
      const c = color ?? theme.font
      const trace = (
        rs: EmploymentRecord[],
        { dash = 'solid', showlegend = false, hover = true, name = label }: { dash?: 'solid' | 'dot', showlegend?: boolean, hover?: boolean, name?: string } = {},
      ): Partial<PlotData> => ({
        type: 'scatter',
        name,
        legendgroup: field,
        showlegend,
        x: rs.map(r => r.year),
        y: rs.map(r => index(r, field)),
        customdata: rs.map(r => r[field]),
        mode: hover ? 'lines+markers' : 'lines',
        connectgaps: false,
        line: { color: c, width: field === 'hub_jobs' ? 3 : 2, dash },
        marker: { size: 4, color: c },
        ...(hover
          ? { hovertemplate: `%{y:.0f}% (%{customdata:,.0f})<extra>${name}</extra>` }
          : { hoverinfo: 'skip' as const }),
      })
      if (field !== 'hub_jobs') return [trace(records, { showlegend: true })]
      // Forecast-based jobs dotted, with an unhoverable dotted link from the last counted year
      const counted = records.filter(r => r.year < FORECAST_FROM)
      const forecast = records.filter(r => r.year >= FORECAST_FROM)
      return [
        trace(counted, { showlegend: true }),
        trace([counted[counted.length - 1], forecast[0]], { dash: 'dot', hover: false }),
        trace(forecast, { dash: 'dot', name: `${label} (forecast)` }),
      ]
    })
  }, [records, base, theme.font])

  const annotations = useMemo((): Partial<Annotations>[] => {
    if (!base) return []
    const pct = (f: Field) => {
      const v = latest[f], b = base[f]
      return v === null || b === null ? 0 : 100 * v / b
    }
    return [
      {
        x: latest.year, y: pct('hub_jobs'), xanchor: 'left', showarrow: false, xshift: 6,
        text: `Jobs: ${pct('hub_jobs').toFixed(0)}%`, font: { size: 11, color: theme.font },
      },
      {
        x: latest.year, y: pct('entries_24hr'), xanchor: 'left', showarrow: false, xshift: 6,
        text: `All day: ${pct('entries_24hr').toFixed(0)}%`, font: { size: 11, color: theme.font },
      },
      {
        x: latest.year, y: pct('entries_peak_hour'), xanchor: 'left', showarrow: false, xshift: 6, yshift: -6,
        text: `8–9 AM: ${pct('entries_peak_hour').toFixed(0)}%`, font: { size: 11, color: theme.font },
      },
      {
        x: METHOD_CHANGE, y: 1, yref: 'paper', yanchor: 'bottom', showarrow: false,
        text: 'Jobs method changed', font: { size: 10, color: theme.font },
      },
    ]
  }, [base, latest, theme.font])

  const shapes: Partial<Shape>[] = [
    { type: 'line', x0: METHOD_CHANGE, x1: METHOD_CHANGE, y0: 0, y1: 1, yref: 'paper', line: { color: theme.grid, width: 1, dash: 'dot' } },
    { type: 'line', x0: records[0]?.year, x1: latest.year, y0: 100, y1: 100, line: { color: theme.grid, width: 1 } },
  ]

  const baseLayout = themedLayout(theme)
  const layout: Partial<Layout> = {
    ...baseLayout,
    title: { text: '' },
    xaxis: { ...baseLayout.xaxis, dtick: 5, range: [records[0].year - 1, latest.year + (narrow ? 5 : 3.5)] },
    yaxis: {
      ...baseLayout.yaxis,
      title: { text: `% of ${BASE_YEAR}`, font: { size: 12 } },
      ticksuffix: '%',
      rangemode: 'tozero' as const,
    },
    legend: {
      orientation: 'h' as const,
      x: 0.5, y: -0.1,
      xanchor: 'center' as const,
      font: { color: theme.font, size: 11 },
    },
    annotations,
    shapes,
    margin: { t: 25, r: 10, b: 50, l: narrow ? 50 : 65 },
    autosize: true,
    showlegend: true,
    hovermode: 'x unified' as const,
    hoverlabel: {
      bgcolor: theme.annBg,
      bordercolor: theme.grid,
      font: { color: theme.font, size: 12 },
    },
  }

  return (
    <div ref={ref}>
      <h2>Jobs vs. people entering the <Abbr title="NYMTC's term for Manhattan's Central Business District, below 60th St">Hub</Abbr>, {records[0].year}&ndash;{latest.year}</h2>
      <p className="chart-subtitle">
        Each as a percentage of {BASE_YEAR}. Jobs since {FORECAST_FROM} (dotted) are NYMTC forecasts, not counts.
      </p>
      <Plot
        data={traces}
        layout={layout}
        style={{ height: narrow ? 400 : 480 }}
      />
    </div>
  )
}
