import { useMemo, useRef } from 'react'
import type { Layout } from 'pltly/svg'
import { useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react/svg'
import { Plot } from './Plot'
import { hourTicks, legendBelow, seriesTraces } from 'pltly/plotly'
import { FADE_OPACITY, labelModes, labelParam, legendModeParam, modeParam, type PlotMode, resolveLabels, resolveMode, valueParam } from 'pltly/core'
import { useUrlState } from 'use-prms'
import type { HourlyRecord } from '../lib/hourly-types'
import { usePageYear } from '../lib/page-year'
import { YearSlider } from './YearSlider'
import { type Breakdown, breakdownParam, cbdDirParam, HOUR_NAMES, hourlySeries, hourlyYears } from '../lib/nyc-series'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { LabelToggle, LegendModeToggle, ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { CBD_DIR_OPTIONS, MODE_OPTION, SECTOR_OPTION } from '../lib/control-options'
import { Abbr } from './Tooltip'
import { NYC_PARAMS } from '../lib/param-docs'


const BREAKDOWN_OPTIONS: ToggleOption<Breakdown>[] = [
  { value: 'mode', ...MODE_OPTION },
  { value: 'sector', ...SECTOR_OPTION },
]

/** 6–7 series × 24 hours: too many bars to group. */
const MODES: PlotMode[] = ['stack', 'lines']


export default function HourlyChart({ data }: { data: HourlyRecord[] }) {
  const years = useMemo(() => hourlyYears(data), [data])
  const [year, setYear] = usePageYear(years)
  const [direction, setDirection] = useUrlState('hd', cbdDirParam, { describe: NYC_PARAMS.hourly.dir })
  const [breakdown, setBreakdown] = useUrlState('hb', breakdownParam, { describe: NYC_PARAMS.hourly.breakdown })
  const [requestedMode, setMode] = useUrlState('hm', modeParam, { describe: NYC_PARAMS.hourly.mode })
  const [value, setValue] = useUrlState('hv', valueParam, { describe: NYC_PARAMS.hourly.value })
  const [legendMode, setLegendMode] = useUrlState('hl', legendModeParam, { describe: NYC_PARAMS.hourly.legend })
  const [requestedLabels, setLabels] = useUrlState('hn', labelParam, { describe: NYC_PARAMS.hourly.labels })
  const mode = resolveMode(requestedMode, MODES)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const series = useMemo(() => hourlySeries(data, direction, breakdown, year), [data, direction, breakdown, year])

  const ticks = hourTicks(plotWidth)

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const bargap = 0.15
  const labelOpts = labelModes(mode, value)
  const labels = resolveLabels(requestedLabels, labelOpts)
  const { traces, barmode, yaxis, uniformtext, annotations, labels: shownLabels, labelOptions } = seriesTraces(HOUR_NAMES, series, {
    mode, value, labels, plotWidth, plotHeight, bargap,
  })
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Layout = {
    ...base,
    barmode,
    ...uniformtext && { uniformtext },
    annotations,
    bargap,
    xaxis: {
      ...base.xaxis,
      type: 'category',
      tickmode: 'array',
      tickvals: ticks.idxs.map(i => HOUR_NAMES[i]),
      ticktext: ticks.text,
      tickangle: 0,
    },
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(value === 'pct' ? 'Share of persons' : 'Persons', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin,
  }

  return (
    <div ref={ref}>
      <h2>Persons {direction} the <Abbr title="Central Business District — Manhattan below 60th St">CBD</Abbr> by hour</h2>
      <p className="chart-subtitle">{year}, Fall business day{value === 'pct' && `, share of each hour's total`}</p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={mode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each hour's total" />
        <LabelToggle options={labelOptions} value={shownLabels} onChange={setLabels} />
        <Toggle aria-label="Group by" options={BREAKDOWN_OPTIONS} value={breakdown} onChange={setBreakdown} />
        <Toggle aria-label="Direction" options={CBD_DIR_OPTIONS} value={direction} onChange={setDirection} />
        <YearSlider years={years} value={year} onChange={setYear} />
      </div>
    </div>
  )
}
