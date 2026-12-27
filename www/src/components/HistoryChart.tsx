import { useMemo, useRef } from 'react'
import type { AnnotationLayout, Layout, ShapeLayout, Trace } from 'pltly/svg'
import { useBreakpoints, useContainerWidth, usePlotAreaWidth, useTheme } from 'pltly/react/svg'
import { Plot } from './Plot'
import { legendBelow, themedLayout, yearTicks } from 'pltly/plotly'
import { FADE_OPACITY, legendModeParam, valueParam } from 'pltly/core'
import { useActions } from 'use-kbd'
import { codeParam, floatParam, useUrlState } from 'use-prms'
import type { HistoryRecord } from '../lib/history-types'
import { MODE_COLORS } from '../lib/mode-share-colors'
import { SECTOR_COLORS } from '../lib/nyc-colors'
import { marginL, yTitle } from '../lib/plot-layout'
import { LegendModeToggle, ValueToggle } from './PlotToggles'
import Toggle, { type ToggleOption } from './Toggle'
import { MODE_OPTION, SECTOR_OPTION, VEHICLES_OPTION } from '../lib/control-options'
import { Abbr } from './Tooltip'
import { HISTORY_PARAMS } from '../lib/param-docs'

type By = 'mode' | 'sector' | 'vehicles'

const byParam = codeParam<By>('mode', [['mode', 'm'], ['sector', 's'], ['vehicles', 'v']])

const BY_OPTIONS: ToggleOption<By>[] = [
  { value: 'mode', ...MODE_OPTION, tip: 'People entering, by how they traveled' },
  { value: 'sector', ...SECTOR_OPTION, tip: 'People entering, by where they came from' },
  { value: 'vehicles', ...VEHICLES_OPTION, tip: 'Autos, taxis, vans and trucks entering, by sector' },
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
  { label: 'Staten Is. & Roosevelt Is.', color: SECTOR_COLORS.staten_island, keys: ['staten_island', 'roosevelt_island'] },
]

/** How much of the stacked areas shows between survey years: 1 = no fade, 0 = hidden. */
const GAP_DEFAULT = 0.2
const gapParam = floatParam({ default: GAP_DEFAULT, encoding: 'string', decimals: 2 })

const fmtM = (n: number) => `${(n / 1e6).toFixed(2)}M`

export default function HistoryChart({ data }: { data: HistoryRecord[] }) {
  const [by, setBy] = useUrlState('by', byParam, { describe: HISTORY_PARAMS.by })
  const [units, setUnits] = useUrlState('u', valueParam, { describe: HISTORY_PARAMS.u })
  const [legendMode, setLegendMode] = useUrlState('hl', legendModeParam, { describe: HISTORY_PARAMS.legend })
  const [gv, setGapShow] = useUrlState('gv', gapParam, { describe: HISTORY_PARAMS.gv })
  // A hand-edited `?gv=`: past the slider's range is its end, and not a number is the default
  const gapShow = Number.isFinite(gv) ? Math.min(1, Math.max(0, gv)) : GAP_DEFAULT
  const { ref, width } = useContainerWidth()
  const { narrow } = useBreakpoints(width)
  const { theme } = useTheme()
  const plotRef = useRef<HTMLDivElement>(null)
  const plotWidth = usePlotAreaWidth(plotRef)

  useActions({
    'history:by-mode': { label: 'History: people by mode', group: 'History', defaultBindings: ['h m'], handler: () => setBy('mode') },
    'history:by-sector': { label: 'History: people by sector', group: 'History', defaultBindings: ['h s'], handler: () => setBy('sector') },
    'history:vehicles': { label: 'History: motor vehicles by sector', group: 'History', defaultBindings: ['h v'], handler: () => setBy('vehicles') },
    'history:units': {
      label: 'History: toggle totals / %', group: 'History', keywords: ['percent', 'share'], defaultBindings: ['h p'],
      handler: () => setUnits(units === 'pct' ? 'n' : 'pct'),
    },
  })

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
    const traces: Trace[] = seriesDefs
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

  // Survey years are irregular before 1992: mark them along the bottom, and fade the spans between
  // them, where the areas are straight lines between counts. Each survey year keeps a full-strength
  // strip a year wide.
  const gapShapes: ShapeLayout[] = gapShow >= 1 ? [] : years.slice(1).flatMap((y, i) => y - years[i] > 1
    ? [{
      type: 'rect', xref: 'x', yref: 'paper', x0: years[i] + 0.5, x1: y - 0.5, y0: 0, y1: 1,
      fillcolor: theme.bg, opacity: 1 - gapShow, line: { width: 0 }, layer: 'above',
    }]
    : [])
  const surveyTicks: Trace = {
    type: 'scatter',
    x: years,
    y: years.map(() => 0),
    mode: 'markers',
    marker: { symbol: 'line-ns', size: 6, line: { width: 1, color: theme.font } },
    hoverinfo: 'skip',
    showlegend: false,
    cliponaxis: false,
  }

  const annotations = useMemo((): AnnotationLayout[] => {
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
      .map(([x, text, ay]) => {
        // Labels near the ends lean inward, so they stay inside the plot on narrow screens
        const last = years[years.length - 1]
        const side: 'left' | 'right' | 'center' = x === first ? 'left' : last - x < (last - first) * 0.15 ? 'right' : 'center'
        return { x, y: at(x), text, side, ay }
      })
      .map(({ x, y, text, side, ay }) => ({
        x, y, text,
        showarrow: true, arrowhead: 0, ax: side === 'left' ? 20 : side === 'right' ? -12 : 0, ay,
        xanchor: side,
        font: { size: 11, color: theme.font },
        bgcolor: theme.annBg,
      }))
  }, [by, totals, years, units, theme.font, theme.annBg])

  const plotHeight = narrow ? 330 : 420
  const { legend, marginB } = legendBelow({ names: traces.map(t => String(t.name)), plotWidth, plotHeight })
  const margin = { t: 30, r: 15, l: marginL(narrow), b: marginB }
  const baseLayout = themedLayout(theme)
  const layout: Layout = {
    ...baseLayout,
    title: { text: '' },
    xaxis: {
      ...baseLayout.xaxis,
      tickmode: 'array',
      ...yearTicks(years[0], years[years.length - 1], plotWidth, years[years.length - 1] - years[0] + 2),
      tickangle: 0,
      range: [years[0] - 1, years[years.length - 1] + 1],
    },
    yaxis: {
      ...baseLayout.yaxis,
      title: yTitle(units === 'pct' ? `Share of ${noun.toLowerCase()} (%)` : noun, narrow),
      tickformat: units === 'pct' ? '.0f' : '~s',
      rangemode: 'tozero' as const,
      ...(units === 'pct' ? { range: [0, 100] } : {}),
    },
    legend: { ...legend, font: { ...legend?.font, color: theme.font } },
    annotations,
    shapes: gapShapes,
    margin,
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
        24 hours on a fall business day. Ticks along the bottom mark the years with counts; the faded spans between them are straight lines, not data.
      </p>
      <div ref={plotRef} className="chart-bleed">
        <Plot soloMode={legendMode === 'solo' ? 'hide' : 'fade'} fadeOpacity={FADE_OPACITY}
          data={[...traces, surveyTicks]}
          layout={layout}
          style={{ height: margin.t + plotHeight + marginB }}
        />
      </div>
      <div className="chart-controls">
        <LegendModeToggle value={legendMode} onChange={setLegendMode} plotMode={'stack'} />
        <Toggle aria-label="Group by" options={BY_OPTIONS} value={by} onChange={setBy} />
        <ValueToggle value={units} onChange={setUnits} pctOf="each year's total" />
        <label className="slider-control">
          <span>Gap years</span>
          <input
            type="range" min={0} max={1} step={0.05}
            value={gapShow}
            onChange={e => setGapShow(parseFloat(e.target.value))}
          />
          <span className="slider-value">{Math.round(gapShow * 100)}%</span>
        </label>
      </div>
      <HistoryNotes />
    </div>
  )
}

/** Methodology and history, from the 2024 report's "History" section and Appendix I's notes. Figures
 *  are Table 1A's, as charted above. */
function HistoryNotes() {
  return (
    <details className="chart-notes">
      <summary>About these counts: methods and history, 1924&ndash;2024</summary>
      <p>
        Each year&rsquo;s figure counts everyone who crossed into Manhattan below 60th Street on a typical fall business day (in 2024, mostly October 16): by subway, commuter rail, bus, car, taxi, truck, ferry, tram and bicycle.
        NYMTC compiles it from counts by the agencies that run each crossing (MTA, NJ Transit, the Port Authority, NYC DOT, Amtrak and others).
        Sectors are where people crossed into the Hub, not where their trips began.
      </p>
      <ul>
        <li><strong>1924:</strong> the Regional Plan Association ran the first survey, and its report named the district &ldquo;the Hub.&rdquo;</li>
        <li><strong>Until 1963:</strong> surveys came every eight years. The Tri-State Regional Planning Commission then took over, and published every year from 1971.</li>
        <li><strong>Since 1982:</strong> NYMTC has sponsored and published it. Its long-run table (Table 1A) starts in 1932 and has only some years before 1992, the gaps faded above.</li>
        <li><strong>1999:</strong> NYMTC lost its files and databases on September 11, 2001, so 1999 survives only in part. Its all-day totals are here, but no peak-hour counts (see the jobs chart below).</li>
      </ul>
      <p>
        NYMTC cautions that collection methods and standards have changed over the years, so compare across decades with care.
        Modes come and go too: trolleys last appear in 1956, the Roosevelt Island tram from 1980, and bicycles from 1997.
      </p>
      <p>
        <strong>The long view.</strong> 1948&rsquo;s 3.69 million entries weren&rsquo;t surpassed until 1999; the low was 1975&rsquo;s 3.01 million.
        Between 1948 and 1980, subway entries fell by a third (2.39 to 1.58 million) while cars, taxis and trucks carried more people (0.66 to 0.93 million, peaking at 1.32 million in 1998).
        The record is 2015&rsquo;s 3.93 million. In 2024, 1.76 million people came in by subway, about as many as in 1932.
      </p>
    </details>
  )
}
