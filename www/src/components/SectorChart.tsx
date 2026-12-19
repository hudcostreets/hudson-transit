import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { useUrlState } from 'use-prms'
import type { CrossingRecord, Direction } from '../lib/types'
import { timeOptions, timeParam, timeWindow } from '../lib/time-period'
import { legendBelow } from '../lib/legend'
import { cbdDirParam, sectorSeries } from '../lib/nyc-series'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { FADE_OPACITY, labelModes, labelParam, legendModeParam, modeParam, type PlotMode, resolveLabels, resolveMode, valueParam } from '../lib/plot-modes'
import { seriesTraces } from '../lib/series-traces'
import { yearTicks } from '../lib/ticks'
import { usePlotAreaWidth } from '../lib/usePlotAreaWidth'
import { LabelToggle, LegendModeToggle, ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

const DIR_OPTIONS: ToggleOption<Direction>[] = [
  { value: 'entering', label: 'Entering', tooltip: 'Entering the CBD' },
  { value: 'leaving', label: 'Leaving', tooltip: 'Leaving the CBD' },
]

const MODES: PlotMode[] = ['stack', 'group', 'lines']

export default function SectorChart({ data }: { data: CrossingRecord[] }) {
  const [direction, setDirection] = useUrlState('sd', cbdDirParam)
  const [timePeriod, setTimePeriod] = useUrlState('st', timeParam)
  const [requestedMode, setMode] = useUrlState('sm', modeParam)
  const [value, setValue] = useUrlState('sv', valueParam)
  const [legendMode, setLegendMode] = useUrlState('sl', legendModeParam)
  const [requestedLabels, setLabels] = useUrlState('sn', labelParam)
  const mode = resolveMode(requestedMode, MODES)
  const labelOpts = labelModes(mode, value)
  const labels = resolveLabels(requestedLabels, labelOpts)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const { years, series } = useMemo(() => sectorSeries(data, direction, timePeriod), [data, direction, timePeriod])

  const timeLabel = timeWindow(timePeriod, direction)

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const { traces, barmode, yaxis, uniformtext, annotations } = seriesTraces(years, series, {
    mode, value, unit: ' vehicles', labels, plotWidth, plotHeight,
  })
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Partial<Layout> = {
    ...base,
    barmode,
    ...uniformtext && { uniformtext },
    annotations,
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
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={mode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each year's total" />
        <LabelToggle modes={labelOpts} value={labels} onChange={setLabels} />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
        <Toggle options={timeOptions(direction)} value={timePeriod} onChange={setTimePeriod} />
      </div>
    </div>
  )
}
