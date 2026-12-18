import { useMemo } from 'react'
import type { Layout, PlotData, Shape } from 'plotly.js'
import { Plot, useContainerWidth, useBreakpoints, useTheme } from 'pltly/react'
import { themedLayout } from 'pltly/plotly'
import { useActions } from 'use-kbd'
import { codeParam, codesParam, useUrlState, type Param } from 'use-prms'
import type { CrowdingRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import FilterDropdown, { type FilterItem } from './FilterDropdown'
import Toggle, { type ToggleOption } from './Toggle'

type SectorKey = 'nj' | '60th_street' | 'brooklyn' | 'queens' | 'staten_island' | 'roosevelt_island'
type ModeKey = 'subway' | 'rail' | 'bus' | 'ferry' | 'tram'
type GroupBy = 'sector' | 'mode'

const SECTORS: SectorKey[] = ['nj', '60th_street', 'brooklyn', 'queens', 'staten_island', 'roosevelt_island']
const MAIN_SECTORS: SectorKey[] = ['nj', '60th_street', 'brooklyn', 'queens']
const MODES: ModeKey[] = ['subway', 'rail', 'bus', 'ferry', 'tram']

const SECTOR_INFO: Record<SectorKey, { label: string, short: string, color: string, symbol: string }> = {
  nj: { label: 'New Jersey', short: 'NJ', color: SECTOR_COLORS.nj, symbol: 'circle' },
  '60th_street': { label: 'North of 60th St', short: '60th St', color: SECTOR_COLORS['60th_street'], symbol: 'square' },
  brooklyn: { label: 'Brooklyn', short: 'Brooklyn', color: SECTOR_COLORS.brooklyn, symbol: 'diamond' },
  queens: { label: 'Queens', short: 'Queens', color: SECTOR_COLORS.queens, symbol: 'triangle-up' },
  // Gray, as in `HistoryChart`: the shared sector orange would collide with NJ's
  staten_island: { label: 'Staten Island', short: 'Staten Is.', color: '#8c8c8c', symbol: 'star' },
  roosevelt_island: { label: 'Roosevelt Island', short: 'Roosevelt Is.', color: SECTOR_COLORS.roosevelt_island, symbol: 'x' },
}
const MODE_INFO: Record<ModeKey, { label: string, color: string }> = {
  subway: { label: 'Subway & PATH', color: MODE_COLORS.Subway },
  rail: { label: 'Rail', color: MODE_COLORS.Rail },
  bus: { label: 'Bus', color: MODE_COLORS.Bus },
  ferry: { label: 'Ferry', color: MODE_COLORS.Ferry },
  tram: { label: 'Tram', color: MODE_COLORS.Tramway },
}

/** Table 8's (sector, mode) series; each sector also has an all-modes row (`mode: 'All'`). */
interface Leaf {
  sector: SectorKey
  mode: CrowdingRecord['mode']
  key: ModeKey
  label: string
  /** Within one color, a second cue for the mode */
  dash: 'solid' | 'dot' | 'dash' | 'dashdot'
}
const leaf = (sector: SectorKey, mode: CrowdingRecord['mode'], key: ModeKey, label: string, dash: Leaf['dash'] = 'solid'): Leaf =>
  ({ sector, mode, key, label, dash })
const LEAVES: Leaf[] = [
  leaf('nj', 'Subway', 'subway', 'PATH'),
  leaf('nj', 'Rail', 'rail', 'rail', 'dash'),
  leaf('nj', 'Bus', 'bus', 'bus', 'dashdot'),
  leaf('60th_street', 'Subway express', 'subway', 'subway express'),
  leaf('60th_street', 'Subway local', 'subway', 'subway local', 'dot'),
  leaf('60th_street', 'Rail', 'rail', 'rail', 'dash'),
  leaf('60th_street', 'Bus', 'bus', 'bus', 'dashdot'),
  leaf('brooklyn', 'Subway', 'subway', 'subway'),
  leaf('brooklyn', 'Bus', 'bus', 'bus', 'dashdot'),
  leaf('queens', 'Subway', 'subway', 'subway'),
  leaf('queens', 'Rail', 'rail', 'rail', 'dash'),
  leaf('queens', 'Bus', 'bus', 'bus', 'dashdot'),
  leaf('staten_island', 'Ferry', 'ferry', 'ferry'),
  leaf('roosevelt_island', 'Tram', 'tram', 'tram'),
]

const SECTOR_CODES: Record<SectorKey, string> = {
  nj: 'j', '60th_street': '6', brooklyn: 'b', queens: 'q', staten_island: 's', roosevelt_island: 'r',
}
/** Like `codesParam`, but omitted from the URL at the 4 big sectors rather than at "all". */
const sectorsParam: Param<SectorKey[]> = {
  encode: vs => vs.length === MAIN_SECTORS.length && MAIN_SECTORS.every(s => vs.includes(s))
    ? undefined
    : SECTORS.filter(s => vs.includes(s)).map(s => SECTOR_CODES[s]).join(''),
  decode: e => e === undefined
    ? MAIN_SECTORS
    : SECTORS.filter(s => e.includes(SECTOR_CODES[s])),
}
/** `c <key>` shows one sector by mode; Brooklyn takes `k`, since `c b` is buses. */
const SECTOR_KEYS: Partial<Record<SectorKey, string>> = { nj: 'j', '60th_street': '6', brooklyn: 'k', queens: 'q' }
const modesParam = codesParam<ModeKey>(MODES, { subway: 's', rail: 'r', bus: 'b', ferry: 'f', tram: 't' })
const groupByParam = codeParam<GroupBy>('sector', [['sector', 's'], ['mode', 'm']])

const GROUP_OPTIONS: ToggleOption<GroupBy>[] = [
  { value: 'sector', label: 'By sector', tooltip: 'Color by sector. A sector\'s modes merge into its overall average when all of them are shown.' },
  { value: 'mode', label: 'By mode', tooltip: 'Color by mode, one line per sector and mode' },
]
const SECTOR_ITEMS: FilterItem<SectorKey>[] = SECTORS.map(s => ({ value: s, label: SECTOR_INFO[s].label, color: SECTOR_INFO[s].color }))
const MODE_ITEMS: FilterItem<ModeKey>[] = MODES.map(m => ({ value: m, label: MODE_INFO[m].label, color: MODE_INFO[m].color }))

/** Outlier years, drawn in a band above an axis break: trains and buses ran far emptier. */
const OUTLIER_YEARS = [2020]

interface Line {
  label: string
  color: string
  dash: Leaf['dash']
  symbol: string
  sector: SectorKey | 'all'
  mode: CrowdingRecord['mode']
}

function buildLines(groupBy: GroupBy, sectors: SectorKey[], modes: ModeKey[], hubColor: string): Line[] {
  const shown = LEAVES.filter(l => sectors.includes(l.sector) && modes.includes(l.key))
  const oneSector = new Set(shown.map(l => l.sector)).size === 1
  const leafLabel = (l: Leaf) => oneSector
    ? l.label[0].toUpperCase() + l.label.slice(1)
    : `${SECTOR_INFO[l.sector].short} ${l.label}`
  const lines: Line[] = []
  if (groupBy === 'sector') {
    for (const s of SECTORS) {
      const all = LEAVES.filter(l => l.sector === s)
      const sel = shown.filter(l => l.sector === s)
      const { color, symbol, label } = SECTOR_INFO[s]
      if (sel.length > 1 && sel.length === all.length) {
        lines.push({ label, color, symbol, dash: 'solid', sector: s, mode: 'All' })
      } else {
        // Dashes tell one sector's modes apart; a lone line stays solid
        lines.push(...sel.map(l => ({ label: leafLabel(l), color, symbol, dash: sel.length > 1 ? l.dash : 'solid' as const, sector: s, mode: l.mode })))
      }
    }
  } else {
    for (const m of MODES) {
      for (const l of shown.filter(l => l.key === m)) {
        lines.push({
          label: leafLabel(l),
          color: MODE_INFO[m].color,
          symbol: SECTOR_INFO[l.sector].symbol,
          dash: l.mode === 'Subway local' ? 'dot' : 'solid',
          sector: l.sector,
          mode: l.mode,
        })
      }
    }
  }
  // Table 8's Hub-wide figure averages every mode, so it's a fair reference only when all are shown
  if (modes.length === MODES.length) {
    lines.push({ label: 'Whole Hub', color: hubColor, dash: 'dash', symbol: 'circle', sector: 'all', mode: 'All' })
  }
  return lines
}

export default function CrowdingChart({ data }: { data: CrowdingRecord[] }) {
  const [groupBy, setGroupBy] = useUrlState('cg', groupByParam)
  const [sectors, setSectors] = useUrlState('cs', sectorsParam)
  const [modes, setModes] = useUrlState('cm', modesParam)
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()

  const preset = (g: GroupBy, s: SectorKey[], m: ModeKey[]) => () => { setGroupBy(g); setSectors(s); setModes(m) }
  useActions({
    'crowding:by-sector': { label: 'Room per rider: by sector', group: 'Room per rider', defaultBindings: ['c s'], handler: () => setGroupBy('sector') },
    'crowding:by-mode': { label: 'Room per rider: by mode', group: 'Room per rider', defaultBindings: ['c m'], handler: () => setGroupBy('mode') },
    'crowding:reset': { label: 'Room per rider: reset', group: 'Room per rider', defaultBindings: ['c 0'], handler: preset('sector', MAIN_SECTORS, MODES) },
    'crowding:buses': {
      label: 'Room per rider: buses, by sector', group: 'Room per rider', keywords: ['bus'], defaultBindings: ['c b'],
      handler: preset('sector', MAIN_SECTORS, ['bus']),
    },
    'crowding:subways': {
      label: 'Room per rider: subways & PATH, by sector', group: 'Room per rider', keywords: ['subway', 'path'], defaultBindings: ['c p'],
      handler: preset('sector', MAIN_SECTORS, ['subway']),
    },
    'crowding:rail': {
      label: 'Room per rider: commuter rail, by sector', group: 'Room per rider', keywords: ['lirr', 'metro-north', 'nj transit'], defaultBindings: ['c r'],
      handler: preset('sector', MAIN_SECTORS, ['rail']),
    },
    ...Object.fromEntries(MAIN_SECTORS.map(s => [`crowding:sector-${s}`, {
      label: `Room per rider: ${SECTOR_INFO[s].label}, by mode`,
      group: 'Room per rider',
      defaultBindings: [`c ${SECTOR_KEYS[s]}`],
      handler: preset('mode', [s], MODES),
    }])),
  })

  const lines = useMemo(() => buildLines(groupBy, sectors, modes, theme.font), [groupBy, sectors, modes, theme.font])
  const years = useMemo(() => [...new Set(data.map(r => r.year))].sort((a, b) => a - b), [data])

  const { traces, top, band } = useMemo(() => {
    const series = lines
      .map(line => ({
        line,
        rs: data.filter(r => r.sector === line.sector && r.mode === line.mode).sort((a, b) => a.year - b.year),
      }))
      .filter(({ rs }) => rs.length)
    const regular = series.flatMap(({ rs }) => rs.filter(r => !OUTLIER_YEARS.includes(r.year)).map(r => r.sq_ft))
    const top = Math.ceil(Math.max(...regular) * 1.1)
    const outliers = series.flatMap(({ rs }) => rs.filter(r => OUTLIER_YEARS.includes(r.year) && r.sq_ft > top).map(r => r.sq_ft))
    // Above the break: a band just tall enough for the outliers
    const band: [number, number] | null = outliers.length
      ? [Math.max(top, Math.floor(Math.min(...outliers) * 0.85)), Math.ceil(Math.max(...outliers) * 1.08)]
      : null
    const traces: Partial<PlotData>[] = series.flatMap(({ line, rs }) => {
      const trace: Partial<PlotData> = {
        type: 'scatter',
        name: line.label,
        legendgroup: line.label,
        x: rs.map(r => r.year),
        y: rs.map(r => r.sq_ft),
        mode: 'lines+markers',
        line: { color: line.color, width: 2, dash: line.dash },
        marker: { size: 7, color: line.color, symbol: line.symbol },
        hovertemplate: `%{y:.1f} sq ft<extra>${line.label}</extra>`,
      }
      // The same line on the band's axis: each copy is clipped to its own panel
      return band ? [trace, { ...trace, yaxis: 'y2', showlegend: false, hoverinfo: 'skip' as const, hovertemplate: undefined }] : [trace]
    })
    return { traces, top, band }
  }, [data, lines])

  // Break marks: a slash across the y-axis line at each edge of the gap
  const MAIN_TOP = 0.7, BAND_BOTTOM = 0.77
  const breakMarks: Partial<Shape>[] = band
    ? [MAIN_TOP, BAND_BOTTOM].map(y => ({
      type: 'line', xref: 'paper', yref: 'paper',
      xsizemode: 'pixel', ysizemode: 'pixel', xanchor: 0, yanchor: y,
      x0: -6, x1: 6, y0: -4, y1: 4,
      line: { color: theme.font, width: 1.5 },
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
      domain: band ? [0, MAIN_TOP] : [0, 1],
    },
    ...(band ? {
      yaxis2: {
        ...baseLayout.yaxis,
        range: band,
        domain: [BAND_BOTTOM, 1],
        nticks: 3,
        anchor: 'x' as const,
      },
    } : {}),
    shapes: breakMarks,
    legend: {
      orientation: 'h' as const,
      x: 0.5, y: -0.1,
      xanchor: 'center' as const,
      font: { color: theme.font, size: 11 },
    },
    margin: { t: 15, r: 10, b: 50, l: narrow ? 45 : 60 },
    autosize: true,
    showlegend: true,
    hovermode: 'x unified' as const,
    // Hovering the band lists the main panel's points too
    hoversubplots: 'axis' as const,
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
        {band && <> 2020 sits above the axis break.</>}
      </p>
      <Plot
        data={traces}
        layout={layout}
        style={{ height: (narrow ? 420 : 500) + (lines.length > 8 ? 40 : 0) }}
      />
      <div className="chart-controls">
        <Toggle options={GROUP_OPTIONS} value={groupBy} onChange={setGroupBy} />
        <FilterDropdown label="Sectors" items={SECTOR_ITEMS} selected={sectors} onChange={setSectors} />
        <FilterDropdown label="Modes" items={MODE_ITEMS} selected={modes} onChange={setModes} />
      </div>
    </div>
  )
}
