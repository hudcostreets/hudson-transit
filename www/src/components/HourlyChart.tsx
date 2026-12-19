import { useMemo, useRef } from 'react'
import type { Layout } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { codeParam, intParam, useUrlState } from 'use-prms'
import type { HourlyRecord } from '../lib/hourly-types'
import type { Direction } from '../lib/types'
import { legendBelow } from '../lib/legend'
import { MODE_COLORS, MODE_ORDER } from '../lib/mode-share-colors'
import { chartLayout, marginL, PLOT_PX, yTitle } from '../lib/plot-layout'
import { modeParam, resolveMode, valueParam, type PlotMode } from '../lib/plot-modes'
import { seriesTraces } from '../lib/series-traces'
import { hourTicks } from '../lib/ticks'
import { usePlotAreaWidth } from '../lib/usePlotAreaWidth'
import { ModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

const SECTOR_COLORS: Record<string, string> = {
  '60th_street': '#e8a838',
  'brooklyn': '#e05555',
  'queens': '#7b68ee',
  'nj': '#2daa6e',
  'staten_island': '#0099c6',
  'roosevelt_island': '#990099',
}

const SECTOR_LABELS: Record<string, string> = {
  '60th_street': '60th Street',
  'brooklyn': 'Brooklyn',
  'queens': 'Queens',
  'nj': 'New Jersey',
  'staten_island': 'Staten Island',
  'roosevelt_island': 'Roosevelt Island',
}

const SECTOR_ORDER = ['60th_street', 'brooklyn', 'queens', 'nj', 'staten_island', 'roosevelt_island']

const DIR_OPTIONS: ToggleOption<Direction>[] = [
  { value: 'entering', label: 'Entering', tooltip: 'Entering the CBD' },
  { value: 'leaving', label: 'Leaving', tooltip: 'Leaving the CBD' },
]

type Breakdown = 'mode' | 'sector'
const BREAKDOWN_OPTIONS: ToggleOption<Breakdown>[] = [
  { value: 'mode', label: 'By mode' },
  { value: 'sector', label: 'By sector' },
]

/** 6–7 series × 24 hours: too many bars to group. */
const MODES: PlotMode[] = ['stack', 'lines']
const dirParam = codeParam<Direction>('entering', [['entering', 'e'], ['leaving', 'l']])
const breakdownParam = codeParam<Breakdown>('mode', [['mode', 'm'], ['sector', 's']])

const HOURS = Array.from({ length: 24 }, (_, h) => h)
/** Category names for the x axis, which the hover label shows ("8am"); tick labels are shorter (`hourTicks`). */
const HOUR_NAMES = HOURS.map(h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`)

export default function HourlyChart({ data }: { data: HourlyRecord[] }) {
  const years = useMemo(() => [...new Set(data.filter(r => r.category === 'mode').map(r => r.year))].sort(), [data])
  const latest = years[years.length - 1]
  const yearParam = useMemo(() => intParam(latest), [latest])
  const [year, setYear] = useUrlState('hy', yearParam)
  const [direction, setDirection] = useUrlState('hd', dirParam)
  const [breakdown, setBreakdown] = useUrlState('hb', breakdownParam)
  const [requestedMode, setMode] = useUrlState('hm', modeParam)
  const [value, setValue] = useUrlState('hv', valueParam)
  const mode = resolveMode(requestedMode, MODES)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  const series = useMemo(() => {
    const filtered = data.filter(r => r.category === breakdown && r.direction === direction && r.year === year)
    const keys = breakdown === 'mode' ? MODE_ORDER : SECTOR_ORDER
    return keys.map(key => {
      const byHour = new Map(filtered.filter(r => r.key === key).map(r => [r.hour, r.persons]))
      return {
        name: breakdown === 'mode' ? key : SECTOR_LABELS[key] ?? key,
        color: breakdown === 'mode' ? MODE_COLORS[key] : SECTOR_COLORS[key],
        values: HOURS.map(h => byHour.get(h) ?? 0),
      }
    }).filter(s => s.values.some(v => v > 0))
  }, [data, direction, breakdown, year])

  const { traces, barmode, yaxis } = seriesTraces(HOUR_NAMES, series, { mode, value })
  const ticks = hourTicks(plotWidth)

  const plotHeight = narrow ? PLOT_PX.narrow : PLOT_PX.wide
  const { legend, marginB } = legendBelow({ names: series.map(s => s.name), plotWidth, plotHeight })
  const margin = { t: 10, r: 10, l: marginL(narrow), b: marginB }
  const base = chartLayout(theme)
  const layout: Partial<Layout> = {
    ...base,
    barmode,
    bargap: 0.15,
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
        <Plot data={traces} layout={layout} style={{ height: margin.t + plotHeight + marginB }} />
      </div>
      <div className="chart-controls">
        <ModeToggle modes={MODES} value={mode} onChange={setMode} />
        <ValueToggle value={value} onChange={setValue} pctOf="each hour's total" />
        <Toggle options={BREAKDOWN_OPTIONS} value={breakdown} onChange={setBreakdown} />
        <Toggle options={DIR_OPTIONS} value={direction} onChange={setDirection} />
        <label className="slider-control">
          <span>Year</span>
          <input
            type="range"
            min={years[0]}
            max={latest}
            step={1}
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            aria-label="Year"
          />
          <span className="slider-value">{year}</span>
        </label>
      </div>
    </div>
  )
}
