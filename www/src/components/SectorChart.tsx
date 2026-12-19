import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { codeParam, useUrlState } from 'use-prms'
import type { CrossingRecord, Direction, TimePeriod } from '../lib/types'
import { legendBelow } from '../lib/legend'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { modeParam, resolveMode, valueParam, type PlotMode } from '../lib/plot-modes'
import { seriesTraces } from '../lib/series-traces'
import { yearTicks } from '../lib/ticks'
import { usePlotAreaWidth } from '../lib/usePlotAreaWidth'
import { ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

const SECTOR_COLORS: Record<string, string> = {
  '60th_street': '#e8a838',
  'brooklyn': '#e05555',
  'queens': '#7b68ee',
  'nj': '#2daa6e',
}

const SECTOR_LABELS: Record<string, string> = {
  '60th_street': '60th Street',
  'brooklyn': 'Brooklyn',
  'queens': 'Queens',
  'nj': 'New Jersey',
}

const SECTORS = ['60th_street', 'brooklyn', 'queens', 'nj'] as const

const DIR_OPTIONS: ToggleOption<Direction>[] = [
  { value: 'entering', label: 'Entering', tooltip: 'Entering the CBD' },
  { value: 'leaving', label: 'Leaving', tooltip: 'Leaving the CBD' },
]

const TIME_OPTIONS: ToggleOption<TimePeriod>[] = [
  { value: 'peak_1hr', label: '1hr' },
  { value: 'peak_period', label: '3hr' },
  { value: '24hr', label: 'day' },
]

const MODES: PlotMode[] = ['stack', 'group', 'lines']
const dirParam = codeParam<Direction>('entering', [['entering', 'e'], ['leaving', 'l']])
const timeParam = codeParam<TimePeriod>('peak_1hr', [['peak_1hr', '1h'], ['peak_period', '3h'], ['24hr', '1d']])

export default function SectorChart({ data }: { data: CrossingRecord[] }) {
  const [direction, setDirection] = useUrlState('sd', dirParam)
  const [timePeriod, setTimePeriod] = useUrlState('st', timeParam)
  const [requestedMode, setMode] = useUrlState('sm', modeParam)
  const [value, setValue] = useUrlState('sv', valueParam)
  const mode = resolveMode(requestedMode, MODES)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const { years, series } = useMemo(() => {
    const filtered = data.filter(r => r.direction === direction && r.time_period === timePeriod)
    const years = [...new Set(filtered.map(r => r.year))].sort()
    const series = SECTORS.map(sector => ({
      name: SECTOR_LABELS[sector],
      color: SECTOR_COLORS[sector],
      values: years.map(y => filtered
        .filter(r => r.sector === sector && r.year === y)
        .reduce((sum, r) => sum + r.passengers, 0)),
    }))
    return { years, series }
  }, [data, direction, timePeriod])

  const { traces, barmode, yaxis } = seriesTraces(years, series, { mode, value, unit: ' vehicles' })

  const timeLabel = timePeriod === 'peak_1hr'
    ? (direction === 'entering' ? '8-9am' : '5-6pm')
    : timePeriod === 'peak_period'
      ? (direction === 'entering' ? '7-10am' : '4-7pm')
      : '24hr'

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Partial<Layout> = {
    ...base,
    barmode,
    xaxis: {
      ...base.xaxis,
      tickmode: 'array',
      ...yearTicks(years[0], years[years.length - 1], plotWidth),
      tickangle: 0,
    },
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(value === 'pct' ? 'Share of vehicles' : 'Vehicles', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin,
  }

  return (
    <div ref={ref}>
      <h2>Motor vehicles {direction} the <Abbr title="Central Business District — Manhattan below 60th St">CBD</Abbr> by sector</h2>
      <p className="chart-subtitle">{timeLabel}, Fall business day{value === 'pct' && ', share of all sectors'}</p>
      <div ref={plotRef} className="chart-bleed">
        <Plot data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each year's total" />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
        <Toggle options={TIME_OPTIONS} value={timePeriod} onChange={setTimePeriod} />
      </div>
    </div>
  )
}
