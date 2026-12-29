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

import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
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
import { type AppendixIIIRecord, NYC_MODE_ORDER, type NycMode, type Sector } from '../lib/nyc-types'
import { type AppendixIIIDetailRecord, type CrossingFlow, buildCrossingFlows, mergeSubwayFlows } from '../lib/nyc-data'
import { type CrossingId, CROSSINGS, SIXTIETH_WEST, SIXTIETH_EAST } from '../lib/nyc-crossings'
import { DEFAULT_SCHEME } from '../lib/colors'
import Toggle, { type ToggleOption } from './Toggle'
import { CBD_DIR_OPTIONS, timeToggleOptions } from '../lib/control-options'
import { MergedIcon, SplitIcon } from './control-icons'
import MapControls, {
  ARROW_WING, ARROW_LEN,
  useMapWidthScale, useMapGeoScale, useMapView, useSettleView,
} from './MapControls'
import { CrossingIcon, SKIP_LABEL_CROSSINGS } from './nyc-crossing-icons'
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

export default function NycFlowMap({ vehicles, buses, detail, appendixIii }: Props) {
  const [direction, setDirection] = useUrlState('d', dirParam, { describe: NYC_PARAMS.d })
  const [timePeriod, setTimePeriod] = useUrlState('t', timeParam, { describe: NYC_PARAMS.t })
  const [subwayGrouping, setSubwayGrouping] = useUrlState('sub', subwayParam, { describe: NYC_PARAMS.sub })
  const [widthScale, setWidthScale] = useMapWidthScale()
  const [geoScale, setGeoScale] = useMapGeoScale()

  const mapRef = useRef<MapRef>(null)
  const [mapView, setMapView] = useMapView(defaultView)
  const settleView = useSettleView()
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  // The hover box's place, beside the pointer
  const [hoverBox, setHoverBox] = useState<CSSProperties | null>(null)
  const [mapHeight, setMapHeight] = useMapHeight(NYC_FLOW_MAP_HEIGHT_KEY, defaultMapHeight)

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

  const maxPersons = useMemo(() => {
    let m = 0
    for (const f of activeFlows) m = Math.max(m, f.persons)
    return m
  }, [activeFlows])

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

  // Build polygon GeoJSON. Group by crossing → stack co-located modes side-by-side.
  const geojson = useMemo(() => {
    const features: GeoJSON.Feature[] = []
    const zoom = mapView.zoom

    // Group flows by crossing.
    const byCrossing = new Map<CrossingId, CrossingFlow[]>()
    for (const f of activeFlows) {
      const arr = byCrossing.get(f.crossingId) ?? []
      arr.push(f)
      byCrossing.set(f.crossingId, arr)
    }

    for (const [cid, group] of byCrossing) {
      const cdef = CROSSINGS[cid]
      if (!cdef) continue
      // Order modes consistently within each crossing.
      group.sort((a, b) => NYC_MODE_ORDER.indexOf(a.mode) - NYC_MODE_ORDER.indexOf(b.mode))
      // No hard floor — small flows render thin (down to ~0.4 px) so the
      // bus/auto width ratio reflects actual person counts within a crossing.
      const widths = group.map(f => Math.max(0.4, (f.persons / maxPersons) * MAX_RIBBON_PX * widthScale))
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
        let path: LatLon[] = cdef.path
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
        const key = `${cid}|${f.mode}`
        features.push({
          type: 'Feature',
          properties: {
            color: MODE_COLORS[f.mode],
            width: widthPx,
            key,
            crossingId: cid,
            mode: f.mode,
            sector: cdef.sector,
            persons: f.persons,
          },
          geometry: { type: 'Polygon', coordinates: [ring.map(([lon, lat]) => [lon, lat])] },
        })
      })
    }
    features.sort((a, b) => (b.properties?.width ?? 0) - (a.properties?.width ?? 0))
    return { type: 'FeatureCollection' as const, features }
  }, [activeFlows, maxPersons, mapView.zoom, direction, widthScale, geoScale])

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
  const totalPersons = activeFlows.reduce((s, f) => s + f.persons, 0)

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
          onMove={e => setMapView({ lat: e.viewState.latitude, lng: e.viewState.longitude, zoom: e.viewState.zoom })}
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
          {crossingLabels.map(s => {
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
        {hoveredKey && (() => {
          const [cid, mode] = hoveredKey.split('|') as [CrossingId, NycMode]
          const f = activeFlows.find(x => x.crossingId === cid && x.mode === mode)
          if (!f) return null
          const cdef = CROSSINGS[cid]
          return (
            <div style={{
              ...(hoverBox ?? { top: 10, left: 10 }),
              position: 'absolute', padding: '6px 10px', zIndex: 3, whiteSpace: 'nowrap',
              background: 'rgba(0,0,0,0.85)', color: '#eee', borderRadius: 4, fontSize: 13,
              pointerEvents: 'none',
            }}>
              <strong>{cdef?.name ?? cid} · {f.mode}</strong>: {Math.round(f.persons).toLocaleString()} persons
            </div>
          )
        })()}
      </div>
      <MapResizeHandle height={mapHeight} onResize={setMapHeight} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center', alignItems: 'center', marginTop: 8 }}>
        <Toggle aria-label="Direction" options={CBD_DIR_OPTIONS} value={direction} onChange={setDirection} />
        <Toggle aria-label="Time of day" options={timeToggleOptions(direction)} value={timePeriod} onChange={setTimePeriod} />
        <Toggle aria-label="Subway lines" options={SUBWAY_OPTIONS} value={subwayGrouping} onChange={setSubwayGrouping} />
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
                background: MODE_COLORS[m], marginRight: 4, verticalAlign: 'middle',
              }} />
              {m}
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}
