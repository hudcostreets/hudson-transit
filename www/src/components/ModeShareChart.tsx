import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { codeParam, useUrlState } from 'use-prms'
import type { HourlyRecord } from '../lib/hourly-types'
import type { Direction } from '../lib/types'
import { legendBelow } from '../lib/legend'
import { MODE_COLORS, MODE_ORDER } from '../lib/mode-share-colors'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { modeParam, resolveMode, valueParam, type PlotMode } from '../lib/plot-modes'
import { seriesTraces } from '../lib/series-traces'
import { yearTicks } from '../lib/ticks'
import { usePlotAreaWidth } from '../lib/usePlotAreaWidth'
import { ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

const DIR_OPTIONS: ToggleOption<Direction>[] = [
  { value: 'entering', label: 'Entering', tooltip: 'Entering the CBD' },
  { value: 'leaving', label: 'Leaving', tooltip: 'Leaving the CBD' },
]

/** Seven modes over 13 years: too many bars to group. */
const MODES: PlotMode[] = ['stack', 'lines']
const dirParam = codeParam<Direction>('entering', [['entering', 'e'], ['leaving', 'l']])

export default function ModeShareChart({ data }: { data: HourlyRecord[] }) {
  const [direction, setDirection] = useUrlState('md', dirParam)
  const [requestedMode, setMode] = useUrlState('mm', modeParam)
  const [value, setValue] = useUrlState('mv', valueParam)
  const mode = resolveMode(requestedMode, MODES)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  // Each mode's daily total: its 24 hours summed
  const { years, series } = useMemo(() => {
    const filtered = data.filter(r => r.category === 'mode' && r.direction === direction)
    const years = [...new Set(filtered.map(r => r.year))].sort()
    const series = MODE_ORDER.map(m => ({
      name: m,
      color: MODE_COLORS[m],
      values: years.map(y => filtered.filter(r => r.key === m && r.year === y).reduce((sum, r) => sum + r.persons, 0)),
    }))
    return { years, series }
  }, [data, direction])

  const { traces, barmode, yaxis } = seriesTraces(years, series, { mode, value })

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
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(value === 'pct' ? 'Share of persons' : 'Persons', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin,
  }

  return (
    <div ref={ref}>
      <h2>Daily persons {direction} the <Abbr title="Central Business District — Manhattan below 60th St">CBD</Abbr> by mode</h2>
      <p className="chart-subtitle">All sectors, 24hr total, Fall business day{value === 'pct' && ', share of all modes'}</p>
      <div ref={plotRef} className="chart-bleed">
        <Plot data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each year's total" />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
      </div>
    </div>
  )
}
