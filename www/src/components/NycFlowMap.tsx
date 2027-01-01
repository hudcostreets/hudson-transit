// Geographic Sankey of CBD-bound flows from all NYMTC sectors. Each ribbon
// is a (crossing, mode) cell — autos and buses share their bridge/tunnel,
// while subway tubes carry their actual line groups (4/5 in the Joralemon
// tube, A/C in Cranberry, etc.). Stack of co-located modes at the same
// crossing renders parallel (lateral offsets, like the home-page GeoSankey).
//
// Data sources:
//   vehicles.json            → autos by (sector, crossing)
//   bus_passengers.json      → buses by (sector, crossing)
//   appendix_iii_detail.json → subway/rail per line, hourly (rolled into time_period)
//   appendix_iii.json        → ferries by sector, hourly (rolled into time_period)

import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import MapGL, { Source, Layer, Marker } from 'react-map-gl/maplibre'
import type { MapRef } from 'react-map-gl/maplibre'
import type { Map as MaplibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { FOCUS_TO_ZOOM, useFocusToZoom } from '@rdub/deck-map'
import { MapCredits } from './MapCredits'
import { MapResizeHandle } from './MapResize'
import { useMapHeight } from '../lib/map-height'
import { useUrlState, codeParam } from 'use-prms'
import { pxToHalfDeg, pxToDeg, offsetPath, ribbonArrow, flowFillPaint } from 'geo-sankey'
import type { LatLon } from 'geo-sankey'
import type { CrossingRecord, Direction } from '../lib/types'
import { timeParam, timeWindow } from '../lib/time-period'
import { usePageYear } from '../lib/page-year'
import { YearSlider } from './YearSlider'
import { type AppendixIIIRecord, NYC_MODE_ORDER, type NycMode, type Sector, SECTOR_LABELS } from '../lib/nyc-types'
import { type AppendixIIIDetailRecord, type CrossingFlow, buildCrossingFlows, mergeSubwayFlows } from '../lib/nyc-data'
import { type CrossingId, CROSSINGS, SIXTIETH_WEST, SIXTIETH_EAST } from '../lib/nyc-crossings'
import {
  type FlowGroup, type FlowVariant, type GroupFlow, type LabelSide, type MapView,
  type Pad, CORRIDORS, SECTOR_GROUPS, corridorOf, crossingOf, fitHeight, fitView, groupFlows, sectorOf,
} from '../lib/nyc-groups'
import { type LabelOut, layoutLabels } from '../lib/label-layout'
import { DEFAULT_SCHEME } from '../lib/colors'
import Toggle, { type ToggleOption } from './Toggle'
import { CBD_DIR_OPTIONS, timeToggleOptions } from '../lib/control-options'
import { CrossingIcon as CrossingsCtlIcon, MergedIcon, SectorIcon, SplitIcon } from './control-icons'
import MapControls, {
  ARROW_WING, ARROW_LEN,
  useMapWidthScale, useMapGeoScale, useMapView, useSettleView,
} from './MapControls'
import { CrossingIcon, CrossingsIcons, SKIP_LABEL_CROSSINGS } from './nyc-crossing-icons'
import { NYC_PARAMS } from '../lib/param-docs'
import { fmtCount } from '../lib/format'

const REF_LAT = 40.74
const STACK_GAP = 3    // px gap between parallel ribbons at same crossing
const MAX_RIBBON_PX = 35 // max ribbon width at widthScale=1 (largest flow ↔ this)

// CBD perimeter (Manhattan south of 60th St). Drawn as a single line under
// the ribbons to anchor the eye — 60th St (top) is the most informative
// edge since all 60th-Street-sector flows cross it. The 60th-St endpoints
// (SIXTIETH_WEST/EAST) are shared with the avenue-path geometry so the
// line truly aligns with each avenue's midpoint.
const CBD_OUTLINE: LatLon[] = [
  SIXTIETH_WEST,                                       // 60th & WSH (Hudson)
  SIXTIETH_EAST,                                       // 60th near FDR/East River
  [40.7570, -73.9576] as LatLon,                       // E River around UN/40th
  [40.7355, -73.9711] as LatLon,                       // FDR near 23rd
  [40.7166, -73.9756] as LatLon,                       // FDR near Wmsbg Br
  [40.7104, -73.9907] as LatLon,                       // South Street Seaport
  [40.7008, -74.0144] as LatLon,                       // Battery
  [40.7068, -74.0193] as LatLon,                       // Battery → Hudson side
  [40.7393, -74.0102] as LatLon,                       // Hudson at 23rd
  [40.7560, -74.0050] as LatLon,                       // Hudson at 42nd
  SIXTIETH_WEST,                                       // back to start
]

const MODE_COLORS: Record<NycMode, string> = {
  Auto: DEFAULT_SCHEME.mode.Autos,
  Bus: DEFAULT_SCHEME.mode.Bus,
  Subway: DEFAULT_SCHEME.mode.PATH,
  Rail: DEFAULT_SCHEME.mode.Rail,
  Ferry: DEFAULT_SCHEME.mode.Ferries,
}
/** The grouped variants' mode colors: Rail a light blue, which red-green colorblind readers (and everyone else) can
 *  tell from Subway's purple. The site's indigo sits ΔE 0.9 from it under protanopia, 11.8 with normal vision. */
const GROUPED_MODE_COLORS: Record<NycMode, string> = { ...MODE_COLORS, Rail: '#60A5FA' }

// Per-sector label placement: anchors fan labels outward from Manhattan.
const SECTOR_ANCHORS: Record<Sector, { anchor: 'left' | 'right' | 'top' | 'bottom'; offset: [number, number] }> = {
  nj:               { anchor: 'right',  offset: [-10, 0] },
  queens:           { anchor: 'left',   offset: [10, 0] },
  brooklyn:         { anchor: 'left',   offset: [10, 8] },
  '60th_street':    { anchor: 'bottom', offset: [0, -8] },
  staten_island:    { anchor: 'top',    offset: [0, 8] },
  roosevelt_island: { anchor: 'top',    offset: [0, 8] },
}

function defaultView(): { lat: number; lng: number; zoom: number } {
  const W = typeof window !== 'undefined' ? window.innerWidth : 1400
  if (W <= 768) return { lat: 40.730, lng: -73.985, zoom: 11.0 }
  return { lat: 40.730, lng: -73.985, zoom: 11.85 }
}

const dirParam = codeParam<Direction>('entering', [
  ['entering', 'njny'], ['leaving', 'nynj'],
])
type SubwayGrouping = 'merged' | 'split'
const subwayParam = codeParam<SubwayGrouping>('merged', [
  ['merged', 'm'], ['split', 's'],
])
const SUBWAY_OPTIONS: ToggleOption<SubwayGrouping>[] = [
  { value: 'merged', label: 'merged', icon: <MergedIcon />, tip: 'Merge 60th-St express+local pairs into one ribbon per trunk' },
  { value: 'split', label: 'split', icon: <SplitIcon />, tip: 'Show each express/local pair as a separate ribbon' },
]

const variantParam = codeParam<FlowVariant>('corridors', [['crossings', 'x'], ['corridors', 'c'], ['sectors', 's']])
/** The sector opened from the corridors' or sectors' arrows, if any */
type OpenSector = Sector | 'all'
const openParam = codeParam<OpenSector>('all', [
  ['all', 'a'], ['nj', 'nj'], ['60th_street', '60'], ['queens', 'qn'], ['brooklyn', 'bk'], ['staten_island', 'si'],
])
/** A corridor icon: two arrows joining into one */
const CorridorIcon = () => (
  <svg className="ctl-icon" viewBox="0 0 20 16" width={20} height={16} aria-hidden fill="none" stroke="currentColor"
    strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
    <path d="M1.5 3c5 0 6 5 9 5M1.5 13c5 0 6-5 9-5h8M16 5.5 18.5 8 16 10.5" />
  </svg>
)
const VARIANT_OPTIONS: ToggleOption<FlowVariant>[] = [
  { value: 'crossings', label: 'crossings', icon: <CrossingsCtlIcon />, tip: 'An arrow per crossing and mode' },
  {
    value: 'corridors', label: 'corridors', icon: <CorridorIcon />,
    tip: "Crossings that reach Manhattan near each other share an arrow; tap one for its sector's crossings",
  },
  { value: 'sectors', label: 'sectors', icon: <SectorIcon />, tip: 'An arrow per sector; tap one for its crossings' },
]

/** One arrow: a group's modes side by side along its path */
/** The map's bottom strip, where MapLibre puts its credits, and its top strip, where the grouped views' hint or back
 *  button sits (`.nyc-drill-back`): labels keep out of both */
const CREDITS_H = 24
const NAV_H = 40

const sameView = (a: MapView, b: MapView) =>
  Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lng - b.lng) < 1e-7 && Math.abs(a.zoom - b.zoom) < 1e-5

interface Unit {
  group: FlowGroup
  flows: GroupFlow[]
  persons: number
}

/** A label's size before it's measured: its text's width at 11px, plus its icons' and padding */
function guessLabelSize(u: Unit, breakdown: boolean, compact: boolean): [number, number] {
  if (compact) return breakdown ? [90, 34] : [u.flows[0].crossings.length * 18 + 44, 20]
  return [(u.group.name.length + 6) * 6.6 + 40, breakdown ? 34 : 20]
}

type Props = {
  vehicles: CrossingRecord[]
  buses: CrossingRecord[]
  detail: AppendixIIIDetailRecord[]
  appendixIii: AppendixIIIRecord[]
}

const NYC_FLOW_MAP_HEIGHT_KEY = 'hbt:nyc-flow-map-height'
function defaultMapHeight(): number {
  if (typeof window === 'undefined') return 820
  return Math.min(Math.round(window.innerHeight * 0.85), 1000)
}

/** The hover box beside the pointer: below-right of it, flipped left / up near the map's right / bottom edges. */
function hoverBoxPosition(pt: { x: number; y: number }, el: HTMLElement): CSSProperties {
  const gap = 14
  const flipX = pt.x > el.clientWidth * 0.6
  const flipY = pt.y > el.clientHeight - 60
  return {
    left: pt.x + (flipX ? -gap : gap),
    top: pt.y + (flipY ? -gap : gap),
    transform: `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})`,
  }
}

/**
 * A grouped arrow's label: its crossings' icons (none for a sector), its name and its people, edged in its biggest
 * mode's color. A sector's breaks its people down by mode: each mode's count (those at least 2% of them), or on a
 * narrow map (`compact`), a bar of their shares. A crossing's or corridor's label on a narrow map is just its icons
 * and count; its name is in the box a tap opens.
 */
function GroupLabel({ unit: u, colors, breakdown, compact }: {
  unit: Unit
  colors: Record<NycMode, string>
  breakdown: boolean
  compact: boolean
}) {
  const top = u.flows.reduce((a, b) => b.persons > a.persons ? b : a)
  const isSector = u.group.id === u.group.sector
  const crossingIds = isSector ? [] : [...new Set(u.flows.flatMap(f => f.crossings.map(c => c.id)))]
  const icons = crossingIds.length > 0 && <CrossingsIcons crossingIds={crossingIds} size={13} />
  const name = <strong>{u.group.name}</strong>
  const count = <span style={{ opacity: 0.85 }}>{fmtCount(u.persons)}</span>
  const row: CSSProperties = { display: 'flex', alignItems: 'center', gap: 4 }
  const shown = u.flows.filter(f => f.persons >= 0.02 * u.persons)
  return (
    <div style={{
      background: 'rgba(0,0,0,0.82)', color: '#eee', padding: '2px 6px', borderRadius: 3, fontSize: 11,
      whiteSpace: 'nowrap', borderLeft: `3px solid ${colors[top.mode]}`, lineHeight: 1.45,
    }}>
      <div style={row}>{icons}{!(compact && icons) && name}{count}</div>
      {breakdown && (compact
        ? <div style={{ display: 'flex', width: 72, height: 6, margin: '2px 0 3px', borderRadius: 2, overflow: 'hidden' }}>
          {u.flows.map(f => <span key={f.mode} style={{ flex: f.persons, background: colors[f.mode] }} />)}
        </div>
        : <div style={{ ...row, gap: 6, fontSize: 10, opacity: 0.9 }}>
          {shown.map(f => (
            <span key={f.mode} style={row}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: colors[f.mode] }} />
              {fmtCount(f.persons)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export default function NycFlowMap({ vehicles, buses, detail, appendixIii }: Props) {
  const [direction, setDirection] = useUrlState('d', dirParam, { describe: NYC_PARAMS.d })
  const [timePeriod, setTimePeriod] = useUrlState('t', timeParam, { describe: NYC_PARAMS.t })
  const [subwayGrouping, setSubwayGrouping] = useUrlState('sub', subwayParam, { describe: NYC_PARAMS.sub })
  const [widthScale, setWidthScale] = useMapWidthScale()
  const [geoScale, setGeoScale] = useMapGeoScale()

  const [variant, setVariant] = useUrlState('fv', variantParam, { describe: NYC_PARAMS.fv })
  const [open, setOpen] = useUrlState('sec', openParam, { describe: NYC_PARAMS.sec })
  // Corridors' and sectors' arrows open to their sector's crossings
  const grouped = variant !== 'crossings'
  const drilled = grouped && open !== 'all'
  const modeColors = grouped ? GROUPED_MODE_COLORS : MODE_COLORS

  const mapRef = useRef<MapRef>(null)
  const settleView = useSettleView()
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  // The hover box's place, beside the pointer
  const [hoverBox, setHoverBox] = useState<CSSProperties | null>(null)

  const flows = useMemo<CrossingFlow[]>(() => {
    const raw = buildCrossingFlows(vehicles, buses, detail, appendixIii as any)
    return subwayGrouping === 'merged' ? mergeSubwayFlows(raw) : raw
  }, [vehicles, buses, detail, appendixIii, subwayGrouping])

  // Maplibre kicker: occasionally lands on a black canvas under strict mode
  // until we drive resize + repaint. ResizeObserver + poll until the basemap's
  // style and tiles have loaded. It resizes only a canvas that no longer fits its
  // container: `resize()` also stops any gesture under way, such as a wheel
  // turn's zoom before its first frame, which on a slow machine was every one.
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let cancelled = false
    const kick = () => {
      const m = mapRef.current?.getMap()
      if (!m) return
      const { clientWidth, clientHeight } = m.getContainer()
      const canvas = m.getCanvas()
      if (canvas.clientWidth !== clientWidth || canvas.clientHeight !== clientHeight) m.resize()
      m.triggerRepaint()
    }
    const el = containerRef.current
    let ro: ResizeObserver | null = null
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(kick)
      ro.observe(el)
    }
    const poll = () => {
      if (cancelled) return
      kick()
      const m = mapRef.current?.getMap()
      if (m?.isStyleLoaded() && m.areTilesLoaded()) return
      setTimeout(poll, 200)
    }
    setTimeout(poll, 50)
    return () => { cancelled = true; ro?.disconnect() }
  }, [])

  const [map, setMap] = useState<MaplibreMap | null>(null)
  const mapFocused = useFocusToZoom(map, containerRef)

  const years = useMemo(() => [...new Set(flows.map(r => r.year))].sort((a, b) => a - b), [flows])
  const [year, setYear] = usePageYear(years)
  const activeFlows = useMemo(() => flows
    .filter(f => f.year === year && f.direction === direction && f.time_period === timePeriod)
    .filter(f => f.persons > 0), [flows, year, direction, timePeriod])

  // The arrows: one per group (crossing, corridor or sector), its modes side by side. Drilled into a sector, only that
  // sector's crossings.
  const units = useMemo<Unit[]>(() => {
    const groupOf: (cid: CrossingId) => FlowGroup | undefined =
      variant === 'crossings' ? crossingOf
      : drilled ? (cid => CROSSINGS[cid].sector === open ? crossingOf(cid) : undefined)
      : variant === 'corridors' ? corridorOf
      : sectorOf
    const byGroup = new Map<string, Unit>()
    for (const gf of groupFlows(activeFlows, groupOf)) {
      let u = byGroup.get(gf.group.id)
      if (!u) byGroup.set(gf.group.id, u = { group: gf.group, flows: [], persons: 0 })
      u.flows.push(gf)
      u.persons += gf.persons
    }
    return [...byGroup.values()]
  }, [activeFlows, variant, drilled, open])

  const maxPersons = useMemo(() => {
    let m = 0
    for (const u of units) for (const f of u.flows) m = Math.max(m, f.persons)
    return m
  }, [units])

  // The grouped variants' labels: one per arrow, at its outer end, except 60th St's avenues (which sit on their own
  // avenues, drilled into 60th St). Sectors' labels break their people down by mode.
  const labeled = useMemo(
    () => grouped ? units.filter(u => !SKIP_LABEL_CROSSINGS.has(u.group.id as CrossingId)) : [],
    [grouped, units],
  )
  const breakdown = variant === 'sectors' && !drilled
  const [mapW, setMapW] = useState(() => typeof window === 'undefined' ? 1200 : Math.min(window.innerWidth - 32, 1200))
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () => setMapW(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // A narrow map's labels are compact, and its sectors' sit above or below their arrows (`narrowSide`)
  const narrow = mapW < 600
  const sideOf = useCallback((g: FlowGroup): LabelSide => (narrow && g.narrowSide) || g.side, [narrow])
  // Each label's size, measured after it renders (`[data-label]`); until then, guessed
  const [labelSizes, setLabelSizes] = useState<Record<string, [number, number]>>({})
  useLayoutEffect(() => {
    const els = containerRef.current?.querySelectorAll<HTMLElement>('[data-label]') ?? []
    let changed = false
    const next = { ...labelSizes }
    for (const el of els) {
      const k = el.dataset.label!
      const size: [number, number] = [el.offsetWidth, el.offsetHeight]
      const cur = next[k]
      if (!cur || Math.abs(cur[0] - size[0]) > 0.5 || Math.abs(cur[1] - size[1]) > 0.5) { next[k] = size; changed = true }
    }
    // Sizes read from the DOM after it's laid out, as layout effects are for
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (changed) setLabelSizes(next)
  }, [labeled, narrow, breakdown, labelSizes])
  const labelSize = useCallback(
    (u: Unit): [number, number] => labelSizes[u.group.id] ?? guessLabelSize(u, breakdown, narrow),
    [labelSizes, breakdown, narrow],
  )

  // The grouped variants' default view fits every arrow the variant can draw, with room beside them for their
  // labels. The room is rounded up to 40px steps, so a label's count changing (a year, a time of day) seldom moves it.
  const fitGroups = useMemo<FlowGroup[]>(() => {
    if (drilled) return (Object.keys(CROSSINGS) as CrossingId[]).filter(c => CROSSINGS[c].sector === open).map(crossingOf)
    if (variant === 'corridors') return Object.values(CORRIDORS)
    return Object.values(SECTOR_GROUPS) as FlowGroup[]
  }, [variant, drilled, open])
  // On a narrow map, no more than a quarter of its width beside the arrows: labels there may overlap their tails
  const pads = useMemo(() => {
    const pad: Pad = { left: 12, right: 12, top: 12, bottom: 12 }
    for (const u of labeled) {
      const [w, h] = labelSize(u)
      const side = sideOf(u.group)
      const across = side === 'left' || side === 'right'
      pad[side] = Math.max(pad[side], Math.ceil(((across ? w : h) + 14) / 40) * 40)
      if (narrow && across) pad[side] = Math.min(pad[side], Math.round(mapW / 4))
    }
    return pad
  }, [labeled, labelSize, sideOf, narrow, mapW])
  // A grouped variant's map is as tall as its arrows need at its width (between 300px and 85% of the window), unless
  // the reader has dragged it
  const [mapHeight, setMapHeight] = useMapHeight(NYC_FLOW_MAP_HEIGHT_KEY, () => grouped
    ? Math.round(Math.max(300, Math.min(defaultMapHeight(), fitHeight(fitGroups.flatMap(g => g.path), mapW, pads))))
    : defaultMapHeight())
  const viewFor = useCallback((): MapView => {
    if (!grouped) return defaultView()
    return fitView(fitGroups.flatMap(g => g.path), mapW, mapHeight, pads)
  }, [grouped, fitGroups, mapW, mapHeight, pads])
  const [mapView, setMapView] = useMapView(viewFor)
  // A new variant, or a sector opened or closed, starts from its own default view
  const viewKey = `${variant}|${open}`
  const lastViewKey = useRef(viewKey)
  useEffect(() => {
    if (lastViewKey.current === viewKey) return
    lastViewKey.current = viewKey
    setMapView(viewFor())
  }, [viewKey, viewFor, setMapView])
  // A move the map makes itself, on resizing (opening or closing a sector resizes it), carries the view drawn, or the
  // one drawn before the latest reset. `onMove` ignores both rather than keep them in `ll=`, where they'd stick once
  // the default moves on (it follows the map's height): a reader's gesture always moves off the view drawn.
  const drawnView = useRef({ key: viewKey, view: mapView })
  const replacedView = useRef<MapView | null>(null)
  useLayoutEffect(() => {
    if (drawnView.current.key !== viewKey) replacedView.current = drawnView.current.view
    drawnView.current = { key: viewKey, view: mapView }
  })

  // Per-crossing sums for label placement and tooltip.
  const crossingTotals = useMemo(() => {
    const out = new Map<CrossingId, { persons: number; topMode: NycMode; topModePersons: number }>()
    for (const f of activeFlows) {
      const cur = out.get(f.crossingId)
      if (!cur) {
        out.set(f.crossingId, { persons: f.persons, topMode: f.mode, topModePersons: f.persons })
      } else {
        cur.persons += f.persons
        if (f.persons > cur.topModePersons) {
          cur.topMode = f.mode
          cur.topModePersons = f.persons
        }
      }
    }
    return out
  }, [activeFlows])

  // Crossings to label inline: top N globally + 1 per sector (so tiny
  // sectors like Staten Island still get represented).
  const TOP_N_GLOBAL = 14
  const labeledCrossings = useMemo(() => {
    // Skip avenue auto/bus crossings — they sit on their actual avenues,
    // making labels redundant clutter.
    const sorted = [...crossingTotals.entries()]
      .filter(([cid]) => !SKIP_LABEL_CROSSINGS.has(cid))
      .sort((a, b) => b[1].persons - a[1].persons)
    const picked = new Set<CrossingId>()
    for (let i = 0; i < Math.min(TOP_N_GLOBAL, sorted.length); i++) picked.add(sorted[i][0])
    // Ensure 1 per sector (still skipping the avenue roads).
    const seenSectors = new Set<Sector>()
    for (const cid of picked) seenSectors.add(CROSSINGS[cid].sector)
    for (const [cid] of sorted) {
      const sec = CROSSINGS[cid].sector
      if (!seenSectors.has(sec)) {
        picked.add(cid)
        seenSectors.add(sec)
      }
    }
    return picked
  }, [crossingTotals])

  // The widest ribbon's width. A ribbon's width is geographic, scaling with the map (`gs`, 1 by default): on screen
  // it's `w · 2^((gs−1)(z−12) + z−11)` at zoom z. The grouped variants size theirs for their own default views, whose
  // zooms differ (a sector drilled into is ~2 zooms in), so the widest is `MAX_RIBBON_PX` there: ¾ of it on a narrow
  // map, and 60% drilled into a sector, whose crossings crowd closer than sectors or corridors.
  const defaultZoom = viewFor().zoom
  const maxRibbonPx = grouped
    ? MAX_RIBBON_PX * (narrow ? 0.75 : 1) * (drilled ? 0.6 : 1)
      * 2 ** -((geoScale - 1) * (defaultZoom - 12) + defaultZoom - 11)
    : MAX_RIBBON_PX

  // Build polygon GeoJSON: each arrow's modes side by side (in mode order, from `groupFlows`).
  const geojson = useMemo(() => {
    const features: GeoJSON.Feature[] = []
    const zoom = mapView.zoom

    for (const { group: g, flows: group } of units) {
      // No hard floor — small flows render thin (down to ~0.4 px) so the
      // bus/auto width ratio reflects actual person counts within a crossing.
      const widths = group.map(f => Math.max(0.4, (f.persons / maxPersons) * maxRibbonPx * widthScale))
      const totalStack = widths.reduce((a, b) => a + b, 0) + STACK_GAP * Math.max(0, widths.length - 1)
      // Each ribbon's offset = its centerline relative to the path's centerline.
      let running = -totalStack / 2
      const offsets: number[] = []
      for (const w of widths) {
        offsets.push(running + w / 2)
        running += w + STACK_GAP
      }

      group.forEach((f, i) => {
        const widthPx = widths[i]
        const offsetPx = offsets[i]
        let path: LatLon[] = g.path
        if (direction === 'leaving') path = [...path].reverse()
        // Lateral stack: convert px → degree-units, then scale by `offsetPath`'s
        // 0.0004 internal factor (mirrors the home-page GeoSankey usage).
        if (offsetPx !== 0) {
          const lateralUnits = pxToDeg(offsetPx, zoom, geoScale, REF_LAT) / 0.0004
          path = offsetPath(path, lateralUnits)
        }
        const halfW = pxToHalfDeg(widthPx, zoom, geoScale, REF_LAT)
        const ring = ribbonArrow(path, halfW, REF_LAT, {
          arrowWingFactor: ARROW_WING,
          arrowLenFactor: ARROW_LEN,
          widthPx,
        })
        if (!ring.length) return
        const key = `${g.id}|${f.mode}`
        features.push({
          type: 'Feature',
          properties: {
            color: modeColors[f.mode],
            width: widthPx,
            key,
            crossingId: g.id,
            mode: f.mode,
            sector: g.sector,
            persons: f.persons,
          },
          geometry: { type: 'Polygon', coordinates: [ring.map(([lon, lat]) => [lon, lat])] },
        })
      })
    }
    features.sort((a, b) => (b.properties?.width ?? 0) - (a.properties?.width ?? 0))
    return { type: 'FeatureCollection' as const, features }
  }, [units, maxPersons, maxRibbonPx, mapView.zoom, direction, widthScale, geoScale, modeColors])

  // The grouped variants' labels, placed in px: beside each arrow's outer end, spread apart where they crowd, kept
  // inside the map. Recomputed as the map moves (`mapView`).
  // In a layout effect, which runs after the map's own (where react-map-gl hands it a new camera): projecting during
  // render would place labels for the camera the map had before
  const [labelBoxes, setLabelBoxes] = useState(() => new Map<string, LabelOut>())
  useLayoutEffect(() => {
    if (!grouped || !map) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLabelBoxes(boxes => boxes.size ? new Map() : boxes)
      return
    }
    const items = labeled.map(u => {
      const [lat, lon] = u.group.path[0]
      const { x, y } = map.project([lon, lat])
      const [w, h] = labelSize(u)
      return { key: u.group.id, x, y, side: sideOf(u.group), w, h }
    })
    // Below the hint or back button along the map's top, and above its credits along the bottom
    const boxes = layoutLabels(items, mapW, mapHeight, { gap: 8, top: NAV_H, bottom: CREDITS_H })
    setLabelBoxes(new Map(boxes.map(b => [b.key, b])))
  }, [grouped, map, labeled, labelSize, sideOf, mapW, mapHeight, mapView])

  // Per-crossing labels at arrow tips (top N + 1 per sector).
  type CrossingLabel = {
    crossingId: CrossingId
    pos: LatLon
    persons: number
    topMode: NycMode
    sector: Sector
    name: string
  }
  const crossingLabels = useMemo<CrossingLabel[]>(() => {
    const out: CrossingLabel[] = []
    for (const cid of labeledCrossings) {
      const info = crossingTotals.get(cid)
      const cdef = CROSSINGS[cid]
      if (!info || !cdef) continue
      const path = cdef.path
      // 60th St labels always sit at the north (source) end so they pop
      // into uptown, not into the dense CBD cluster of arrow tips.
      // Staten Island sits at the south source end likewise.
      const pos: LatLon =
        cdef.sector === '60th_street'   ? path[0]
        : cdef.sector === 'staten_island' ? path[0]
        : direction === 'leaving'       ? path[0]
        :                                  path[path.length - 1]
      out.push({
        crossingId: cid, pos,
        persons: info.persons, topMode: info.topMode,
        sector: cdef.sector, name: cdef.name,
      })
    }
    return out
  }, [labeledCrossings, crossingTotals, direction])

  const dirLabel = direction === 'entering' ? 'Entering CBD' : 'Leaving CBD'
  const timeLabel = timeWindow(timePeriod, direction)
  // Drilled into a sector, its people; else everyone's
  const totalPersons = units.reduce((s, u) => s + u.persons, 0)

  return (
    <div className="geo-sankey">
      <h2>NYC-wide CBD flows</h2>
      <p className="chart-subtitle">{dirLabel}, {timeLabel}, {fmtCount(totalPersons)} total · {year}</p>
      <div
        ref={containerRef}
        style={{
          width: '100%', height: `${mapHeight}px`, position: 'relative',
          borderRadius: 8, overflow: 'hidden',
          outline: mapFocused ? '2px solid rgba(100, 160, 255, 0.5)' : 'none',
        }}
      >
        <MapGL
          ref={mapRef}
          mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
          style={{ width: '100%', height: '100%' }}
          longitude={mapView.lng}
          latitude={mapView.lat}
          zoom={mapView.zoom}
          onMove={e => {
            const view = { lat: e.viewState.latitude, lng: e.viewState.longitude, zoom: e.viewState.zoom }
            if (sameView(view, drawnView.current.view)) return
            if (replacedView.current && sameView(view, replacedView.current)) return
            setMapView(view)
          }}
          onMoveEnd={settleView}
          {...FOCUS_TO_ZOOM}
          attributionControl={false}
          onLoad={() => setMap(mapRef.current?.getMap() ?? null)}
          interactiveLayerIds={['flow-fills', 'flow-hover']}
          onMouseMove={e => {
            const f = e.features?.[0]
            setHoveredKey((f?.properties?.key as string) ?? null)
            setHoverBox(f ? hoverBoxPosition(e.point, e.target.getContainer()) : null)
          }}
          onMouseLeave={() => { setHoveredKey(null); setHoverBox(null) }}
          onClick={e => {
            if (!grouped || drilled) return
            const sector = e.features?.[0]?.properties?.sector as Sector | undefined
            if (sector) setOpen(sector)
          }}
        >
          <Source id="cbd-outline" type="geojson" data={{
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'LineString',
              coordinates: CBD_OUTLINE.map(([lat, lon]) => [lon, lat]),
            },
          }}>
            <Layer
              id="cbd-outline-line"
              type="line"
              paint={{
                'line-color': 'rgba(255, 255, 255, 0.45)',
                'line-width': 1.5,
                'line-dasharray': [2, 3],
              }}
            />
          </Source>
          <Source id="flows" type="geojson" data={geojson}>
            <Layer
              id="flow-fills"
              type="fill"
              paint={flowFillPaint({
                'fill-opacity': hoveredKey
                  ? ['case', ['==', ['get', 'key'], hoveredKey], 0.95, 0.18]
                  : 0.82,
              }) as any}
            />
            {/* The hovered flow again, on top, so a small one under a wide ribbon shows whole */}
            <Layer
              id="flow-hover"
              type="fill"
              filter={['==', ['get', 'key'], hoveredKey ?? '']}
              paint={flowFillPaint({ 'fill-opacity': 0.95 })}
            />
          </Source>
          {!grouped && crossingLabels.map(s => {
            const a = SECTOR_ANCHORS[s.sector]
            const hoveredCid = hoveredKey?.split('|')[0]
            const dimmed = hoveredKey != null && hoveredCid !== s.crossingId
            const hovered = hoveredKey != null && hoveredCid === s.crossingId
            return (
              <Marker
                key={s.crossingId}
                longitude={s.pos[1]}
                latitude={s.pos[0]}
                anchor={a.anchor}
                offset={a.offset}
                style={{ pointerEvents: 'none', zIndex: hovered ? 2 : 1 }}
              >
                {/* Dimmed here, not on the `Marker`: MapLibre rewrites the marker element's opacity on every render */}
                <div
                  style={{
                    opacity: dimmed ? 0.12 : 1,
                    transition: 'opacity 120ms ease',
                    background: 'rgba(0,0,0,0.82)', color: '#eee',
                    padding: '2px 6px', borderRadius: 3, fontSize: 11,
                    whiteSpace: 'nowrap', borderLeft: `3px solid ${MODE_COLORS[s.topMode]}`,
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}
                >
                  <CrossingIcon crossingId={s.crossingId} size={14} />
                  <strong>{s.name}</strong>{' '}
                  <span style={{ opacity: 0.85 }}>{fmtCount(s.persons)}</span>
                </div>
              </Marker>
            )
          })}
          <MapCredits />
        </MapGL>
        {grouped && <>
          <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 1 }}>
            {[...labelBoxes.values()].map(b => b.leader && (
              <line key={b.key} x1={b.leader[0]} y1={b.leader[1]} x2={b.leader[2]} y2={b.leader[3]}
                stroke="rgba(255,255,255,0.55)" strokeWidth={1} />
            ))}
          </svg>
          {labeled.map(u => {
            const b = labelBoxes.get(u.group.id)
            const hoveredId = hoveredKey?.split('|')[0]
            const dimmed = hoveredKey != null && hoveredId !== u.group.id
            const clickable = !drilled
            return (
              <div
                key={u.group.id}
                data-label={u.group.id}
                onClick={clickable ? () => setOpen(u.group.sector) : undefined}
                style={{
                  position: 'absolute', left: b?.left ?? 0, top: b?.top ?? 0, visibility: b ? 'visible' : 'hidden',
                  zIndex: 2, opacity: dimmed ? 0.15 : 1, transition: 'opacity 120ms ease',
                  pointerEvents: clickable ? 'auto' : 'none', cursor: clickable ? 'pointer' : undefined,
                }}
              >
                <GroupLabel unit={u} colors={modeColors} breakdown={breakdown} compact={narrow} />
              </div>
            )
          })}
        </>}
        {grouped && (
          drilled
            ? <button type="button" className="nyc-drill-back" onClick={() => setOpen('all')}>
              ← All {variant} <span>·</span> <strong>{SECTOR_LABELS[open as Sector]}</strong> {fmtCount(totalPersons)}
            </button>
            : <div className="nyc-drill-back hint">
              {variant === 'corridors' ? "Tap an arrow for its sector's crossings" : 'Tap a sector for its crossings'}
            </div>
        )}
        {hoveredKey && (() => {
          const [gid, mode] = hoveredKey.split('|') as [string, NycMode]
          const u = units.find(x => x.group.id === gid)
          const f = u?.flows.find(x => x.mode === mode)
          if (!u || !f) return null
          return (
            <div style={{
              ...(hoverBox ?? { top: 10, left: 10 }),
              position: 'absolute', padding: '6px 10px', zIndex: 3, whiteSpace: 'nowrap',
              background: 'rgba(0,0,0,0.85)', color: '#eee', borderRadius: 4, fontSize: 13,
              pointerEvents: 'none',
            }}>
              <strong>{u.group.name} · {f.mode}</strong>: {Math.round(f.persons).toLocaleString()} persons
              {f.crossings.length > 1 && f.crossings.map(c => (
                <div key={c.id} style={{ fontSize: 12, opacity: 0.85 }}>{CROSSINGS[c.id].name}: {fmtCount(c.persons)}</div>
              ))}
            </div>
          )
        })()}
      </div>
      <MapResizeHandle height={mapHeight} onResize={setMapHeight} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center', alignItems: 'center', marginTop: 8 }}>
        <Toggle aria-label="Direction" options={CBD_DIR_OPTIONS} value={direction} onChange={setDirection} />
        <Toggle aria-label="Time of day" options={timeToggleOptions(direction)} value={timePeriod} onChange={setTimePeriod} />
        <Toggle aria-label="Arrows" options={VARIANT_OPTIONS} value={variant} onChange={setVariant} />
        {(variant === 'crossings' || (drilled && open === '60th_street')) &&
          <Toggle aria-label="Subway lines" options={SUBWAY_OPTIONS} value={subwayGrouping} onChange={setSubwayGrouping} />}
        <YearSlider years={years} value={year} onChange={setYear} keys />
        <MapControls
          widthScale={widthScale} setWidthScale={setWidthScale}
          geoScale={geoScale} setGeoScale={setGeoScale}
        />
        <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {NYC_MODE_ORDER.map(m => (
            <span key={m} style={{ marginRight: 12 }}>
              <span style={{
                display: 'inline-block', width: 10, height: 10, borderRadius: 2,
                background: modeColors[m], marginRight: 4, verticalAlign: 'middle',
              }} />
              {m}
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}
