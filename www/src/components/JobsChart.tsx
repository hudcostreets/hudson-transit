import { useMemo, useRef } from 'react'
import type { Annotations, Layout, PlotData, Shape } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { themedLayout } from 'pltly/plotly'
import { useActions } from 'use-kbd'
import { codeParam, useUrlState } from 'use-prms'
import { FADE_OPACITY, legendModeParam } from '../lib/plot-modes'
import { LegendModeToggle } from './PlotToggles'
import type { EmploymentRecord } from '../lib/history-types'
import type { HourlyRecord } from '../lib/hourly-types'
import { hourlyTotals, PEAKS, type Direction } from '../lib/hourly-totals'
import { legendBelow } from '../lib/legend'
import { marginL, yTitle } from '../lib/plot-layout'
import { yearTicks } from '../lib/ticks'
import { usePlotAreaWidth } from '../lib/usePlotAreaWidth'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

const BASE_YEAR = 2019
/** Jobs for these years come from NYMTC's forecasts, not counts (Table 3's notes). */
const FORECAST_FROM = 2021
/** NYMTC changed how it estimates Hub jobs at the start of 2011. */
const METHOD_CHANGE = 2011
/** Table 3 has no peak counts for 1999: NYMTC's files were lost on 9/11. */
const LOST_YEAR = 1999

type Field = 'hub_jobs' | 'day' | 'peak_period' | 'peak_hour'
type Row = { year: number } & Record<Field, number | null>

const dirParam = codeParam<Direction>('entering', [['entering', 'e'], ['leaving', 'l']])
const DIR_OPTIONS: ToggleOption<Direction>[] = [
  { value: 'entering', label: 'Entering', tooltip: 'People entering the Hub (Table 3, from 1991)' },
  { value: 'leaving', label: 'Leaving', tooltip: 'People leaving the Hub (hourly counts, from 2012)' },
]

/** `r[f]` as a percentage of `base[f]` */
function pct(r: Row | undefined, f: Field, base: Row | undefined): number | null {
  const v = r?.[f], b = base?.[f]
  return v == null || b == null ? null : 100 * v / b
}

function series(direction: Direction): { field: Field, label: string, color?: string }[] {
  const { periodLabel, hourLabel } = PEAKS[direction]
  const verb = direction === 'entering' ? 'Entering' : 'Leaving'
  return [
    { field: 'hub_jobs', label: 'Jobs in the Hub' },
    { field: 'day', label: `People ${verb.toLowerCase()}, 24 hours`, color: '#3366cc' },
    { field: 'peak_period', label: `${verb} ${periodLabel}`, color: '#ff9900' },
    { field: 'peak_hour', label: `${verb} ${hourLabel}`, color: '#dc3912' },
  ]
}

export default function JobsChart({ data, hourly }: { data: EmploymentRecord[], hourly: HourlyRecord[] }) {
  const [direction, setDirection] = useUrlState('jd', dirParam)
  const [legendMode, setLegendMode] = useUrlState('jl', legendModeParam)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  useActions({
    'jobs:entering': { label: 'Jobs chart: people entering', group: 'Jobs vs. people', defaultBindings: ['j e'], handler: () => setDirection('entering') },
    'jobs:leaving': { label: 'Jobs chart: people leaving', group: 'Jobs vs. people', defaultBindings: ['j l'], handler: () => setDirection('leaving') },
  })

  // Jobs (Table 3) for every year; crossings from Table 3 (entering) or the hourly totals (leaving)
  const records = useMemo((): Row[] => {
    const leaving = new Map(hourlyTotals(hourly, 'leaving').map(t => [t.year, t]))
    return [...data].sort((a, b) => a.year - b.year).map(r => {
      if (direction === 'entering') {
        return { year: r.year, hub_jobs: r.hub_jobs, day: r.entries_24hr, peak_period: r.entries_peak_period, peak_hour: r.entries_peak_hour }
      }
      const t = leaving.get(r.year)
      return { year: r.year, hub_jobs: r.hub_jobs, day: t?.day ?? null, peak_period: t?.peak_period ?? null, peak_hour: t?.peak_hour ?? null }
    })
  }, [data, hourly, direction])
  const base = records.find(r => r.year === BASE_YEAR)
  const latest = records[records.length - 1]
  const SERIES = useMemo(() => series(direction), [direction])

  const traces = useMemo(() => {
    if (!base) return []
    return SERIES.flatMap(({ field, label, color }) => {
      const c = color ?? theme.font
      const trace = (
        rs: Row[],
        { dash = 'solid', showlegend = false, hover = true, name = label }: { dash?: 'solid' | 'dot', showlegend?: boolean, hover?: boolean, name?: string } = {},
      ): Partial<PlotData> => ({
        type: 'scatter',
        name,
        legendgroup: field,
        showlegend,
        x: rs.map(r => r.year),
        y: rs.map(r => pct(r, field, base)),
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
  }, [records, base, SERIES, theme.font])

  const annotations = useMemo((): Partial<Annotations>[] => {
    if (!base) return []
    // Labels at the right end, spread at least `GAP` points apart, top-down
    const GAP = 5
    const ends = ([['hub_jobs', 'Jobs'], ['day', 'All day'], ['peak_hour', PEAKS[direction].hourLabel]] as [Field, string][])
      .map(([f, text]) => ({ text, v: pct(latest, f, base) ?? 0 }))
      .sort((a, b) => b.v - a.v)
    const ys = ends.map(e => e.v)
    for (let i = 1; i < ys.length; i++) ys[i] = Math.min(ys[i], ys[i - 1] - GAP)
    const anns: Partial<Annotations>[] = [
      ...ends.map(({ text, v }, i): Partial<Annotations> => ({
        x: latest.year, y: ys[i], xanchor: 'left', showarrow: false, xshift: 6,
        text: `${text}: ${v.toFixed(0)}%`, font: { size: 11, color: theme.font },
      })),
      {
        x: METHOD_CHANGE, y: 1, yref: 'paper', yanchor: 'bottom', showarrow: false,
        text: 'Jobs method changed', font: { size: 10, color: theme.font },
      },
    ]
    if (direction === 'entering') {
      const at = (y: number) => pct(records.find(r => r.year === y), 'peak_hour', base) ?? 100
      anns.push({
        x: LOST_YEAR, y: (at(LOST_YEAR - 1) + at(LOST_YEAR + 1)) / 2,
        text: `${LOST_YEAR}: peak counts<br>lost on 9/11`,
        showarrow: true, arrowhead: 0, arrowcolor: theme.font, ax: 0, ay: -40,
        font: { size: 10, color: theme.font },
        bgcolor: theme.annBg,
      })
    }
    return anns
  }, [base, latest, records, direction, theme.font, theme.annBg])

  const shapes: Partial<Shape>[] = [
    { type: 'line', x0: METHOD_CHANGE, x1: METHOD_CHANGE, y0: 0, y1: 1, yref: 'paper', line: { color: theme.grid, width: 1, dash: 'dot' } },
    { type: 'line', x0: records[0]?.year, x1: latest.year, y0: 100, y1: 100, line: { color: theme.grid, width: 1 } },
  ]

  // Room past the last year for the lines' end labels
  const xRange: [number, number] = [records[0].year - 1, latest.year + (narrow ? 5 : 3.5)]
  const plotHeight = narrow ? 320 : 400
  const { legend, marginB } = legendBelow({ names: traces.filter(t => t.showlegend !== false).map(t => String(t.name)), plotWidth, plotHeight })
  const margin = { t: 25, r: 10, l: marginL(narrow), b: marginB }
  const baseLayout = themedLayout(theme)
  const layout: Partial<Layout> = {
    ...baseLayout,
    title: { text: '' },
    xaxis: {
      ...baseLayout.xaxis,
      tickmode: 'array',
      ...yearTicks(records[0].year, latest.year, plotWidth, xRange[1] - xRange[0]),
      tickangle: 0,
      range: xRange,
    },
    yaxis: {
      ...baseLayout.yaxis,
      title: yTitle(`% of ${BASE_YEAR}`, narrow),
      ticksuffix: '%',
      rangemode: 'tozero' as const,
    },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    annotations,
    shapes,
    margin,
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
      <h2>Jobs vs. people {direction} the <Abbr title="NYMTC's term for Manhattan's Central Business District, below 60th St">Hub</Abbr>, {records[0].year}&ndash;{latest.year}</h2>
      <p className="chart-subtitle">
        Each as a percentage of {BASE_YEAR}. Jobs since {FORECAST_FROM} (dotted) are NYMTC forecasts, not counts.
        {direction === 'leaving' && <> Hourly counts of people leaving start in 2012.</>}
      </p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}
          data={traces}
          layout={layout}
          style={{ height: margin.t + plotHeight + marginB }}
        />
      </div>
      <div className="chart-controls">
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={'lines'} />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
      </div>
    </div>
  )
}
