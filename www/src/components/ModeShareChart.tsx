import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { useUrlState } from 'use-prms'
import type { HourlyRecord } from '../lib/hourly-types'
import type { Direction } from '../lib/types'
import { legendBelow } from '../lib/legend'
import { cbdDirParam, modeShareSeries } from '../lib/nyc-series'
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

/** Seven modes over 13 years: too many bars to group. */
const MODES: PlotMode[] = ['stack', 'lines']

export default function ModeShareChart({ data }: { data: HourlyRecord[] }) {
  const [direction, setDirection] = useUrlState('md', cbdDirParam)
  const [requestedMode, setMode] = useUrlState('mm', modeParam)
  const [value, setValue] = useUrlState('mv', valueParam)
  const [legendMode, setLegendMode] = useUrlState('ml', legendModeParam)
  const [requestedLabels, setLabels] = useUrlState('mn', labelParam)
  const mode = resolveMode(requestedMode, MODES)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const { years, series } = useMemo(() => modeShareSeries(data, direction), [data, direction])


  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const labelOpts = labelModes(mode, value)
  const labels = resolveLabels(requestedLabels, labelOpts)
  const { traces, barmode, yaxis, uniformtext, annotations } = seriesTraces(years, series, {
    mode, value, labels, plotWidth, plotHeight,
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
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(value === 'pct' ? 'Share of persons' : 'Persons', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin,
  }

  return (
    <div ref={ref}>
      <h2>Daily persons {direction} the <Abbr title="Central Business District — Manhattan below 60th St">CBD</Abbr> by mode</h2>
      <p className="chart-subtitle">All sectors, 24hr total, Fall business day{value === 'pct' && ', share of all modes'}</p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={mode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each year's total" />
        <LabelToggle modes={labelOpts} value={labels} onChange={setLabels} />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
      </div>
    </div>
  )
}
