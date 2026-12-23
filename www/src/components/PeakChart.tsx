import { useMemo, useRef } from 'react'
import type { AnnotationLayout, Layout } from 'pltly/svg'
import { useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react/svg'
import { Plot } from './Plot'
import { legendBelow, seriesFractions, seriesTraces, yearTicks } from 'pltly/plotly'
import { FADE_OPACITY, legendModeParam, valueParam } from 'pltly/core'
import { useUrlState } from 'use-prms'
import type { PeakRecord } from '../lib/hourly-types'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { LegendModeToggle, ValueToggle } from './PlotToggles'
import { Abbr } from './Tooltip'
import { NYC_PARAMS } from '../lib/param-docs'

const CATEGORY_CONFIG: Record<string, { label: string, color: string }> = {
  total_persons: { label: 'All persons', color: '#3366cc' },
  transit_passengers: { label: 'Transit riders', color: '#109618' },
  motor_vehicles: { label: 'Motor vehicles', color: '#dc3912' },
}

const CATEGORIES = ['total_persons', 'transit_passengers', 'motor_vehicles'] as const

const fmtM = (v: number) => `${(v / 1e6).toFixed(2)}M`
const fmtPct = (f: number) => `${Math.round(f * 100)}%`

export default function PeakChart({ data }: { data: PeakRecord[] }) {
  const [value, setValue] = useUrlState('pv', valueParam, { describe: NYC_PARAMS.peak.value })
  const [legendMode, setLegendMode] = useUrlState('pl', legendModeParam, { describe: NYC_PARAMS.peak.legend })
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const { years, series } = useMemo(() => {
    const years = [...new Set(data.map(r => r.year))].sort((a, b) => a - b)
    const series = CATEGORIES.map(cat => {
      const byYear = new Map(data.filter(r => r.category === cat).map(r => [r.year, r.peak_accumulation]))
      return { ...CATEGORY_CONFIG[cat], name: CATEGORY_CONFIG[cat].label, values: years.map(y => byYear.get(y) ?? null) }
    })
    return { years, series }
  }, [data])

  const pct = value === 'pct'
  const { traces, yaxis } = seriesTraces(years, series, { mode: 'lines', value, pctOf: 'peak' })

  // All persons' peak year, its 2020 low, and the latest year (as a share of the peak)
  const annotations = useMemo((): AnnotationLayout[] => {
    const values = series[0].values.map(v => v ?? 0)
    const fracs = seriesFractions(series, 'peak')[0].map(f => f ?? 0)
    const y = (i: number) => pct ? fracs[i] : values[i]
    const peakIdx = values.indexOf(Math.max(...values))
    const covidIdx = years.indexOf(2020)
    const lastIdx = years.length - 1
    const ann = (i: number, text: string, ax: number) => ({
      x: years[i], y: y(i), text,
      showarrow: true, arrowhead: 0, ax, ay: -25,
      font: { size: 11, color: theme.font },
    })
    return [
      ann(peakIdx, `Peak: ${fmtM(values[peakIdx])}`, 30),
      ...(covidIdx >= 0 ? [ann(covidIdx, `COVID: ${fmtM(values[covidIdx])} (${fmtPct(fracs[covidIdx])})`, -30)] : []),
      ann(lastIdx, `${fmtM(values[lastIdx])} (${fmtPct(fracs[lastIdx])})`, -40),
    ]
  }, [series, years, pct, theme.font])

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Layout = {
    ...base,
    xaxis: {
      ...base.xaxis,
      tickmode: 'array',
      ...yearTicks(years[0], years[years.length - 1], plotWidth),
      tickangle: 0,
      range: [years[0] - 0.5, years[years.length - 1] + 0.5],
    },
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(pct ? 'Share of peak' : 'Persons', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    annotations,
    margin,
  }

  return (
    <div ref={ref}>
      <h2>Peak accumulation in the Manhattan <Abbr title="The 'Hub' is NYMTC's term for Manhattan's CBD — below 60th St">Hub</Abbr></h2>
      <p className="chart-subtitle">
        Maximum persons present on a Fall business day, {years[0]}&ndash;{years[years.length - 1]}
        {pct && ', each series as a share of its own peak year'}
      </p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={'lines'} />
        <ValueToggle value={value} onChange={setValue} pctOf="each series' peak year" pctLabel="% of peak" />
      </div>
    </div>
  )
}
