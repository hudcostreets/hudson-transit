import { useMemo } from 'react'
import type { Annotations, Layout, PlotData } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { themedLayout } from 'pltly/plotly'
import { codeParam, useUrlState } from 'use-prms'
import type { HistoryRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import Toggle, { type ToggleOption } from './Toggle'
import { Abbr } from './Tooltip'

type By = 'mode' | 'sector' | 'vehicles'
type Units = 'count' | 'pct'

const byParam = codeParam<By>('mode', [['mode', 'm'], ['sector', 's'], ['vehicles', 'v']])
const unitsParam = codeParam<Units>('count', [['count', 'n'], ['pct', 'p']])

const BY_OPTIONS: ToggleOption<By>[] = [
  { value: 'mode', label: 'By mode', tooltip: 'People entering, by how they traveled' },
  { value: 'sector', label: 'By sector', tooltip: 'People entering, by where they came from' },
  { value: 'vehicles', label: 'Vehicles', tooltip: 'Autos, taxis, vans and trucks entering, by sector' },
]
const UNITS_OPTIONS: ToggleOption<Units>[] = [
  { value: 'count', label: 'Total' },
  { value: 'pct', label: '%' },
]

interface Series {
  label: string
  color: string
  /** `history.json` keys summed into this series */
  keys: string[]
}

// Bottom to top. Subway at the bottom, as in `ModeShareChart`; NJ at the bottom of the sector
// stacks, so its own trend reads off a flat baseline.
const MODE_SERIES: Series[] = [
  { label: 'Subway', color: MODE_COLORS.Subway, keys: ['Subway'] },
  { label: 'Auto', color: MODE_COLORS.Auto, keys: ['Auto'] },
  { label: 'Rail', color: MODE_COLORS.Rail, keys: ['Rail'] },
  { label: 'Bus', color: MODE_COLORS.Bus, keys: ['Bus'] },
  { label: 'Ferry', color: MODE_COLORS.Ferry, keys: ['Ferry'] },
  { label: 'Bicycle', color: MODE_COLORS.Bicycle, keys: ['Bike'] },
  { label: 'Trolley & tram', color: MODE_COLORS.Tramway, keys: ['Trolley', 'Tram'] },
]
const SECTOR_SERIES: Series[] = [
  { label: 'New Jersey', color: SECTOR_COLORS.nj, keys: ['nj'] },
  { label: 'North of 60th St', color: SECTOR_COLORS['60th_street'], keys: ['60th_street'] },
  { label: 'Brooklyn', color: SECTOR_COLORS.brooklyn, keys: ['brooklyn'] },
  { label: 'Queens', color: SECTOR_COLORS.queens, keys: ['queens'] },
  { label: 'Staten Is. & Roosevelt Is.', color: '#8c8c8c', keys: ['staten_island', 'roosevelt_island'] },
]

const fmtM = (n: number) => `${(n / 1e6).toFixed(2)}M`

export default function HistoryChart({ data }: { data: HistoryRecord[] }) {
  const [by, setBy] = useUrlState('by', byParam)
  const [units, setUnits] = useUrlState('u', unitsParam)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()

  const group = by === 'vehicles' ? 'vehicles' : by
  const seriesDefs = by === 'mode' ? MODE_SERIES : SECTOR_SERIES
  const noun = by === 'vehicles' ? 'Vehicles' : 'People'

  const { years, traces, totals } = useMemo(() => {
    const records = data.filter(r => r.group === group)
    const years = [...new Set(records.map(r => r.year))].sort((a, b) => a - b)
    const value = new Map<string, number>()
    for (const r of records) value.set(`${r.year}|${r.key}`, r.thousands * 1000)
    const totals = years.map(y => records.filter(r => r.year === y).reduce((s, r) => s + r.thousands * 1000, 0))
    const pct = units === 'pct'
    const traces: Partial<PlotData>[] = seriesDefs
      .map(s => {
        const ys = years.map(y => {
          const vs = s.keys.map(k => value.get(`${y}|${k}`)).filter((v): v is number => v !== undefined)
          return vs.length ? vs.reduce((a, b) => a + b, 0) : 0
        })
        return { s, ys }
      })
      .filter(({ ys }) => ys.some(v => v > 0))
      .map(({ s, ys }) => ({
        type: 'scatter' as const,
        name: s.label,
        x: years,
        y: ys,
        stackgroup: 'one',
        groupnorm: pct ? 'percent' as const : '' as const,
        mode: 'lines' as const,
        line: { color: s.color, width: 1 },
        fillcolor: s.color,
        hovertemplate: pct ? `%{y:.1f}%<extra>${s.label}</extra>` : `%{y:,.0f}<extra>${s.label}</extra>`,
      }))
    return { years, traces, totals }
  }, [data, group, seriesDefs, units])

  // Survey years are irregular before 1992: mark them along the bottom.
  const surveyTicks: Partial<PlotData> = {
    type: 'scatter',
    x: years,
    y: years.map(() => 0),
    mode: 'markers',
    marker: { symbol: 'line-ns', size: 6, line: { width: 1, color: theme.font } },
    hoverinfo: 'skip',
    showlegend: false,
    cliponaxis: false,
  }

  const annotations = useMemo((): Partial<Annotations>[] => {
    if (units === 'pct') return []
    const at = (year: number) => totals[years.indexOf(year)]
    const peak = years.reduce((best, y, i) => totals[i] > at(best) ? y : best, years[0])
    const marks: [number, string, number][] = [
      [peak, `${peak}: ${fmtM(at(peak))}`, -30],
      [2020, `2020: ${fmtM(at(2020))}`, -30],
      [years[years.length - 1], `${years[years.length - 1]}: ${fmtM(at(years[years.length - 1]))}`, -30],
    ]
    const first = years[0]
    if (by !== 'vehicles') marks.unshift([1948, `1948: ${fmtM(at(1948))}`, -30])
    marks.unshift([first, `${first}: ${fmtM(at(first))}`, -25])
    const seen = new Set<number>()
    return marks
      .filter(([y]) => years.includes(y) && !seen.has(y) && seen.add(y))
      .map(([x, text, ay]) => ({
        x, y: at(x), text,
        // Ends lean inward, so their labels stay inside the plot
        showarrow: true, arrowhead: 0, ax: x === years[years.length - 1] ? -25 : x === first ? 35 : 0, ay,
        font: { size: 11, color: theme.font },
        bgcolor: theme.annBg,
      }))
  }, [by, totals, years, units, theme.font, theme.annBg])

  const baseLayout = themedLayout(theme)
  const layout: Partial<Layout> = {
    ...baseLayout,
    title: { text: '' },
    xaxis: { ...baseLayout.xaxis, dtick: 10, range: [years[0] - 1, years[years.length - 1] + 1] },
    yaxis: {
      ...baseLayout.yaxis,
      title: { text: units === 'pct' ? `Share of ${noun.toLowerCase()} (%)` : noun, font: { size: 12 } },
      tickformat: units === 'pct' ? '.0f' : '~s',
      rangemode: 'tozero' as const,
      ...(units === 'pct' ? { range: [0, 100] } : {}),
    },
    legend: {
      orientation: 'h' as const,
      x: 0.5, y: -0.1,
      xanchor: 'center' as const,
      traceorder: 'normal' as const,
      font: { color: theme.font, size: 11 },
    },
    annotations,
    margin: { t: 30, r: 15, b: 50, l: narrow ? 50 : 65 },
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
      <h2>
        {by === 'vehicles' ? 'Motor vehicles' : 'People'} entering the <Abbr title="NYMTC's term for Manhattan's Central Business District, below 60th St">Hub</Abbr>, {years[0]}&ndash;{years[years.length - 1]}
      </h2>
      <p className="chart-subtitle">
        24 hours on a fall business day, in NYMTC&rsquo;s survey years (ticks along the bottom)
      </p>
      <Plot
        data={[...traces, surveyTicks]}
        layout={layout}
        style={{ height: narrow ? 420 : 520 }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 }}>
        <Toggle options={BY_OPTIONS} value={by} onChange={setBy} />
        <Toggle options={UNITS_OPTIONS} value={units} onChange={setUnits} />
      </div>
    </div>
  )
}
