import { useMemo } from 'react'
import type { Annotations, Layout, PlotData } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { themedLayout } from 'pltly/plotly'
import { codeParam, useUrlState } from 'use-prms'
import type { CrowdingRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import Toggle, { type ToggleOption } from './Toggle'

type View = 'sectors' | 'nj' | '60th_street' | 'brooklyn' | 'queens'

const viewParam = codeParam<View>('sectors', [
  ['sectors', 'a'], ['nj', 'nj'], ['60th_street', '60'], ['brooklyn', 'bk'], ['queens', 'qn'],
])
const VIEW_OPTIONS: ToggleOption<View>[] = [
  { value: 'sectors', label: 'Sectors', tooltip: 'Each sector\'s average, all transit modes' },
  { value: 'nj', label: 'NJ', tooltip: 'PATH, NJ Transit / Amtrak rail, and buses from NJ' },
  { value: '60th_street', label: '60th St', tooltip: 'Subways, Metro-North / Amtrak, and buses from north of 60th St' },
  { value: 'brooklyn', label: 'Brooklyn' },
  { value: 'queens', label: 'Queens' },
]

/** Outlier years left off the y-axis range: trains and buses ran nearly empty. */
const OFF_SCALE_YEARS = [2020]

interface Line {
  label: string
  color: string
  dash?: 'solid' | 'dot' | 'dash'
  /** Marker shape: a second cue where colors are close (North of 60th St vs. Queens) */
  symbol?: string
  match: (r: CrowdingRecord) => boolean
}

const SECTOR_SYMBOLS: Record<Exclude<View, 'sectors'>, string> = {
  nj: 'circle',
  '60th_street': 'square',
  brooklyn: 'diamond',
  queens: 'triangle-up',
}

const SECTOR_LABELS: Record<Exclude<View, 'sectors'>, string> = {
  nj: 'New Jersey',
  '60th_street': 'North of 60th St',
  brooklyn: 'Brooklyn',
  queens: 'Queens',
}

function lines(view: View, hubColor: string): Line[] {
  const hub: Line = { label: 'Whole Hub', color: hubColor, dash: 'dash', match: r => r.sector === 'all' }
  if (view === 'sectors') {
    return [
      ...(['nj', '60th_street', 'brooklyn', 'queens'] as const).map(s => ({
        label: SECTOR_LABELS[s],
        color: SECTOR_COLORS[s],
        symbol: SECTOR_SYMBOLS[s],
        match: (r: CrowdingRecord) => r.sector === s && r.mode === 'All',
      })),
      hub,
    ]
  }
  const of = (mode: CrowdingRecord['mode']) => (r: CrowdingRecord) => r.sector === view && r.mode === mode
  const modes: Line[] = view === 'nj'
    ? [
      { label: 'PATH', color: MODE_COLORS.Subway, match: of('Subway') },
      { label: 'Rail', color: MODE_COLORS.Rail, match: of('Rail') },
      { label: 'Bus', color: MODE_COLORS.Bus, match: of('Bus') },
    ]
    : view === '60th_street'
      ? [
        { label: 'Subway express', color: MODE_COLORS.Subway, match: of('Subway express') },
        { label: 'Subway local', color: MODE_COLORS.Subway, dash: 'dot', match: of('Subway local') },
        { label: 'Rail', color: MODE_COLORS.Rail, match: of('Rail') },
        { label: 'Bus', color: MODE_COLORS.Bus, match: of('Bus') },
      ]
      : [
        { label: 'Subway', color: MODE_COLORS.Subway, match: of('Subway') },
        { label: 'Rail', color: MODE_COLORS.Rail, match: of('Rail') },
        { label: 'Bus', color: MODE_COLORS.Bus, match: of('Bus') },
      ]
  return [...modes, hub]
}

export default function CrowdingChart({ data }: { data: CrowdingRecord[] }) {
  const [view, setView] = useUrlState('cr', viewParam)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()

  const { traces, yMax, offScale } = useMemo(() => {
    const traces: Partial<PlotData>[] = []
    let yMax = 0
    const offScale: number[] = []
    for (const line of lines(view, theme.font)) {
      const rs = data.filter(line.match).sort((a, b) => a.year - b.year)
      if (!rs.length) continue
      for (const r of rs) {
        if (OFF_SCALE_YEARS.includes(r.year)) offScale.push(r.sq_ft)
        else yMax = Math.max(yMax, r.sq_ft)
      }
      traces.push({
        type: 'scatter',
        name: line.label,
        x: rs.map(r => r.year),
        y: rs.map(r => r.sq_ft),
        mode: 'lines+markers',
        line: { color: line.color, width: 2, dash: line.dash ?? 'solid' },
        marker: { size: line.symbol ? 7 : 5, color: line.color, symbol: line.symbol ?? 'circle' },
        hovertemplate: `%{y:.1f} sq ft<extra>${line.label}</extra>`,
      })
    }
    return { traces, yMax, offScale }
  }, [data, view, theme.font])

  const years = useMemo(() => [...new Set(data.map(r => r.year))].sort((a, b) => a - b), [data])
  const top = Math.ceil(yMax * 1.1)

  // Some 2020 values can still fit (e.g. 60th St, where 2021 buses set a high range); label only what's cut off
  const offMax = Math.max(...offScale)
  const annotations: Partial<Annotations>[] = offMax > top
    ? OFF_SCALE_YEARS.map(year => ({
      x: year, y: top, yanchor: 'bottom', showarrow: false,
      text: `${year}: up to ${offMax.toFixed(0)} sq ft, off the chart`,
      font: { size: 10, color: theme.font },
      bgcolor: theme.annBg,
    }))
    : []

  const baseLayout = themedLayout(theme)
  const layout: Partial<Layout> = {
    ...baseLayout,
    title: { text: '' },
    xaxis: { ...baseLayout.xaxis, dtick: 2, range: [years[0] - 0.5, years[years.length - 1] + 0.5] },
    yaxis: {
      ...baseLayout.yaxis,
      title: { text: 'Sq ft per rider', font: { size: 12 } },
      range: [0, top],
    },
    legend: {
      orientation: 'h' as const,
      x: 0.5, y: -0.1,
      xanchor: 'center' as const,
      font: { color: theme.font, size: 11 },
    },
    annotations,
    margin: { t: 25, r: 10, b: 50, l: narrow ? 45 : 60 },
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
      <h2>Room per rider at 8&ndash;9 AM, {years[0]}&ndash;{years[years.length - 1]}</h2>
      <p className="chart-subtitle">
        Average floor space per transit rider entering the Hub, in square feet. Lower means more crowded.
      </p>
      <Plot
        data={traces}
        layout={layout}
        style={{ height: narrow ? 400 : 480 }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 8 }}>
        <Toggle options={VIEW_OPTIONS} value={view} onChange={setView} />
      </div>
    </div>
  )
}
