import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react'
import { legendBelow, type PlotSeries, seriesTraces, yearTicks } from 'pltly/plotly'
import { FADE_OPACITY, labelModes, labelParam, legendModeParam, modeParam, type PlotMode, resolveLabels, resolveMode, valueParam } from 'pltly/core'
import { useUrlState } from 'use-prms'
import type { EmploymentRecord, ReverseRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import { breakdownParam, type Breakdown } from '../lib/nyc-series'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { LabelToggle, LegendModeToggle, ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { MODE_OPTION, SECTOR_OPTION } from '../lib/control-options'
import { Abbr } from './Tooltip'
import { HISTORY_PARAMS } from '../lib/param-docs'

const MODES: PlotMode[] = ['stack', 'group', 'lines']

const BREAKDOWN_OPTIONS: ToggleOption<Breakdown>[] = [
  { value: 'mode', ...MODE_OPTION, tooltip: 'By how they traveled' },
  { value: 'sector', ...SECTOR_OPTION, tooltip: 'By the sector they left through' },
]

interface Series {
  label: string
  color: string
  /** `reverse.json` keys summed into this series */
  keys: string[]
}

// Bottom to top, as in `HistoryChart`.
const MODE_SERIES: Series[] = [
  { label: 'Subway', color: MODE_COLORS.Subway, keys: ['Subway'] },
  { label: 'Auto', color: MODE_COLORS.Auto, keys: ['Auto'] },
  { label: 'Rail', color: MODE_COLORS.Rail, keys: ['Rail'] },
  { label: 'Bus', color: MODE_COLORS.Bus, keys: ['Bus'] },
  { label: 'Ferry', color: MODE_COLORS.Ferry, keys: ['Ferry'] },
  { label: 'Bicycle', color: MODE_COLORS.Bicycle, keys: ['Bike'] },
  { label: 'Tram', color: MODE_COLORS.Tramway, keys: ['Tram'] },
]
const SECTOR_SERIES: Series[] = [
  { label: 'New Jersey', color: SECTOR_COLORS.nj, keys: ['nj'] },
  { label: 'North of 60th St', color: SECTOR_COLORS['60th_street'], keys: ['60th_street'] },
  { label: 'Brooklyn', color: SECTOR_COLORS.brooklyn, keys: ['brooklyn'] },
  { label: 'Queens', color: SECTOR_COLORS.queens, keys: ['queens'] },
  { label: 'Staten Is. & Roosevelt Is.', color: SECTOR_COLORS.staten_island, keys: ['staten_island', 'roosevelt_island'] },
]

const fmtCount = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}k`

export default function ReverseChart({ data, employment }: { data: ReverseRecord[], employment: EmploymentRecord[] }) {
  const [breakdown, setBreakdown] = useUrlState('ob', breakdownParam, { describe: HISTORY_PARAMS.ob })
  const [requestedMode, setMode] = useUrlState('om', modeParam, { describe: HISTORY_PARAMS.om })
  const [value, setValue] = useUrlState('ov', valueParam, { describe: HISTORY_PARAMS.ov })
  const [legendMode, setLegendMode] = useUrlState('ol', legendModeParam, { describe: HISTORY_PARAMS.ol })
  const [requestedLabels, setLabels] = useUrlState('on', labelParam, { describe: HISTORY_PARAMS.on })
  const mode = resolveMode(requestedMode, MODES)
  const labels = resolveLabels(requestedLabels, labelModes(mode, value))
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const { years, series } = useMemo(() => {
    const rows = data.filter(r => r.group === breakdown)
    const years = [...new Set(rows.map(r => r.year))].sort((a, b) => a - b)
    const series: PlotSeries[] = (breakdown === 'mode' ? MODE_SERIES : SECTOR_SERIES).map(({ label, color, keys }) => ({
      name: label,
      color,
      values: years.map(y => rows.filter(r => r.year === y && keys.includes(r.key)).reduce((sum, r) => sum + r.persons, 0)),
    }))
    return { years, series }
  }, [data, breakdown])

  // Against the morning's inbound peak period (Table 3), in the latest year both cover.
  const ratio = useMemo(() => {
    const leaving = new Map<number, number>()
    for (const r of data) if (r.group === 'sector') leaving.set(r.year, (leaving.get(r.year) ?? 0) + r.persons)
    const year = Math.max(...employment.filter(e => e.entries_peak_period && leaving.has(e.year)).map(e => e.year))
    const entering = employment.find(e => e.year === year)!.entries_peak_period!
    return { year, leaving: leaving.get(year)!, entering }
  }, [data, employment])

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const { traces, barmode, yaxis, uniformtext, annotations, labels: shownLabels, labelOptions } = seriesTraces(years, series, {
    mode, value, unit: ' people', labels, plotWidth, plotHeight,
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
    yaxis: { ...base.yaxis, ...yaxis, title: yTitle(value === 'pct' ? 'Share of people leaving' : 'People', narrow) },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin,
  }

  return (
    <div ref={ref}>
      <h2>People leaving the <Abbr title="Manhattan below 60th St">Hub</Abbr> in the morning peak, {years[0]}–{years[years.length - 1]}</h2>
      <p className="chart-subtitle">
        7–10 AM on a fall business day, against the inbound flow (reverse commuters, and trips passing through){value === 'pct' && `; share of each year's total, by ${breakdown}`}.
        {' '}In {ratio.year}, {fmtCount(ratio.leaving)} left while {fmtCount(ratio.entering)} entered: {Math.round(100 * ratio.leaving / ratio.entering)}% as many.
      </p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY} data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <Toggle options={BREAKDOWN_OPTIONS} value={breakdown} onChange={setBreakdown} />
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={mode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each year's total" />
        <LabelToggle options={labelOptions} value={shownLabels} onChange={setLabels} />
      </div>
    </div>
  )
}
