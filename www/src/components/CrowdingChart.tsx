import { useMemo, useRef } from 'react'
import type { Annotations, Layout, PlotData, Shape } from 'plotly.js'
import { Plot, useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react'
import { legendBelow, themedLayout, yearTicks } from 'pltly/plotly'
import { FADE_OPACITY, legendModeParam } from 'pltly/core'
import { useActions } from 'use-kbd'
import { codeParam, codesParam, useUrlState, type Param } from 'use-prms'
import { LegendModeToggle } from './PlotToggles'
import type { CrowdingRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import FilterDropdown, { type FilterItem } from './FilterDropdown'
import Toggle, { type ToggleOption } from './Toggle'
import { MODE_OPTION, SECTOR_OPTION } from '../lib/control-options'
import { BreakIcon, ClipIcon, FitIcon, ZeroIcon } from './control-icons'
import { HISTORY_PARAMS } from '../lib/param-docs'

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
  staten_island: { label: 'Staten Island', short: 'Staten Is.', color: SECTOR_COLORS.staten_island, symbol: 'star' },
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
  { value: 'sector', ...SECTOR_OPTION, tooltip: 'Color by sector. A sector\'s modes merge into its overall average when all of them are shown.' },
  { value: 'mode', ...MODE_OPTION, tooltip: 'Color by mode, one line per sector and mode' },
]
const SECTOR_ITEMS: FilterItem<SectorKey>[] = SECTORS.map(s => ({ value: s, label: SECTOR_INFO[s].label, color: SECTOR_INFO[s].color }))
const MODE_ITEMS: FilterItem<ModeKey>[] = MODES.map(m => ({ value: m, label: MODE_INFO[m].label, color: MODE_INFO[m].color }))

/** Outlier years, drawn above an axis break (or off the top): trains and buses ran far emptier. */
const OUTLIER_YEARS = [2020]

type Scale = 'break' | 'clip'
const SCALE_OPTIONS: ToggleOption<Scale>[] = [
  { value: 'break', label: 'Axis break', icon: <BreakIcon />, tooltip: '2020 in a panel above a break in the y-axis, at the same scale as the other years' },
  { value: 'clip', label: 'Clip 2020', icon: <ClipIcon />, tooltip: 'Fit the y-axis to the other years; 2020 runs off the top' },
]
const scaleParam = codeParam<Scale>('break', [['break', 'b'], ['clip', 'c']])

type YRange = 'fit' | 'zero'
const Y_RANGE_OPTIONS: ToggleOption<YRange>[] = [
  { value: 'fit', label: 'Fit', icon: <FitIcon />, tooltip: 'Fit the y-axis to the data' },
  { value: 'zero', label: 'From 0', icon: <ZeroIcon />, tooltip: 'Start the y-axis at 0, so heights compare as ratios' },
]
const yRangeParam = codeParam<YRange>('fit', [['fit', 'f'], ['zero', '0']])

/** Plot-area heights (px): the main panel, the gap holding the tear, and the room kept around 2020's
 *  points inside the band. */
const MAIN_PX = { break: { wide: 360, narrow: 300 }, clip: { wide: 435, narrow: 355 } }
const GAP_PX = 28
const BAND_PAD_PX = 10
/** The band is drawn at the main panel's scale up to this share of its height; past that, at a smaller scale. */
const BAND_MAX_FRAC = 0.3

/** A round tick step (1, 2 or 5 × a power of 10), at least `raw`. */
function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map(m => m * p).find(s => s >= raw)!
}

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
  const [groupBy, setGroupBy] = useUrlState('cg', groupByParam, { describe: HISTORY_PARAMS.cg })
  const [sectors, setSectors] = useUrlState('cs', sectorsParam, { describe: HISTORY_PARAMS.cs })
  const [modes, setModes] = useUrlState('cm', modesParam, { describe: HISTORY_PARAMS.cm })
  const [legendMode, setLegendMode] = useUrlState('cl', legendModeParam, { describe: HISTORY_PARAMS.cl })
  const [scale, setScale] = useUrlState('cb', scaleParam, { describe: HISTORY_PARAMS.cb })
  const [yRange, setYRange] = useUrlState('cy', yRangeParam, { describe: HISTORY_PARAMS.cy })
  const { ref, width } = useContainerWidth()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()

  const preset = (g: GroupBy, s: SectorKey[], m: ModeKey[]) => () => { setGroupBy(g); setSectors(s); setModes(m) }
  useActions({
    'crowding:by-sector': { label: 'Room per rider: by sector', group: 'Room per rider', defaultBindings: ['c s'], handler: () => setGroupBy('sector') },
    'crowding:by-mode': { label: 'Room per rider: by mode', group: 'Room per rider', defaultBindings: ['c m'], handler: () => setGroupBy('mode') },
    'crowding:scale': {
      label: 'Room per rider: axis break / clip 2020', group: 'Room per rider', keywords: ['cut', 'scale'], defaultBindings: ['c x'],
      handler: () => setScale(scale === 'break' ? 'clip' : 'break'),
    },
    'crowding:y-range': {
      label: 'Room per rider: y-axis from 0 / fit', group: 'Room per rider', keywords: ['zero', 'auto', 'range'], defaultBindings: ['c y'],
      handler: () => setYRange(yRange === 'fit' ? 'zero' : 'fit'),
    },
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

  const { series, bottom, top, outliers } = useMemo(() => {
    const series = lines
      .map(line => ({
        line,
        rs: data.filter(r => r.sector === line.sector && r.mode === line.mode).sort((a, b) => a.year - b.year),
      }))
      .filter(({ rs }) => rs.length)
    const regular = series.flatMap(({ rs }) => rs.filter(r => !OUTLIER_YEARS.includes(r.year)).map(r => r.sq_ft))
    const lo = Math.min(...regular), hi = Math.max(...regular)
    // From 0: headroom of 10%. Fit: 8% of the data's spread each side.
    const spread = hi - lo
    const bottom = yRange === 'zero' ? 0 : Math.max(0, lo - spread * 0.08)
    const top = yRange === 'zero' ? Math.ceil(hi * 1.1) : hi + spread * 0.08
    const outliers = series.flatMap(({ rs }) => rs.filter(r => r.sq_ft > top).map(r => r.sq_ft))
    return { series, bottom, top, outliers }
  }, [data, lines, yRange])

  // Above the break, a band just tall enough for the outliers, at the main panel's scale (lines keep their slopes
  // across the break, and 2020's spread reads true) unless that's taller than `BAND_MAX_FRAC` of the main panel;
  // then at a smaller scale.
  const mainPx = MAIN_PX[scale][narrow ? 'narrow' : 'wide']
  const pxPerUnit = mainPx / (top - bottom)
  const oLo = outliers.length ? Math.min(...outliers) : 0, oHi = outliers.length ? Math.max(...outliers) : 0
  const bandPx = scale === 'break' && outliers.length
    ? Math.min((oHi - oLo) * pxPerUnit + 2 * BAND_PAD_PX, BAND_MAX_FRAC * mainPx)
    : 0
  const bandPxPerUnit = oHi > oLo ? (bandPx - 2 * BAND_PAD_PX) / (oHi - oLo) : pxPerUnit
  const band: [number, number] | null = bandPx
    ? [Math.max(top, oLo - BAND_PAD_PX / bandPxPerUnit), oHi + BAND_PAD_PX / bandPxPerUnit]
    : null
  const sameScale = bandPxPerUnit >= pxPerUnit * 0.99
  const plotPx = mainPx + (band ? GAP_PX + bandPx : 0)
  const mainTop = mainPx / plotPx
  const bandBottom = (mainPx + GAP_PX) / plotPx
  const tearY = (mainPx + GAP_PX / 2) / plotPx
  const dtick = niceStep((top - bottom) / 7)
  const bandDtick = band ? sameScale ? dtick : niceStep((band[1] - band[0]) / 5) : dtick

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

  // The tear: a zigzag across the plot, midway through the gap
  const margin = { t: 15, r: 10, l: narrow ? 36 : 60 }
  const zigs = Math.round(plotWidth / 8)
  const tear: Partial<Shape>[] = band
    ? [{
      type: 'path', xref: 'paper', yref: 'paper', ysizemode: 'pixel', yanchor: tearY,
      path: 'M 0,0 ' + Array.from({ length: zigs }, (_, i) => `L ${(i + 1) / zigs},${i % 2 ? 2.5 : -2.5}`).join(' '),
      line: { color: theme.font, width: 1 },
      opacity: 0.6,
    }]
    : []
  // Each line that crosses the break runs on, dotted, from both cuts to the tear, at its own slope
  const stubs: Partial<Shape>[] = band
    ? series.flatMap(({ line, rs }) => rs.slice(1).flatMap((b, i) => {
      const a = rs[i]
      if (Math.min(a.sq_ft, b.sq_ft) > top || Math.max(a.sq_ft, b.sq_ft) < band[0]) return []
      const perYear = (b.sq_ft - a.sq_ft) / (b.year - a.year)
      const xAt = (v: number) => a.year + (v - a.sq_ft) / perYear
      const halfGap = GAP_PX / 2
      const style = { color: line.color, width: 2, dash: 'dot' as const }
      const exit = xAt(top), enter = xAt(band[0])
      return [
        { type: 'line', xref: 'x', yref: 'paper', x0: exit, y0: mainTop, x1: exit + halfGap / pxPerUnit / perYear, y1: tearY, line: style },
        { type: 'line', xref: 'x', yref: 'paper', x0: enter, y0: bandBottom, x1: enter - halfGap / bandPxPerUnit / perYear, y1: tearY, line: style },
      ] as Partial<Shape>[]
    }))
    : []

  // Clipped: say where 2020 went
  const clipped = !band && outliers.length > 0
  const annotations: Partial<Annotations>[] = clipped
    ? OUTLIER_YEARS.map(year => ({
      x: year, y: top, xanchor: 'left', yanchor: 'top', xshift: 8, showarrow: false,
      text: outliers.length > 1
        ? `${year}: ${Math.min(...outliers).toFixed(1)}–${Math.max(...outliers).toFixed(1)} sq ft, off the chart`
        : `${year}: ${outliers[0].toFixed(1)} sq ft, off the chart`,
      font: { size: 11, color: theme.font },
      bgcolor: theme.annBg,
    }))
    : []

  const { legend, marginB } = legendBelow({ names: series.map(({ line }) => line.label), plotWidth, plotHeight: plotPx })

  const baseLayout = themedLayout(theme)
  const layout: Partial<Layout> = {
    ...baseLayout,
    title: { text: '' },
    xaxis: {
      ...baseLayout.xaxis,
      tickmode: 'array',
      ...yearTicks(years[0], years[years.length - 1], plotWidth),
      tickangle: 0,
      range: [years[0] - 0.5, years[years.length - 1] + 0.5],
    },
    yaxis: {
      ...baseLayout.yaxis,
      title: { text: narrow ? '' : 'Sq ft per rider', font: { size: 12 } },
      range: [bottom, top],
      dtick,
      tick0: 0,
      domain: band ? [0, mainTop] : [0, 1],
    },
    ...(band ? {
      yaxis2: {
        ...baseLayout.yaxis,
        range: band,
        dtick: bandDtick,
        tick0: 0,
        domain: [bandBottom, 1],
        anchor: 'x' as const,
      },
    } : {}),
    shapes: [...tear, ...stubs],
    annotations,
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    margin: { ...margin, b: marginB },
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
        {band && <> 2020 sits above a break in the axis, {sameScale ? 'at the same scale' : 'at a smaller scale'}.</>}
      </p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}
          data={traces}
          layout={layout}
          style={{ height: margin.t + plotPx + marginB }}
        />
      </div>
      <div className="chart-controls">
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={'lines'} />
        <Toggle options={GROUP_OPTIONS} value={groupBy} onChange={setGroupBy} />
        <FilterDropdown label="Sectors" items={SECTOR_ITEMS} selected={sectors} onChange={setSectors} />
        <FilterDropdown label="Modes" items={MODE_ITEMS} selected={modes} onChange={setModes} />
        <Toggle options={Y_RANGE_OPTIONS} value={yRange} onChange={setYRange} />
        <Toggle options={SCALE_OPTIONS} value={scale} onChange={setScale} />
      </div>
    </div>
  )
}
