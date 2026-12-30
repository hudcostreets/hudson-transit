import { useMemo, useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react'
import type { MapRef } from 'react-map-gl/maplibre'
import MapGL, { Source, Layer, Marker } from 'react-map-gl/maplibre'
import type { Map as MaplibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { FOCUS_TO_ZOOM, useFocusToZoom } from '@rdub/deck-map'
import { MapCredits } from './MapCredits'
import { MapResizeHandle } from './MapResize'
import { useMapHeight } from '../lib/map-height'
import { leaderEnd, slideIntoMap, spreadLabels } from '../lib/label-slide'
import type { CrossingRecord, Direction, TimePeriod } from '../lib/types'
import { DEFAULT_SCHEME } from '../lib/colors'
import { filterCrossings } from '../lib/transform'
import { useUrlState } from 'use-prms'
import Toggle from './Toggle'
import { NJ_DIR_OPTIONS, timeToggleOptions } from '../lib/control-options'
import MapControls, {
  ARROW_WING, ARROW_LEN,
  useMapWidthScale, useMapGeoScale, useMapHitPad, useMapView, useSettleView,
} from './MapControls'
import type { LatLon, FlowGraph } from 'geo-sankey'
import {
  pxToHalfDeg, pxToDeg, offsetPath,
  smoothPath,
  ribbonArrow,
  renderFlowGraphSinglePoly, renderNodes,
  flowFillPaint,
  resolveEdgeWeights,
} from 'geo-sankey'
// `resolveEdgeWeights` is used inside `reverseGraph` to pre-resolve `auto`
// edge weights before reversing — the post-reversal topology has different
// in/out structure that breaks `auto` resolution.
import {
  useGraphState, useGraphSelection, useGraphMutations,
  useNodeDrag, useSceneIO,
  NodeOverlay,
} from 'geo-sankey/react'
import { INDEX_PARAMS } from '../lib/param-docs'
import { useYearPlayer } from '../lib/year-player'
import { PlayButton } from './PlayButton'

const { max } = Math

// Geographic paths from NJ portal/terminal → Manhattan CBD entry point.
// Each path is an array of [lat, lon] waypoints.
// Coordinates sourced from Wikipedia, Port Authority, GPS databases.
const CROSSING_PATHS: Record<string, LatLon[]> = {
  'Lincoln Tunnel': [
    [40.7710, -74.0370],  // NJ approach (extended west, Weehawken bluffs)
    [40.7664, -74.0227],  // NJ portal (Weehawken)
    [40.7625, -74.0110],  // mid-Hudson
    [40.7587, -73.9991],  // Manhattan portal (39th St / 10th Ave)
  ],
  'Holland Tunnel': [
    [40.7297, -74.0361],  // NJ portal (Jersey City, 14th St / Marin Blvd)
    [40.7278, -74.0200],  // mid-Hudson
    [40.7255, -74.0070],  // Manhattan portal (Broome St / Hudson Square)
  ],
  'Amtrak/N.J. Transit Tunnels': [
    [40.7580, -74.0350],  // NJ approach (south of Lincoln, Weehawken rail yards)
    [40.7555, -74.0170],  // mid-Hudson (parallel to Lincoln, just south)
    [40.7510, -74.0015],  // Manhattan portal (Penn Station, 10th Ave & 32nd St)
  ],
  'Uptown PATH Tunnel': [
    [40.7355, -74.0298],  // Hoboken terminal
    [40.7345, -74.0170],  // mid-Hudson
    [40.7337, -74.0068],  // Christopher St station
    [40.7338, -74.0020],  // 9th St
    [40.7361, -73.9969],  // 14th St
    [40.7427, -73.9932],  // 23rd St
    [40.7486, -73.9884],  // 33rd St
  ],
  'Downtown PATH Tunnel': [
    [40.7162, -74.0330],  // Exchange Place (Jersey City)
    [40.7140, -74.0230],  // mid-Hudson
    [40.7116, -74.0123],  // World Trade Center
  ],
}



// FlowGraph literal for the ferry Sankey. Positions/bearings/velocities
// round-tripped from the geo-sankey editor (specs/ferry-graph.json).
// Source-edge weights (30/20/30/20) sum to FERRY_WEIGHT_TOTAL and are
// normalized to passenger fractions in the pxPerWeight callback below.
const FERRY_WEIGHT_TOTAL = 100
const FERRY_GRAPH: FlowGraph = {
  nodes: [
    { id: 'bpt',       pos: [40.71500873644837, -74.01763141805306], bearing: 100, label: 'Brookfield Place' },
    { id: 'dt-merge',  pos: [40.715562912131446, -74.02118470868655], bearing: 104 },
    { id: 'hob-14',    pos: [40.75391277970118, -74.0231608871139],   bearing: 100, velocity: 0.007159651779943488, label: 'Hob 14th' },
    { id: 'hob-so',    pos: [40.73536254629653, -74.02793860498223],  bearing: 104, velocity: 0.002403020923443469, label: 'Hob So' },
    { id: 'hob-split', pos: [40.73492379942883, -74.0255833826839],   bearing: 101 },
    { id: 'mt-merge',  pos: [40.75994551185576, -74.00787150192113],  bearing: 110 },
    { id: 'mt39',      pos: [40.7574314723291, -73.99965492075728],   bearing: 110, label: 'MT 39th St' },
    { id: 'ph',        pos: [40.71386196262006, -74.03248345388602],  bearing: 100, label: 'Paulus Hook' },
    { id: 'ut-merge',  pos: [40.75667266380634, -74.01384177043765],  bearing: 30 },
    { id: 'whk',       pos: [40.77684409809737, -74.01108054584255],  bearing: 116, velocity: 0.013192930858358846, label: 'Weehawken' },
  ],
  edges: [
    { from: 'dt-merge',  to: 'bpt',       weight: 'auto' },
    { from: 'hob-14',    to: 'ut-merge',  weight: 20 },
    { from: 'hob-so',    to: 'hob-split', weight: 30 },
    { from: 'hob-split', to: 'dt-merge',  weight: 15 },
    { from: 'hob-split', to: 'ut-merge',  weight: 15 },
    { from: 'mt-merge',  to: 'mt39',      weight: 'auto' },
    { from: 'ph',        to: 'dt-merge',  weight: 20 },
    { from: 'ut-merge',  to: 'mt-merge',  weight: 'auto' },
    { from: 'whk',       to: 'mt-merge',  weight: 30 },
  ],
}

function reverseGraph(g: FlowGraph): FlowGraph {
  // Resolve auto weights on the original graph BEFORE reversing. After
  // reversal, what were sinks (whose `auto` inputs were derived from
  // upstream) become sources with `auto` outputs and no inputs;
  // `resolveEdgeWeights` would then return 0 for those edges since auto =
  // leftover-from-inputs. Pre-resolving converts every edge to a concrete
  // numeric weight so the topology renders identically in either direction.
  const weights = resolveEdgeWeights(g)
  return {
    // Bearings encode the direction of flow tangent through a node; reversing
    // edges reverses flow, so each bearing flips by 180° (clamped to [0, 360)).
    nodes: g.nodes.map(n => ({
      ...n,
      bearing: n.bearing != null ? (n.bearing + 180) % 360 : undefined,
    })),
    edges: g.edges.map(e => ({
      ...e,
      from: e.to,
      to: e.from,
      weight: weights.get(`${e.from}→${e.to}`) ?? 0,
    })),
  }
}

// Representative path for "All Ferry Points" (for label positioning)
const FERRY_LABEL_POS: LatLon = [40.7505, -74.0241]  // Hoboken 14th St

// The map elements' (crossings' and ferry graph's) latitudes, which the default view fits between `PAD` gutters. Across,
// it fits them with their LIs (`edges`).
const MAP_BB = {
  latMin: 40.7116,  // Downtown PATH (WTC)
  latMax: 40.7768,  // Weehawken ferry node
}

// Mirror of .geo-sankey-inline-label clamp(): fontPx for a given viewport width.
function labelFontPx(w: number): number {
  return Math.min(16, Math.max(12, 10 + 0.005 * w))
}

/** How the LIs lay out: one row with operator logos (`row`), one row without them (`bare`; the panel legend still has
 *  them), or two rows, the name over the logos and count (`two`). By default `row`, or `bare` on a map narrower than
 *  `NARROW_W`, where logos would make each LI over half the map's width. */
export type LabelLayout = 'row' | 'bare' | 'two'
const NARROW_W = 600
function autoLayout(w: number): LabelLayout {
  return w < NARROW_W ? 'bare' : 'row'
}
// Each layout's widest and tallest LI, in ems of its font: widest across directions, times and years (Amtrak/NJT with
// both logos, or "Lincoln (Autos)" and a 5-digit count without them).
const LI_EMS: Record<LabelLayout, { width: number; height: number }> = {
  row: { width: 20.6, height: 2.25 },
  bare: { width: 15, height: 2.3 },
  two: { width: 11.5, height: 4.1 },
}
const liHeightPx = (layout: LabelLayout, w: number) => Math.round(LI_EMS[layout].height * labelFontPx(w))
const labelParam = {
  encode: (v: LabelLayout | undefined) => v && { row: 'r', bare: 'b', two: '2' }[v],
  decode: (s: string | undefined): LabelLayout | undefined => s ? ({ r: 'row', b: 'bare', 2: 'two' } as const)[s] : undefined,
}

const PAD = 20  // the composition's least gutters (arrows and their LIs), each side
const MIN_MAP_HEIGHT = 240
// The page's content width (`.app`: the viewport less 1rem each side, at most 1200px), the map's until it's measured
const estMapWidth = (vw: number) => Math.min(vw - 32, 1200)
// Px between an arrow tip and its LI (east of it entering NY, west leaving)
const LI_X_GAP = 10
// Each direction's arrows' west and east extents (longitude), measured from the drawn ribbons (at `wsc`/`geo` 1), which
// reach a little past their paths' ends: entering, the Lincoln Tunnel's ribbons' tails, past its NJ approach.
const ARROWS_LNG: Record<Direction, [number, number]> = {
  entering: [-74.0389, -73.9971],
  leaving: [-74.0374, -73.9971],
}
// Where a crossing's LIs start: its arrows' tip (`FLOW_TERMINUS` entering; leaving, its path's NJ end, or the ferries'
// NY-side point)
function tipLng(direction: Direction, crossing: string): number {
  if (direction === 'entering') return FLOW_TERMINUS[crossing][1]
  return crossing === 'All Ferry Points' ? FERRY_TERMINUS_LEAVING[1] : CROSSING_PATHS[crossing][0][1]
}

// An LI, for fitting the composition: its crossing, and its width
type LiExtent = { crossing: string; width: number }
// One horizontal edge of the composition, `lng·k + px` px across at a scale of `k` px per degree of longitude: the
// arrows' ends, or their LIs' far sides
type Edge = { lng: number; px: number }
function edges(direction: Direction, lis: LiExtent[]): { lo: Edge[]; hi: Edge[] } {
  const [w, e] = ARROWS_LNG[direction]
  const far = lis.map(({ crossing, width }) => ({ lng: tipLng(direction, crossing), px: LI_X_GAP + width }))
  return direction === 'entering'
    ? { lo: [{ lng: w, px: 0 }], hi: [{ lng: e, px: 0 }, ...far] }
    : { lo: [{ lng: w, px: 0 }, ...far.map(({ lng, px }) => ({ lng, px: -px }))], hi: [{ lng: e, px: 0 }] }
}
// The largest scale (px per degree of longitude) at which the composition is at most `avail` px wide
function maxScale({ lo, hi }: { lo: Edge[]; hi: Edge[] }, avail: number): number {
  let k = Infinity
  for (const h of hi) for (const l of lo) {
    if (h.lng > l.lng) k = Math.min(k, (avail - (h.px - l.px)) / (h.lng - l.lng))
  }
  return k
}
// The composition's center, in px at scale `k`, longitude 0 at 0
function centerPx({ lo, hi }: { lo: Edge[]; hi: Edge[] }, k: number): number {
  const x = (e: Edge) => e.lng * k + e.px
  return (Math.min(...lo.map(x)) + Math.max(...hi.map(x))) / 2
}
// What hangs below MAP_BB on a narrow map: the LI column, which starts at the topmost arrow tip (Lincoln (Autos), at
// PABT) and, at the zoom a phone's width allows, is taller than the tips' spread; then the "Total" panel under it (one
// 41px row, 8px in, 8px clear of the column).
const TOP_TIP_LAT = 40.7627
const N_LIS = 8
const PANEL_BAND = 57

// Fit the composition into a `W` × `H` map: its width, arrows and LIs, between `PAD` gutters, and MAP_BB's height
// likewise. One zoom fits both directions, so switching direction moves the view without zooming it. `byWidth`: the
// width sets the zoom (phones), leaving height to spare.
function fit(W: number, H: number, lis: LiExtent[]) {
  const refLat = (MAP_BB.latMin + MAP_BB.latMax) / 2
  const cosLat = Math.cos(refLat * Math.PI / 180)
  const kByWidth = Math.min(...(['entering', 'leaving'] as const).map(d => maxScale(edges(d, lis), W - 2 * PAD)))
  const kByHeight = Math.max(100, H - 2 * PAD) * cosLat / (MAP_BB.latMax - MAP_BB.latMin)
  const k = Math.max(1000, Math.min(kByWidth, kByHeight))
  return { k, zoom: Math.log2(k * 360 / 512), byWidth: kByWidth < kByHeight, refLat, pxPerDegLat: k / cosLat }
}

// Where the width sets the zoom: the composition's height below MAP_BB's top, down through the LI column (which
// starts at the topmost arrow tip and, at the zoom a phone's width allows, is taller than the tips' spread) and the
// "Total" panel under it.
function columnHeight(pxPerDegLat: number, liH: number): number {
  const bbH = (MAP_BB.latMax - MAP_BB.latMin) * pxPerDegLat
  return Math.max(bbH + liH / 2, (MAP_BB.latMax - TOP_TIP_LAT) * pxPerDegLat - liH / 2 + N_LIS * liH) + PANEL_BAND
}

// Default map height, for a map `W` wide (`vw`: the viewport's width). Wide screens: 90vh, at most 900px. Narrow ones (≤ 768px: 80vh at most),
// where the width sets the zoom: just tall enough for the composition, rather than a tall map with it in its middle.
function defaultMapHeight(layout: LabelLayout, lis: LiExtent[], W: number, vw: number): number {
  if (typeof window === 'undefined') return 750
  const h = window.innerHeight
  const maxH = vw <= 768 ? Math.round(h * 0.8) : Math.min(Math.round(h * 0.9), 900)
  const { byWidth, pxPerDegLat } = fit(W, maxH, lis)
  if (!byWidth) return maxH
  return Math.round(Math.min(maxH, Math.max(MIN_MAP_HEIGHT, PAD + columnHeight(pxPerDegLat, liHeightPx(layout, vw)))))
}

// The default { lat, lng, zoom } for a `W` × `H` map: `fit`'s zoom, with the composition centered across the map.
// Where the width sets the zoom, MAP_BB's top sits `PAD` below the map's, plus half of any height to spare (a map
// dragged taller than its default); otherwise MAP_BB is centered.
function defaultView(
  direction: Direction, layout: LabelLayout, lis: LiExtent[], W: number, H: number, vw: number,
): { lat: number; lng: number; zoom: number } {
  const { k, zoom, byWidth, refLat, pxPerDegLat } = fit(W, H, lis)
  const lng = centerPx(edges(direction, lis), k) / k
  const top = PAD + Math.max(0, H - PAD - columnHeight(pxPerDegLat, liHeightPx(layout, vw))) / 2
  const lat = byWidth ? MAP_BB.latMax - (H / 2 - top) / pxPerDegLat : refLat
  return { lat, lng, zoom }
}

// Mode colors from semantic scheme
const MODE_COLORS = DEFAULT_SCHEME.mode
const CROSSING_COLORS = DEFAULT_SCHEME.crossing

// Map (crossing, mode) → crossing color scheme key
const FLOW_COLOR_KEY: Record<string, string> = {
  'Lincoln Tunnel|Bus': 'Lincoln (Bus)',
  'Lincoln Tunnel|Autos': 'Lincoln (Autos)',
  'Amtrak/N.J. Transit Tunnels|Rail': 'Amtrak / NJ Transit',
  'Uptown PATH Tunnel|PATH': 'PATH (Uptown)',
  'Downtown PATH Tunnel|PATH': 'PATH (Downtown)',
  'Holland Tunnel|Bus': 'Holland (Bus)',
  'Holland Tunnel|Autos': 'Holland (Autos)',
  'All Ferry Points|Ferry': 'Ferries',
}

function flowColor(f: { crossing: string; mode: string }): string {
  const key = `${f.crossing}|${f.mode}`
  const crossingKey = FLOW_COLOR_KEY[key]
  if (crossingKey && CROSSING_COLORS[crossingKey]) return CROSSING_COLORS[crossingKey]
  return MODE_COLORS[f.mode] ?? '#888'
}

// Mode icon basenames (matching /icons/*.svg)
const MODE_ICON: Record<string, string> = {
  Bus: 'bus',
  Autos: 'car',
  Rail: 'train',
  PATH: 'train',
  Ferry: 'ferry',
}

// Agency icon basenames per crossing (true-color <img> logos)
const CROSSING_AGENCY: Record<string, string[]> = {
  'Lincoln Tunnel': ['pa'],
  'Holland Tunnel': ['pa'],
  'Amtrak/N.J. Transit Tunnels': ['njt', 'amtrak'],
  'Uptown PATH Tunnel': ['path'],
  'Downtown PATH Tunnel': ['path'],
  'All Ferry Points': ['nyww'],
}
// Each logo's aspect ratio (its SVG's `viewBox`), so an LI's width is known before its logos load (`liWidths`)
const AGENCY_ASPECT: Record<string, string> = {
  pa: '200.4 / 96.12',
  njt: '500 / 250',
  amtrak: '537 / 230',
  path: '104 / 75',
  nyww: '200 / 140',
}

// An LI's contents: mode icon, operator logos (but `bare`), name and count; `two` puts the name over the rest
function LiBody({ flow: f, layout }: { flow: FlowDatum; layout: LabelLayout }) {
  const modeIcon = MODE_ICON[f.mode]
  const icon = modeIcon && (
    <span style={{ backgroundColor: flowColor(f), borderRadius: 3, padding: '1px 2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <span className="geo-sankey-panel-icon" style={{
        backgroundColor: '#fff',
        maskImage: `url(/icons/${modeIcon}.svg)`,
        WebkitMaskImage: `url(/icons/${modeIcon}.svg)`,
      }} />
    </span>
  )
  const logos = layout !== 'bare' && (CROSSING_AGENCY[f.crossing] ?? []).map(a => (
    <img key={a} src={`/icons/${a}.svg`} alt={a} style={{ flexShrink: 0, aspectRatio: AGENCY_ASPECT[a] }} />
  ))
  const name = <span style={{ whiteSpace: 'nowrap' }}>{displayName(f.crossing, f.mode)}</span>
  const count = (
    <span style={{ fontVariantNumeric: 'tabular-nums', marginLeft: 'auto' }}>
      {f.passengers.toLocaleString()}
    </span>
  )
  return layout === 'two'
    ? <>
      <div className="li-row">{icon}{name}</div>
      <div className="li-row">{logos}{count}</div>
    </>
    : <>{icon}{logos}{name}{count}</>
}

// Aggregate crossing records by crossing+mode for a single year
interface FlowDatum {
  crossing: string
  mode: string
  passengers: number
  path: LatLon[]
  isFerry?: boolean  // true for "All Ferry Points" — rendered as Sankey on map
}

// Unique key for a flow
function flowKey(f: { crossing: string; mode: string }): string {
  return `${f.crossing}|${f.mode}`
}

function aggregateFlows(records: CrossingRecord[], year: number): FlowDatum[] {
  const byKey = new Map<string, FlowDatum>()
  for (const r of records) {
    if (r.year !== year) continue
    // Keep "All Ferry Points" as a single entry (visual Sankey split handled in renderer)
    if (r.crossing === 'All Ferry Points') {
      const key = `${r.crossing}|${r.mode}`
      const existing = byKey.get(key)
      if (existing) {
        existing.passengers += r.passengers
      } else {
        byKey.set(key, {
          crossing: r.crossing, mode: r.mode, passengers: r.passengers,
          path: [FERRY_LABEL_POS], isFerry: true,
        })
      }
      continue
    }
    const path = CROSSING_PATHS[r.crossing]
    if (!path) continue
    const key = `${r.crossing}|${r.mode}`
    const existing = byKey.get(key)
    if (existing) {
      existing.passengers += r.passengers
    } else {
      byKey.set(key, { crossing: r.crossing, mode: r.mode, passengers: r.passengers, path })
    }
  }
  return [...byKey.values()]
}

const REF_LAT = 40.74

// Default direction is `entering` (NJ→NY); leave the URL param absent for it.
const dirParam = {
  encode: (v: Direction) => v === 'entering' ? undefined : 'nynj',
  decode: (s: string | undefined): Direction => s === 'nynj' ? 'leaving' : 'entering',
}
// Default time period is `peak_1hr`; leave the URL param absent for it.
const timeParam = {
  encode: (v: TimePeriod) => v === 'peak_1hr' ? undefined : ({ peak_period: '3h', '24hr': '1d' } as const)[v],
  decode: (s: string | undefined): TimePeriod =>
    s === '3h' ? 'peak_period' : s === '1d' ? '24hr' : 'peak_1hr',
}
const fsParam = {
  encode: (v: boolean) => v ? '1' : undefined,
  decode: (s: string | undefined) => s === '1',
}

// Terminal name mapping for tunnel crossings (NJ side, Manhattan side)
const TERMINAL_NAMES: Record<string, [string, string]> = {
  'Lincoln Tunnel': ['Weehawken', 'PABT'],
  'Holland Tunnel': ['Jersey City', 'Hudson Sq'],
  'Amtrak/N.J. Transit Tunnels': ['North Bergen', 'Penn Station'],
  'Uptown PATH Tunnel': ['Hoboken', 'Christopher St'],
  'Downtown PATH Tunnel': ['Exchange Place', 'WTC PATH'],
}

// Manhattan-side terminus position per crossing (for inline legend placement)
const FLOW_TERMINUS: Record<string, LatLon> = {
  'Lincoln Tunnel': [40.7587, -73.9991],
  'Amtrak/N.J. Transit Tunnels': [40.7510, -74.0015],
  'Uptown PATH Tunnel': [40.7337, -74.0068],  // Christopher St (arrow tip)
  'Holland Tunnel': [40.7255, -74.0070],
  'Downtown PATH Tunnel': [40.7116, -74.0123],
  'All Ferry Points': [40.7450, -74.0170],     // approx bezier lng of hob-split → ut-merge at lat 40.7450; marker + 10px offset keeps LI a fixed px distance east of the trace at any zoom
}

// For ferry flows in `leaving` direction: the LI sits on the NY side instead
// of mid-Hudson, since arrows now fan out from NY to NJ.
const FERRY_TERMINUS_LEAVING: LatLon = [40.7450, -73.9990]

// Manhattan-side terminus labels (always shown on map)
const MANHATTAN_TERMINI: { name: string; pos: LatLon }[] = [
  { name: 'PABT', pos: [40.7587, -73.9991] },           // Lincoln Tunnel → Port Authority
  { name: 'Penn Station', pos: [40.7510, -74.0015] },    // Amtrak/NJT
  { name: 'Hudson Sq', pos: [40.7255, -74.0070] },       // Holland Tunnel
  { name: 'Christopher St', pos: [40.7337, -74.0068] },   // Uptown PATH
  { name: 'WTC PATH', pos: [40.7116, -74.0123] },        // Downtown PATH
  { name: 'MT39', pos: [40.7555, -74.0060] },             // Ferry → waterfront between tunnels
  { name: 'BPT', pos: [40.7142, -74.0169] },              // Ferry → Brookfield Place
]

// Uptown PATH fade start index (Christopher St = index 2 in CROSSING_PATHS)
const UPTOWN_FADE_START = 2

// Display names: since we show one direction at a time, use singular "Tunnel"
const DISPLAY_NAME: Record<string, string> = {
  'Amtrak/N.J. Transit Tunnels': 'Amtrak/NJT',
  'Uptown PATH Tunnel': 'Uptown PATH',
  'Downtown PATH Tunnel': 'Downtown PATH',
  'All Ferry Points': 'Ferries',
}
const MODE_SUFFIX: Record<string, Record<string, string>> = {
  'Lincoln Tunnel': { Bus: 'Lincoln (Bus)', Autos: 'Lincoln (Autos)' },
  'Holland Tunnel': { Bus: 'Holland (Bus)', Autos: 'Holland (Autos)' },
}
function displayName(crossing: string, mode?: string): string {
  if (mode && MODE_SUFFIX[crossing]?.[mode]) return MODE_SUFFIX[crossing][mode]
  return DISPLAY_NAME[crossing] ?? crossing
}

// Mode ordering for stacking
const MODE_ORDER = ['Autos', 'Bus', 'Rail', 'PATH', 'Ferries']

interface Props {
  data: CrossingRecord[]
  /** Map only: no info panel or controls (OG-image captures, with `fs=1`). */
  clean?: boolean
}

const MAP_HEIGHT_KEY = 'hbt:geo-sankey-height'

function GeoSankeyInner({ data, clean = false }: Props) {
  const [labelChoice] = useUrlState('lb', labelParam, { describe: INDEX_PARAMS.lb })
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1400
  const layout = labelChoice ?? autoLayout(winW)
  // Entering fullscreen pushes a history entry, so "back" exits it. Exiting pops
  // that entry when we pushed it; otherwise (e.g. an embed loaded at `?fs=1`)
  // it replaces, so "back" doesn't re-enter fullscreen.
  const [fullscreen, pushFullscreen] = useUrlState('fs', fsParam, { push: true, describe: INDEX_PARAMS.fs })
  const [, replaceFullscreen] = useUrlState('fs', fsParam, { describe: INDEX_PARAMS.fs })
  const fsPushedRef = useRef(false)
  const setFullscreen = useCallback((on: boolean) => {
    if (on) {
      fsPushedRef.current = true
      pushFullscreen(true)
    } else if (fsPushedRef.current) {
      fsPushedRef.current = false
      history.back()
    } else {
      replaceFullscreen(false)
    }
  }, [pushFullscreen, replaceFullscreen])
  // The map's size, which its default view fits: measured before the first paint (a layout effect's update renders
  // again before it), and on resize. Until then, the page's content width.
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const [mapSize, setMapSize] = useState<[number, number] | null>(null)
  useLayoutEffect(() => {
    const el = mapContainerRef.current
    if (!el) return
    const measure = () => setMapSize(prev => prev?.[0] === el.clientWidth && prev[1] === el.clientHeight ? prev : [el.clientWidth, el.clientHeight])
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const mapWidth = mapSize?.[0] ?? estMapWidth(winW)
  const years = useMemo(() => [...new Set(data.map(r => r.year))].sort(), [data])
  const latestYear = years[years.length - 1]
  // Default year is the latest available; elide from URL when matching.
  const yearParam = useMemo(() => ({
    encode: (v: number | undefined) => v !== undefined && v !== latestYear ? String(v) : undefined,
    decode: (s: string | undefined) => s ? parseInt(s) : undefined,
  }), [latestYear])
  const [direction, setDirection] = useUrlState('d', dirParam, { describe: INDEX_PARAMS.d })
  const [timePeriod, setTimePeriod] = useUrlState('t', timeParam, { describe: INDEX_PARAMS.t })
  const [year, setYear] = useUrlState('y', yearParam, { describe: INDEX_PARAMS.y })
  const selectedYear = year ?? latestYear
  const player = useYearPlayer(years, selectedYear, setYear, { keys: true })

  const [geoScale, setGeoScale] = useMapGeoScale()
  const [widthScale, setWidthScale] = useMapWidthScale()
  const [hitPad, setHitPad] = useMapHitPad()

  const [inlineLegend, setInlineLegend] = useUrlState('il', {
    encode: (v: boolean) => v ? undefined : '0',
    decode: (s: string | undefined) => s !== '0',
  }, { describe: INDEX_PARAMS.il })
  // The LIs the default view makes room for: each flow's at its largest count across years and directions (in this
  // time period), so the view holds still as the year or direction changes. A hidden copy of each (`liMeasureRef`) is
  // measured before the first paint; until then, each is the layout's widest. None with the LIs off (`il=0`).
  const liMaxFlows = useMemo(() => {
    const byKey = new Map<string, FlowDatum>()
    for (const d of ['entering', 'leaving'] as const) {
      const recs = filterCrossings(data, d, timePeriod)
      for (const y of years) for (const f of aggregateFlows(recs, y)) {
        const k = flowKey(f)
        if ((byKey.get(k)?.passengers ?? -1) < f.passengers) byKey.set(k, f)
      }
    }
    return [...byKey.values()]
  }, [data, timePeriod, years])
  const liMeasureRef = useRef<HTMLDivElement>(null)
  const [liWidths, setLiWidths] = useState<Record<string, number>>({})
  useLayoutEffect(() => {
    const el = liMeasureRef.current
    if (!el) return
    const measure = () => setLiWidths(prev => {
      const next = Object.fromEntries([...el.children].map(c => [(c as HTMLElement).dataset.li!, (c as HTMLElement).offsetWidth]))
      return Object.keys(next).every(k => prev[k] === next[k]) && Object.keys(prev).length === Object.keys(next).length ? prev : next
    })
    measure()
    // An LI's font follows the viewport's width
    const ro = new ResizeObserver(measure)
    for (const c of el.children) ro.observe(c)
    return () => ro.disconnect()
  }, [layout, liMaxFlows, inlineLegend])
  const liExtents = useMemo((): LiExtent[] => inlineLegend
    ? liMaxFlows.map(f => ({ crossing: f.crossing, width: liWidths[flowKey(f)] ?? LI_EMS[layout].width * labelFontPx(winW) }))
    : [], [inlineLegend, liMaxFlows, liWidths, layout, winW])

  const [mapHeight, setMapHeight] = useMapHeight(MAP_HEIGHT_KEY, () => defaultMapHeight(layout, liExtents, mapWidth, winW))
  // Fullscreen, the map fills the viewport
  const viewHeight = fullscreen ? mapSize?.[1] ?? window.innerHeight : mapHeight
  const [mapView, setMapView] = useMapView(useCallback(
    () => defaultView(direction, layout, liExtents, mapWidth, viewHeight, winW),
    [direction, layout, liExtents, mapWidth, viewHeight, winW],
  ))
  const settleView = useSettleView()

  const filtered = useMemo(
    () => filterCrossings(data, direction, timePeriod),
    [data, direction, timePeriod],
  )

  const flows = useMemo(() => aggregateFlows(filtered, selectedYear), [filtered, selectedYear])

  // Panel sort: geographic (N→S) or desc by passenger count
  const [sortDesc, setSortDesc] = useState(false)

  const mapRef = useRef<MapRef>(null)

  // Ferry graph editor state. Hooks are called unconditionally (React rules);
  // the graph only *appears* editable in the UI when `editMode` is true. The
  // rendered ferry Sankey always reads from `ferryGS.graph` so edits are
  // reflected live without re-wiring the render path.
  const ferryGS = useGraphState(FERRY_GRAPH)
  const ferrySel = useGraphSelection(ferryGS.graph)
  const ferryMut = useGraphMutations(ferryGS, ferrySel)
  const ferryDrag = useNodeDrag(mapRef, ferryGS, ferrySel)
  const ferryIO = useSceneIO({
    graph: ferryGS.graph,
    opts: {
      color: '#14B8A6', pxPerWeight: 0.15, refLat: REF_LAT,
      wing: 0.4, angle: 60, bezierN: 20, nodeApproach: 0.5,
      widthScale: 1, creaseSkip: 1,
    },
    view: { lat: mapView.lat, lng: mapView.lng, zoom: mapView.zoom },
    title: 'hbt-ferry-flows',
    pushGraph: ferryGS.pushGraph,
    applyOpts: () => { /* ferry render opts are not editable from the scene for now */ },
    setView: v => setMapView({ lat: v.lat, lng: v.lng, zoom: v.zoom }),
    mapRef,
  })

  const sortedFlows = useMemo(() => {
    const crossingOrder = [
      'Lincoln Tunnel',
      'Amtrak/N.J. Transit Tunnels',
      'Uptown PATH Tunnel',
      'Holland Tunnel',
      'Downtown PATH Tunnel',
      'All Ferry Points',
    ]
    return [...flows].sort((a, b) => {
      if (sortDesc) return b.passengers - a.passengers
      const ai = crossingOrder.indexOf(a.crossing)
      const bi = crossingOrder.indexOf(b.crossing)
      const ci = (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi)
      if (ci !== 0) return ci
      return MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode)
    })
  }, [flows, sortDesc])

  const maxPassengers = useMemo(() => max(...flows.map(f => f.passengers), 1), [flows])
  const totalPassengers = useMemo(() => flows.reduce((s, f) => s + f.passengers, 0), [flows])

  // Hover state: key is "crossing|mode", shared between map and panel.
  // `pinnedKey` is set by clicking a legend row and persists until the user
  // clicks outside any legend row — then it's cleared.
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [pinnedKey, setPinnedKey] = useState<string | null>(null)
  const activeKey = pinnedKey ?? hoveredKey
  // Persistent z-bump: every hover (or pin) appends the flow's key to
  // `bumpOrder`; later bumps move it to the end. Render order sorts by
  // `bumpOrder` index after the default widest-first sort, so the most
  // recently engaged flow always sits on top.
  const [bumpOrder, setBumpOrder] = useState<string[]>([])
  useEffect(() => {
    if (!activeKey) return
    setBumpOrder(prev => prev[prev.length - 1] === activeKey ? prev : [...prev.filter(k => k !== activeKey), activeKey])
  }, [activeKey])
  // Edit mode is implicit: the ferry editor engages whenever the ferry flow
  // is pinned (click ferry ribbon on the map, or the "Ferries" legend row).
  // Click anywhere outside to exit.
  const FERRY_KEY = 'All Ferry Points|Ferry'
  const editMode = pinnedKey === FERRY_KEY
  const togglePin = useCallback((key: string) => {
    setPinnedKey(k => (k === key ? null : key))
  }, [])
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      // Legend rows + inline labels + the map canvas all manage their own
      // pin state; any other click unpins.
      if (t?.closest?.('.geo-sankey-panel-row, .geo-sankey-inline-label, .maplibregl-canvas-container')) return
      setPinnedKey(null)
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  // Build GeoJSON ribbon polygons (rect + arrowhead as single shapes)
  // Arrow factors: imported from `MapControls.ts` so `/` and `/nyc` agree.

  const geojson = useMemo(() => {
    const byCrossing = new Map<string, FlowDatum[]>()
    for (const f of flows) {
      const arr = byCrossing.get(f.crossing) ?? []
      arr.push(f)
      byCrossing.set(f.crossing, arr)
    }

    const zoom = mapView.zoom
    function poly(props: Record<string, any>, ring: [number, number][]): GeoJSON.Feature {
      return { type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } }
    }

    // Small gap (px) between stacked ribbons so they don't touch.
    const STACK_GAP = 2

    const features: GeoJSON.Feature[] = []
    for (const [, crossingFlows] of byCrossing) {
      crossingFlows.sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode))
      // Compute each non-ferry flow's width once so we can stack them
      // edge-to-edge (no overlap) rather than using a fixed lateralOffset.
      const nonFerryWidths = crossingFlows.map(ff =>
        ff.isFerry ? 0 : (ff.passengers / maxPassengers) * 30 * widthScale,
      )
      const totalStackW = nonFerryWidths.reduce((a, b) => a + b, 0)
        + STACK_GAP * Math.max(0, nonFerryWidths.filter(w => w > 0).length - 1)
      const lateralPx: number[] = []
      let running = -totalStackW / 2
      for (const w of nonFerryWidths) {
        lateralPx.push(running + w / 2)
        running += w + (w > 0 ? STACK_GAP : 0)
      }
      crossingFlows.forEach((f, i) => {
        const key = flowKey(f)
        const color = flowColor(f)

        // Ferry Sankey: delegate to geo-sankey library (single-poly graph render).
        // Weights in FERRY_GRAPH are integers summing to FERRY_WEIGHT_TOTAL at
        // each of the source and sink boundaries; divide by that total to
        // recover the fractional share of ferry passengers per edge.
        if (f.isFerry) {
          const totalPax = f.passengers
          const pxPerWeight = (weight: number) =>
            (totalPax * weight / FERRY_WEIGHT_TOTAL / maxPassengers) * 30 * widthScale
          const graphForDir = direction === 'leaving' ? reverseGraph(ferryGS.graph) : ferryGS.graph
          const fc = renderFlowGraphSinglePoly(graphForDir, {
            refLat: REF_LAT, zoom, geoScale, color,
            pxPerWeight,
            arrowWing: ARROW_WING, arrowLen: ARROW_LEN,
          })
          // Tag every ferry feature with the legend key so hover/highlight
          // treats the whole Sankey as a single flow.
          for (const feat of fc.features) {
            if (!feat.properties) feat.properties = {}
            feat.properties.key = key
          }
          features.push(...fc.features)
          return
        }

        // Stack ribbons side-by-side: offset each flow's centerline so its
        // edges meet (+ STACK_GAP) the neighbor's. `offsetPath` scales its
        // `offset` arg by 0.0004 geo units, so convert our px offset through
        // that factor.
        const lateralOffsetUnits = pxToDeg(lateralPx[i], zoom, geoScale, REF_LAT) / 0.0004
        let path = offsetPath(f.path, lateralOffsetUnits)
        if (direction === 'leaving') path = [...path].reverse()
        const width = nonFerryWidths[i]
        const hw = pxToHalfDeg(width, zoom, geoScale, REF_LAT)

        // Uptown PATH: smooth curve. The path extends into the Manhattan
        // grid (9th–33rd) past Christopher St; the ribbon shows only the
        // Hoboken↔Christopher segment, which depends on direction.
        // - entering (Hob→NY): keep first `fadeIdx+1` smoothed points →
        //   solid ribbon Hoboken→Christopher, fading into Manhattan stops.
        // - leaving  (NY→Hob): path was reversed, so the Manhattan-grid end
        //   is now at the start; take from the corresponding fade-in index
        //   to the end → solid ribbon Christopher→Hoboken.
        if (f.crossing === 'Uptown PATH Tunnel' && path.length > 2) {
          const { path: smooth, knots } = smoothPath(path)
          let shortPath: LatLon[]
          if (direction === 'entering') {
            const fadeIdx = knots[UPTOWN_FADE_START]
            shortPath = smooth.slice(0, fadeIdx + 1)
          } else {
            const fadeIdx = knots[path.length - 1 - UPTOWN_FADE_START]
            shortPath = smooth.slice(fadeIdx)
          }
          const ring = ribbonArrow(shortPath, hw, REF_LAT, { arrowWingFactor: ARROW_WING, arrowLenFactor: ARROW_LEN, widthPx: width })
          if (ring.length) {
            features.push(poly({ color, width, key, opacity: 1 }, ring))
          }
        } else {
          // Normal flow: ribbon + arrowhead as one polygon
          const ring = ribbonArrow(path, hw, REF_LAT, { arrowWingFactor: ARROW_WING, arrowLenFactor: ARROW_LEN, widthPx: width })
          if (ring.length) {
            features.push(poly({ color, width, key, opacity: 1 }, ring))
          }
        }
      })
    }

    // Sort: bumped flows last (in `bumpOrder` recency order) so the most
    // recently hovered/pinned flow draws on top; remaining flows fall back to
    // narrowest-first so larger flows draw on top of (and aren't punctured by
    // the wings of) smaller neighbors' arrowheads.
    features.sort((a, b) => {
      const ka = a.properties?.key as string | undefined
      const kb = b.properties?.key as string | undefined
      const ai = ka ? bumpOrder.indexOf(ka) : -1
      const bi = kb ? bumpOrder.indexOf(kb) : -1
      if (ai !== bi) {
        if (ai === -1) return -1
        if (bi === -1) return 1
        return ai - bi
      }
      return (a.properties?.width ?? 0) - (b.properties?.width ?? 0)
    })
    return { type: 'FeatureCollection' as const, features }
  }, [flows, direction, maxPassengers, mapView.zoom, geoScale, widthScale, ferryGS.graph, bumpOrder])



  // NJ-side labels (crossing names at the start of each path)
  const labelsGeojson = useMemo(() => {
    const seen = new Set<string>()
    const features: GeoJSON.Feature[] = []
    for (const f of flows) {
      if (seen.has(f.crossing)) continue
      seen.add(f.crossing)
      const start = f.path[0]
      features.push({
        type: 'Feature',
        properties: { name: displayName(f.crossing, f.mode) },
        geometry: { type: 'Point', coordinates: [start[1], start[0]] },
      })
    }
    return { type: 'FeatureCollection' as const, features }
  }, [flows])

  // Terminal markers: show start/end point names when a flow is hovered or pinned
  const terminalMarkers = useMemo(() => {
    if (!activeKey) return { type: 'FeatureCollection' as const, features: [] }
    const hovered = flows.find(f => flowKey(f) === activeKey)
    if (!hovered) return { type: 'FeatureCollection' as const, features: [] }

    const features: GeoJSON.Feature[] = []

    // Ferry: show all source + destination terminals (labeled nodes)
    if (hovered.isFerry) {
      const hasOut = new Set(ferryGS.graph.edges.map(e => e.from))
      for (const n of ferryGS.graph.nodes) {
        if (!n.label) continue
        const anchor = hasOut.has(n.id) ? 'right' : 'left'
        features.push({
          type: 'Feature',
          properties: { name: n.label, anchor },
          geometry: { type: 'Point', coordinates: [n.pos[1], n.pos[0]] },
        })
      }
      return { type: 'FeatureCollection' as const, features }
    }

    const start = hovered.path[0]
    // Uptown PATH terminates at Christopher St (index 2), not 33rd St
    const end = hovered.crossing === 'Uptown PATH Tunnel'
      ? hovered.path[UPTOWN_FADE_START]
      : hovered.path[hovered.path.length - 1]
    const names = TERMINAL_NAMES[hovered.crossing]
    const startName = names?.[0] ?? hovered.crossing
    const endName = names?.[1] ?? ''
    features.push({
      type: 'Feature',
      properties: { name: startName, anchor: 'right' },
      geometry: { type: 'Point', coordinates: [start[1], start[0]] },
    })
    if (endName) {
      features.push({
        type: 'Feature',
        properties: { name: endName, anchor: 'left' },
        geometry: { type: 'Point', coordinates: [end[1], end[0]] },
      })
    }


    return { type: 'FeatureCollection' as const, features }
  }, [activeKey, flows, ferryGS.graph])

  // Map hover: query a padded bbox around cursor, then pick the feature
  // whose polygon edge is closest to the cursor. Distance 0 = cursor is
  // inside the polygon. Among ties, narrower (drawn on top) wins.
  const onMouseMove = useCallback((e: any) => {
    // Don't override hover set by inline labels
    const target = e.originalEvent?.target as HTMLElement | undefined
    if (target?.closest?.('.geo-sankey-inline-label')) return
    const map = mapRef.current?.getMap()
    if (!map) return
    const { point } = e
    const bbox: [[number, number], [number, number]] = [
      [point.x - hitPad, point.y - hitPad],
      [point.x + hitPad, point.y + hitPad],
    ]
    const features = map.queryRenderedFeatures(bbox, { layers: ['flow-fills'] })
    if (!features?.length) { setHoveredKey(null); return }

    // Point-in-polygon test (ray casting) in screen coords
    function pointInPolygon(coords: [number, number][]): boolean {
      var inside = false
      var pts = coords.map(c => map!.project(c as [number, number]))
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        var yi = pts[i].y, yj = pts[j].y, xi = pts[i].x, xj = pts[j].x
        if ((yi > point.y) !== (yj > point.y) &&
            point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi) {
          inside = !inside
        }
      }
      return inside
    }

    // Compute min distance from cursor to each polygon's edges (in screen px)
    function distToPolygon(coords: [number, number][]): number {
      let minD = Infinity
      for (let i = 0; i < coords.length - 1; i++) {
        const a = map!.project(coords[i] as [number, number])
        const b = map!.project(coords[i + 1] as [number, number])
        // Point-to-segment distance
        const dx = b.x - a.x, dy = b.y - a.y
        const len2 = dx * dx + dy * dy
        let t = len2 > 0 ? ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2 : 0
        t = Math.max(0, Math.min(1, t))
        const px = a.x + t * dx, py = a.y + t * dy
        const d = Math.sqrt((point.x - px) ** 2 + (point.y - py) ** 2)
        if (d < minD) minD = d
      }
      return minD
    }

    // Group by base key: track inside (point-in-polygon) and edge distance
    const byKey = new Map<string, { inside: boolean; dist: number; width: number }>()
    for (const f of features) {
      const key: string = f.properties?.key?.replace(/\|(short|full)$/, '') ?? ''
      const w: number = f.properties?.width ?? 0
      const coords = (f.geometry as any)?.coordinates?.[0] as [number, number][] | undefined
      if (!coords?.length) continue
      const ins = pointInPolygon(coords)
      const dist = ins ? 0 : distToPolygon(coords)
      const prev = byKey.get(key)
      if (!prev || (ins && !prev.inside) || (ins === prev.inside && dist < prev.dist)) {
        byKey.set(key, { inside: ins, dist, width: w })
      }
    }

    // Pick: cursor-inside polygons beat cursor-outside (padding hits).
    // Among cursor-inside ties, narrower (drawn on top) wins.
    // Among cursor-outside ties, closest edge wins.
    let bestKey = '', bestInside = false, bestDist = Infinity, bestW = Infinity
    for (const [key, { inside, dist, width }] of byKey) {
      if (inside && !bestInside) {
        bestKey = key; bestInside = inside; bestDist = dist; bestW = width
      } else if (inside === bestInside) {
        if (inside) {
          // Both inside: narrower (drawn on top) wins
          if (width < bestW) { bestKey = key; bestDist = dist; bestW = width }
        } else {
          // Both outside: closer edge wins
          if (dist < bestDist) { bestKey = key; bestDist = dist; bestW = width }
        }
      }
    }
    setHoveredKey(bestKey || null)
  }, [hitPad])
  const onMouseLeave = useCallback(() => setHoveredKey(null), [])

  const fillOpacity = useMemo(() => {
    if (!activeKey) return ['*', ['get', 'opacity'], 0.85] as any
    return [
      'case',
      ['==', ['get', 'key'], activeKey], ['get', 'opacity'],
      ['*', ['get', 'opacity'], 0.25],
    ] as any
  }, [activeKey])

  const dirLabel = direction === 'entering' ? 'NJ\u2192NY' : 'NY\u2192NJ'
  const timeLabels: Record<TimePeriod, string> = {
    peak_1hr: direction === 'entering' ? '8-9am' : '5-6pm',
    peak_period: direction === 'entering' ? '7-10am' : '4-7pm',
    '24hr': '24hr',
  }

  const [map, setMap] = useState<MaplibreMap | null>(null)
  const mapFocused = useFocusToZoom(map, mapContainerRef, { free: fullscreen })
  // The LIs' widths, for sliding them clear of the map's edges (`slideIntoMap`)
  const [liSizes, setLiSizes] = useState<Record<string, [number, number]>>({})
  const liObserver = useRef<ResizeObserver | null>(null)
  useEffect(() => () => liObserver.current?.disconnect(), [])
  const observeLi = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const ro = liObserver.current ??= new ResizeObserver(entries => setLiSizes(prev => {
      let next = prev
      for (const { target } of entries) {
        const { dataset: { li }, offsetWidth: w, offsetHeight: h } = target as HTMLElement
        if (li && (prev[li]?.[0] !== w || prev[li]?.[1] !== h)) next = { ...next, [li]: [w, h] }
      }
      return next
    }))
    ro.observe(el)
    return () => ro.unobserve(el)
  }, [])
  // The page behind the fullscreen map shouldn't scroll (or show a scrollbar).
  useEffect(() => {
    if (!fullscreen) return
    const root = document.documentElement
    const prev = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = prev }
  }, [fullscreen])
  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  return (
    <div className={`geo-sankey${fullscreen ? ' geo-sankey-fullscreen' : ''}`}>
      {!fullscreen && <h2>Passenger Flows by Mode</h2>}
      {!fullscreen && <p className="chart-subtitle">{dirLabel}, {timeLabels[timePeriod]}, {selectedYear}</p>}
      <div
        ref={mapContainerRef}
        style={fullscreen
          ? { width: '100%', flex: 1, position: 'relative', minHeight: 0 }
          : {
              width: '100%', height: `${mapHeight}px`, position: 'relative', borderRadius: '8px', overflow: 'hidden',
              outline: mapFocused ? '2px solid rgba(100, 160, 255, 0.5)' : 'none',
            }
        }
      >
        {inlineLegend && (
          <div ref={liMeasureRef} className="geo-sankey-li-measure" aria-hidden>
            {liMaxFlows.map(f => (
              <div key={flowKey(f)} data-li={flowKey(f)} className={layout}><LiBody flow={f} layout={layout} /></div>
            ))}
          </div>
        )}
        <MapGL
          ref={mapRef}
          longitude={mapView.lng}
          latitude={mapView.lat}
          zoom={mapView.zoom}
          onMove={editMode && ferryDrag.dragging ? undefined : e => setMapView({ lat: e.viewState.latitude, lng: e.viewState.longitude, zoom: e.viewState.zoom })}
          onMoveEnd={settleView}
          style={{ width: '100%', height: '100%' }}
          mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
          {...FOCUS_TO_ZOOM}
          attributionControl={false}
          onLoad={() => setMap(mapRef.current?.getMap() ?? null)}
          onClick={e => {
            const shift = (e.originalEvent as MouseEvent | undefined)?.shiftKey
            // In edit mode, clicks on a ferry node select/toggle that node
            // instead of interacting with the ribbon pin.
            if (editMode) {
              const nodeF = e.features?.filter((f: any) => f.layer?.id === 'ferry-node-circles')
              if (nodeF?.length) {
                ferrySel.toggleOrReplace({ type: 'node', id: nodeF[0].properties.id }, !!shift)
                return
              }
              // Click on the ferry ribbon while already pinned: stay pinned
              // (otherwise users accidentally exit edit mode). Unpin only via
              // empty click or legend.
              if (hoveredKey === pinnedKey) return
            }
            if (hoveredKey) {
              // Switching to a different flow (or pinning one for the first
              // time) — replace the pin. Also clear any ferry-node selection.
              setPinnedKey(hoveredKey)
              if (hoveredKey !== FERRY_KEY) ferrySel.setSelections([])
            } else {
              // Empty map: unpin + deselect.
              setPinnedKey(null)
              ferrySel.setSelections([])
            }
          }}
          onMouseDown={editMode ? ferryDrag.onDragStart : undefined}
          dragPan={!editMode || ferryDrag.dragPan}
          interactiveLayerIds={editMode ? ['ferry-node-circles'] : undefined}
          onMouseMove={onMouseMove}
          onMouseLeave={onMouseLeave}
          cursor={editMode ? (ferryDrag.dragging ? 'grabbing' : '') : (hoveredKey ? 'pointer' : '')}
        >
          {/* Ribbon polygons (rect + arrowhead as unified shapes) */}
          <Source id="flows" type="geojson" data={geojson}>
            <Layer
              id="flow-fills"
              type="fill"
              paint={flowFillPaint({ 'fill-opacity': fillOpacity }) as any}
            />
          </Source>
          {/* Crossing name labels at NJ-side endpoints.
              Hidden when inline legend is active — the inline LIs already
              name each flow, and these layer labels just clutter the arrows. */}
          {!inlineLegend && (
            <Source id="labels" type="geojson" data={labelsGeojson}>
              <Layer
                id="crossing-labels"
                type="symbol"
                layout={{
                  'text-field': ['get', 'name'],
                  'text-size': 11,
                  'text-offset': [0, 1.5],
                  'text-anchor': 'top',
                }}
                paint={{
                  'text-color': '#ccc',
                  'text-halo-color': '#000',
                  'text-halo-width': 1,
                }}
              />
            </Source>
          )}
          {/* Ferry graph nodes (edit mode): draggable circles + labels */}
          {editMode && (
            <Source id="ferry-nodes" type="geojson" data={renderNodes(ferryGS.graph, 'all')}>
              <Layer id="ferry-node-circles" type="circle"
                paint={{
                  'circle-radius': ['case',
                    ['in', ['get', 'id'], ['literal', ferrySel.selectedNodeIds]], 8,
                    ['coalesce', ['get', 'radius'], 6],
                  ],
                  'circle-color': ['case',
                    ['in', ['get', 'id'], ['literal', ferrySel.selectedNodeIds]], '#14B8A6',
                    ['coalesce', ['get', 'color'], '#fff'],
                  ],
                  'circle-stroke-color': ['case',
                    ['in', ['get', 'id'], ['literal', ferrySel.selectedNodeIds]], '#fff',
                    '#000',
                  ],
                  'circle-stroke-width': ['case',
                    ['in', ['get', 'id'], ['literal', ferrySel.selectedNodeIds]], 2.5,
                    1.5,
                  ],
                }} />
              <Layer id="ferry-node-labels" type="symbol"
                layout={{
                  'text-field': ['coalesce', ['get', 'label'], ['get', 'id']],
                  'text-size': 11,
                  'text-offset': [0, 1.4],
                  'text-anchor': 'top',
                  'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
                  'text-allow-overlap': true,
                }}
                paint={{
                  'text-color': '#fff',
                  'text-halo-color': 'rgba(0,0,0,0.8)',
                  'text-halo-width': 1.5,
                }} />
            </Source>
          )}
          {/* Manhattan terminus labels (always visible) */}
          <Source id="manhattan-termini" type="geojson" data={{
            type: 'FeatureCollection',
            features: MANHATTAN_TERMINI.map(t => ({
              type: 'Feature' as const,
              properties: { name: t.name },
              geometry: { type: 'Point' as const, coordinates: [t.pos[1], t.pos[0]] },
            })),
          }}>
            <Layer
              id="manhattan-termini-labels"
              type="symbol"
              layout={{
                'text-field': ['get', 'name'],
                'text-size': 12,
                'text-font': ['Open Sans Bold'],
                'text-offset': [0, -1],
                'text-anchor': 'bottom',
                'text-allow-overlap': true,
              }}
              paint={{
                'text-color': '#ddd',
                'text-halo-color': '#000',
                'text-halo-width': 2,
                'text-opacity': activeKey ? 0.2 : 1,
              }}
            />
          </Source>
          {/* Terminal markers on hover */}
          <Source id="terminal-markers" type="geojson" data={terminalMarkers}>
            <Layer
              id="terminal-marker-dots"
              type="circle"
              paint={{
                'circle-radius': 4,
                'circle-color': '#fff',
                'circle-stroke-color': '#000',
                'circle-stroke-width': 1,
              }}
            />
            <Layer
              id="terminal-marker-labels"
              type="symbol"
              layout={{
                'text-field': ['get', 'name'],
                'text-size': 12,
                'text-font': ['Open Sans Bold'],
                'text-offset': [
                  'case',
                  ['==', ['get', 'anchor'], 'top-left'], ['literal', [0.8, 0.8]],
                  ['literal', [0, -1.2]],
                ],
                'text-anchor': [
                  'case',
                  ['==', ['get', 'anchor'], 'top-left'], 'top-left',
                  'bottom',
                ],
                'text-allow-overlap': true,
              }}
              paint={{
                'text-color': '#fff',
                'text-halo-color': 'rgba(0,0,0,0.8)',
                'text-halo-width': 2,
              }}
            />
          </Source>
          {/* Inline legend: one label per flow, positioned at that flow's
              arrow tip. For crossings with 2 flows (Lincoln, Holland), the
              upper flow anchors at its tip's bottom-left (LI sits above)
              and the lower flow at top-left (LI sits below) so the pair
              splits away from each other, avoiding overlap at any zoom. */}
          {inlineLegend && (() => {
            const byCrossing = new Map<string, FlowDatum[]>()
            for (const f of sortedFlows) {
              const arr = byCrossing.get(f.crossing) ?? []
              arr.push(f)
              byCrossing.set(f.crossing, arr)
            }
            // Px offset between LI and arrow tip on the horizontal axis.
            // For `leaving`, arrow tips are on the NJ (west) side, so LIs
            // sit to the *west* of the tip — flip the sign + the marker
            // anchor so the leader line points eastward at the trace.
            const isLeaving = direction === 'leaving'
            const LI_X_OFFSET = isLeaving ? -LI_X_GAP : LI_X_GAP
            const liAnchor: 'left' | 'right' = isLeaving ? 'right' : 'left'
            // Each LI's measured height, or until it's measured, its layout's tallest
            const liHeight = (key: string) => liSizes[key]?.[1] ?? liHeightPx(layout, winW)
            const LI_GAP = 0
            // Actual screen px per degree of latitude at current zoom (MapLibre
            // Mercator). `pxToDeg(…, geoScale=1)` returns zoom-12 units and
            // doesn't scale with zoom, so we compute the projection factor
            // directly.
            const degPerPx = 360 * Math.cos(REF_LAT * Math.PI / 180) / (512 * Math.pow(2, mapView.zoom))
            type LIData = {
              flow: FlowDatum
              key: string
              pos: LatLon
              anchor: 'left' | 'right'
              centerY: number  // natural effective screen-y of the LI's center, relative to map center lat (positive = south)
            }
            const lis: LIData[] = []
            for (const [, cFlows] of byCrossing) {
              const sorted = [...cFlows].sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode))
              // Replicate the stacking offsets from geojson-generation so
              // each label sits at the actual arrow tip of its ribbon.
              const widths = sorted.map(ff => ff.isFerry ? 0 : (ff.passengers / maxPassengers) * 30 * widthScale)
              const nVisible = widths.filter(w => w > 0).length
              const STACK_GAP = 2
              const totalStackW = widths.reduce((a, b) => a + b, 0) + STACK_GAP * Math.max(0, nVisible - 1)
              const lateralPx: number[] = []
              let running = -totalStackW / 2
              for (const w of widths) {
                lateralPx.push(running + w / 2)
                running += w + (w > 0 ? STACK_GAP : 0)
              }
              sorted.forEach((f, i) => {
                const key = flowKey(f)
                let pos: LatLon | undefined
                if (f.isFerry) {
                  pos = isLeaving ? FERRY_TERMINUS_LEAVING : FLOW_TERMINUS[f.crossing]
                } else {
                  // End of this flow's offset path = arrow tip. Match the
                  // geojson path transforms: offset + (for leaving) reverse.
                  const lateralOffsetUnits = pxToDeg(lateralPx[i], mapView.zoom, geoScale, REF_LAT) / 0.0004
                  let p = offsetPath(f.path, lateralOffsetUnits)
                  if (isLeaving) p = [...p].reverse()
                  // Uptown PATH: for entering, the visible ribbon ends at
                  // Christopher St (knot index `UPTOWN_FADE_START`). For
                  // leaving, the ribbon's NJ-side tip is just the last
                  // point of the reversed path (Hoboken).
                  if (!isLeaving && f.crossing === 'Uptown PATH Tunnel' && p.length > 2) {
                    const { path: smooth, knots } = smoothPath(p)
                    pos = smooth[knots[UPTOWN_FADE_START]]
                  } else {
                    pos = p[p.length - 1]
                  }
                }
                if (!pos) return
                // Always anchor vertically at the tip's center; de-bunch
                // handles spacing when multiple LIs would overlap.
                const posY = (mapView.lat - pos[0]) / degPerPx
                lis.push({ flow: f, key, pos, anchor: liAnchor, centerY: posY })
              })
            }
            // De-bunch: LIs whose tips crowd together (at low zoom, or Lincoln's and Amtrak's) spread into a column
            // centered on their tips, each as near its tip as the others allow (`spreadLabels`).
            const sortedByY = [...lis].sort((a, b) => a.centerY - b.centerY)
            const spread = spreadLabels(sortedByY.map(li => ({ y: li.centerY, height: liHeight(li.key) })), LI_GAP)
            const yShift = new Map(sortedByY.map((li, i) => [li.key, spread[i] - li.centerY]))
            // Leader lines: one Marker per LI anchored at the LI's intended
            // geographic point, containing an SVG line that points at the
            // LI's actual rendered position. All pixel offsets live inside
            // SVG so leader + LI stay aligned at any zoom.
            const markers: React.ReactNode[] = []
            // Screen px per degree of longitude (Mercator: the same at any latitude), to find each tip's x in the map
            const pxPerDegLng = 512 * Math.pow(2, mapView.zoom) / 360
            for (const li of lis) {
              const { flow: f, key, pos, anchor } = li
              const yOff = yShift.get(key) ?? 0
              // Slide the LI along the map's width, rather than past its edge
              const liWidth = liSizes[key]?.[0] ?? 0
              const tipX = mapWidth / 2 + (pos[1] - mapView.lng) * pxPerDegLng
              const xOff = LI_X_OFFSET + (mapWidth && liWidth
                ? slideIntoMap({ x: tipX, offset: LI_X_OFFSET, width: liWidth, mapWidth })
                : 0)
              const active = activeKey === key
              const pinned = pinnedKey === key
              const faded = activeKey && !active
              const color = flowColor(f)
              // Leader line: only when the LI is displaced from its tip, from
              // the tip to the LI's nearest side (`leaderEnd`).
              const end = leaderEnd(anchor, xOff, yOff, liWidth, liHeight(key))
              if (end) {
                markers.push(
                  // Include direction in the React key. `react-maplibre`'s
                  // `Marker` constructs the underlying `maplibre-gl.Marker`
                  // once via `useMemo([], …)`, so `anchor` (and `LI_X_OFFSET`
                  // sign) is locked at construction time. Switching direction
                  // would otherwise leave LIs stuck at their old anchor —
                  // changing the key forces React to unmount + remount.
                  <Marker key={`leader-${key}-${direction}`} longitude={pos[1]} latitude={pos[0]} anchor="top-left"
                    style={{ pointerEvents: 'none' }}
                  >
                    <svg width={1} height={1} style={{ overflow: 'visible', display: 'block' }}>
                      <line x1={0} y1={0} x2={end[0]} y2={end[1]}
                        stroke={color} strokeWidth={1} strokeDasharray="2 2" opacity={0.7} />
                    </svg>
                  </Marker>,
                )
              }
              markers.push(
                <Marker key={`${key}-${direction}`} longitude={pos[1]} latitude={pos[0]} anchor={anchor}
                  offset={[xOff, yOff]}
                  style={{ pointerEvents: 'auto' }}
                >
                    <div
                      ref={observeLi}
                      data-li={key}
                      className={`geo-sankey-inline-label ${layout}${active ? ' active' : ''}${faded ? ' faded' : ''}${pinned ? ' pinned' : ''}`}
                      onMouseEnter={() => setHoveredKey(key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => togglePin(key)}
                    >
                      <LiBody flow={f} layout={layout} />
                    </div>
                </Marker>,
              )
            }
            return markers
          })()}
          <MapCredits />
        </MapGL>
        {/* Ferry edit mode: per-node rotation/velocity handles */}
        {editMode && ferrySel.selection?.type === 'node' && (() => {
          const sel = ferrySel.selection
          if (sel.type !== 'node') return null
          const node = ferryGS.graph.nodes.find(n => n.id === sel.id)
          if (!node) return null
          return (
            <NodeOverlay
              key={node.id}
              nodeId={node.id}
              bearing={Math.round(node.bearing ?? 90)}
              pos={node.pos}
              velocity={node.velocity}
              refLat={REF_LAT}
              mapRef={mapRef}
              onBeginDrag={() => ferryGS.pushHistory(ferryGS.graph)}
              onDragTransient={(b, v) => ferryGS.setGraph(g => ({
                ...g,
                nodes: g.nodes.map(n => n.id === node.id ? { ...n, bearing: b, velocity: v } : n),
              }))}
              onResetVelocity={() => ferryMut.updateNode(node.id, { velocity: undefined } as any)}
            />
          )
        })()}
        {/* Ferry edit drawer (sits above the legend panel in LR) */}
        {editMode && (
          <div className="geo-sankey-edit-panel">
            <div className="geo-sankey-edit-header">
              <strong>Edit Ferry</strong>
              <span style={{ display: 'flex', gap: 4 }}>
                <button onClick={ferryGS.undo} disabled={ferryGS.pastLen === 0} title="Undo" style={{ background: 'none', border: 'none', color: ferryGS.pastLen ? '#aaa' : '#555', cursor: ferryGS.pastLen ? 'pointer' : 'default', padding: '0 4px' }}>↶</button>
                <button onClick={ferryGS.redo} disabled={ferryGS.futureLen === 0} title="Redo" style={{ background: 'none', border: 'none', color: ferryGS.futureLen ? '#aaa' : '#555', cursor: ferryGS.futureLen ? 'pointer' : 'default', padding: '0 4px' }}>↷</button>
                <button onClick={ferryIO.copyGraphAsTS} title="Copy graph as TS literal" style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', padding: '0 4px' }}>⧉ TS</button>
                <button onClick={ferryIO.exportSceneJSON} title="Export scene JSON" style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', padding: '0 4px' }}>⇣ JSON</button>
                <button onClick={ferryIO.openPaste} title="Paste scene/graph" style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', padding: '0 4px' }}>📋</button>
                <button onClick={() => { setPinnedKey(null); ferrySel.setSelections([]) }} title="Exit edit mode" style={{ background: 'none', border: 'none', color: '#aaa', cursor: 'pointer', padding: '0 4px' }}>✕</button>
              </span>
            </div>
            <div className="geo-sankey-edit-body">
              {ferrySel.selectedNodes.length === 1 ? (() => {
                const n = ferrySel.selectedNodes[0]
                return (
                  <div style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <div><strong>{n.id}</strong>{n.label ? ` — ${n.label}` : ''}</div>
                    <div>pos: {n.pos[0].toFixed(5)}, {n.pos[1].toFixed(5)}</div>
                    <div>bearing: {Math.round(n.bearing ?? 90)}°</div>
                    {n.velocity != null && <div>velocity: {n.velocity.toFixed(4)}</div>}
                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                      <button onClick={() => ferryMut.deleteNode(n.id)} style={{ fontSize: 11 }}>Delete</button>
                      <button onClick={() => ferrySel.setSelections([])} style={{ fontSize: 11 }}>Deselect</button>
                    </div>
                  </div>
                )
              })() : (
                <div style={{ fontSize: 11, color: '#aaa' }}>
                  Click a node to select. Shift-click to toggle. Drag to move.
                </div>
              )}
            </div>
          </div>
        )}
        {ferryIO.ui}
        {/* Sticky info panel */}
        {!clean && <div className="geo-sankey-panel">
          <div className="geo-sankey-panel-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: '14px' }}>Total: {totalPassengers.toLocaleString()}</strong>
            <span style={{ display: 'flex', gap: '4px' }}>
              <button
                onClick={() => setSortDesc(d => !d)}
                title={sortDesc ? 'Sorted by count' : 'Sorted N→S'}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px', color: '#aaa', fontSize: '14px', lineHeight: 1 }}
              >{sortDesc ? '↓' : '↕'}</button>
              <button
                onClick={() => setInlineLegend(!inlineLegend)}
                title={inlineLegend ? 'Panel legend' : 'Inline legend'}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px', color: '#aaa', fontSize: '13px', lineHeight: 1 }}
              >{inlineLegend ? '☰' : '📍'}</button>
              <button
                onClick={() => setFullscreen(!fullscreen)}
                title={fullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px', color: '#aaa', fontSize: '13px', lineHeight: 1 }}
              >{fullscreen ? '✕' : '⛶'}</button>
            </span>
          </div>
          {!inlineLegend && sortedFlows.map(f => {
            const key = flowKey(f)
            const active = activeKey === key
            const pinned = pinnedKey === key
            const faded = activeKey && !active
            const color = flowColor(f)
            const modeIcon = MODE_ICON[f.mode]
            const agencies = CROSSING_AGENCY[f.crossing] ?? []
            return (
              <div
                key={key}
                className={`geo-sankey-panel-row${active ? ' active' : ''}${faded ? ' faded' : ''}${pinned ? ' pinned' : ''}`}
                onMouseEnter={() => setHoveredKey(key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => togglePin(key)}
              >
                {modeIcon && (
                  <span
                    className="geo-sankey-panel-icon-pill"
                    style={{ backgroundColor: color, borderRadius: 3, padding: '1px 2px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <span
                      className="geo-sankey-panel-icon"
                      style={{
                        backgroundColor: '#fff',
                        maskImage: `url(/icons/${modeIcon}.svg)`,
                        WebkitMaskImage: `url(/icons/${modeIcon}.svg)`,
                      }}
                    />
                  </span>
                )}
                {agencies.length > 1 ? (
                  <span style={{ position: 'relative', width: 32, height: 18, flexShrink: 0 }}>
                    {agencies.map((a, i) => (
                      <img
                        key={a} src={`/icons/${a}.svg`} alt={a}
                        style={{
                          height: 18, position: 'absolute', left: '50%', top: '50%',
                          transform: 'translate(-50%, -50%)',
                          ...(i > 0 ? { filter: 'brightness(0) invert(1)' } : {}),
                        }}
                      />
                    ))}
                  </span>
                ) : agencies.map(a => (
                  <img key={a} src={`/icons/${a}.svg`} alt={a} style={{ height: 18, flexShrink: 0 }} />
                ))}
                <span className="geo-sankey-panel-label">{displayName(f.crossing, f.mode)}</span>
                <span className="geo-sankey-panel-value">
                  {f.passengers.toLocaleString()}
                </span>
              </div>
            )
          })}
        </div>}
      </div>
      {!fullscreen && !clean && <MapResizeHandle height={mapHeight} onResize={setMapHeight} maxHeight={1200} />}
      {!clean && <div className="controls" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', marginTop: '0.5rem' }}>
        <Toggle
          aria-label="Direction"
          options={NJ_DIR_OPTIONS}
          value={direction}
          onChange={v => setDirection(v as Direction)}
        />
        <Toggle
          aria-label="Time of day"
          options={timeToggleOptions(direction)}
          value={timePeriod}
          onChange={v => setTimePeriod(v as TimePeriod)}
        />
        <PlayButton player={player} />
        <select
          value={String(selectedYear)}
          onChange={e => setYear(parseInt(e.target.value))}
          style={{
            background: 'var(--toggle-bg)',
            color: 'var(--toggle-text)',
            border: '1px solid var(--toggle-border)',
            borderRadius: '4px',
            padding: '0.25rem 0.4rem',
            fontSize: '0.85rem',
            cursor: 'pointer',
          }}
        >
          {years.map(y => (
            <option key={y} value={String(y)}>'{String(y).slice(2)}</option>
          ))}
        </select>
        <MapControls
          widthScale={widthScale} setWidthScale={setWidthScale}
          geoScale={geoScale} setGeoScale={setGeoScale}
          hitPad={hitPad} setHitPad={setHitPad}
        />
      </div>}
    </div>
  )
}

export default GeoSankeyInner
