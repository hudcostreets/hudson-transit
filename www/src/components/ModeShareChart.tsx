import { useMemo, useRef } from 'react'
import type { Layout } from 'pltly/svg'
import { useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react/svg'
import { Plot } from './Plot'
import { legendBelow, seriesTraces, yearTicks } from 'pltly/plotly'
import { FADE_OPACITY, labelModes, labelParam, legendModeParam, modeParam, type PlotMode, resolveLabels, resolveMode, valueParam } from 'pltly/core'
import { useUrlState } from 'use-prms'
import type { HourlyRecord } from '../lib/hourly-types'
import { cbdDirParam, modeShareSeries } from '../lib/nyc-series'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { LabelToggle, LegendModeToggle, ModeToggle, ValueToggle } from './PlotToggles'
import Toggle from './Toggle'
import { CBD_DIR_OPTIONS } from '../lib/control-options'
import { Abbr } from './Tooltip'
import { NYC_PARAMS } from '../lib/param-docs'


/** Seven modes over 13 years: too many bars to group. */
const MODES: PlotMode[] = ['stack', 'lines']

export default function ModeShareChart({ data }: { data: HourlyRecord[] }) {
  const [direction, setDirection] = useUrlState('md', cbdDirParam, { describe: NYC_PARAMS.daily.dir })
  const [requestedMode, setMode] = useUrlState('mm', modeParam, { describe: NYC_PARAMS.daily.mode })
  const [value, setValue] = useUrlState('mv', valueParam, { describe: NYC_PARAMS.daily.value })
  const [legendMode, setLegendMode] = useUrlState('ml', legendModeParam, { describe: NYC_PARAMS.daily.legend })
  const [requestedLabels, setLabels] = useUrlState('mn', labelParam, { describe: NYC_PARAMS.daily.labels })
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
  const { traces, barmode, yaxis, uniformtext, annotations, labels: shownLabels, labelOptions } = seriesTraces(years, series, {
    mode, value, labels, plotWidth, plotHeight,
  })
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Layout = {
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
        <LabelToggle options={labelOptions} value={shownLabels} onChange={setLabels} />
        <Toggle aria-label="Direction" options={CBD_DIR_OPTIONS} value={direction} onChange={setDirection} />
      </div>
    </div>
  )
}
