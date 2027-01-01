// Ways to group `/nyc`'s flow map's crossings into arrows (`?fv=`): one arrow per crossing (the map as it was), per
// corridor (crossings that reach Manhattan near each other share an arrow), per sector, or per sector with one open
// to its crossings. Each group's arrow carries its modes side by side, and runs from its outer end (`path[0]`, where
// its label sits) to the CBD's edge.

import type { LatLon } from 'geo-sankey'
import type { NycMode, Sector } from './nyc-types'
import { NYC_MODE_ORDER, SECTOR_LABELS } from './nyc-types'
import type { CrossingFlow } from './nyc-data'
import { type CrossingId, CROSSINGS } from './nyc-crossings'

export type FlowVariant = 'crossings' | 'corridors' | 'sectors' | 'drill'

/** Which side of its arrow's outer end a group's label sits */
export type LabelSide = 'left' | 'right' | 'top' | 'bottom'

export interface FlowGroup {
  id: string
  name: string
  sector: Sector
  /** From the outer end (the label's) to the CBD's edge; reversed for flows leaving the CBD */
  path: LatLon[]
  side: LabelSide
  /** Its label's side on a narrow map, if not `side` (a phone has room above and below, not beside) */
  narrowSide?: LabelSide
}

export const SECTOR_SIDE: Record<Sector, LabelSide> = {
  nj: 'left',
  queens: 'right',
  brooklyn: 'right',
  '60th_street': 'top',
  staten_island: 'left',
  roosevelt_island: 'right',
}

// Manhattan's grid runs ~29° east of north: going north an avenue gains this much longitude per degree of latitude
const GRID_SHEAR = 0.70
/** A path down an avenue, from `north` degrees of latitude above `tip` to it */
const downGrid = (tip: LatLon, north: number): LatLon[] => [
  [tip[0] + north, tip[1] + GRID_SHEAR * north],
  [tip[0] + north / 2, tip[1] + GRID_SHEAR * north / 2],
  tip,
]

/** One arrow per sector, each reaching the CBD's edge on its own side. Roosevelt Island has no flows on this map. */
export const SECTOR_GROUPS: Partial<Record<Sector, FlowGroup>> = {
  nj: { id: 'nj', name: SECTOR_LABELS.nj, sector: 'nj', side: 'left', narrowSide: 'top',
    path: [[40.7470, -74.0480], [40.7475, -74.0280], [40.7495, -74.0075]] },
  '60th_street': { id: '60th_street', name: SECTOR_LABELS['60th_street'], sector: '60th_street', side: 'top',
    path: downGrid([40.7651, -73.9733], 0.024) },
  queens: { id: 'queens', name: SECTOR_LABELS.queens, sector: 'queens', side: 'right', narrowSide: 'bottom',
    path: [[40.7500, -73.9240], [40.7495, -73.9460], [40.7500, -73.9690]] },
  brooklyn: { id: 'brooklyn', name: SECTOR_LABELS.brooklyn, sector: 'brooklyn', side: 'right', narrowSide: 'bottom',
    path: [[40.6870, -73.9700], [40.6975, -73.9865], [40.7085, -74.0005]] },
  staten_island: { id: 'staten_island', name: SECTOR_LABELS.staten_island, sector: 'staten_island', side: 'left', narrowSide: 'bottom',
    path: [[40.6700, -74.0460], [40.6860, -74.0300], [40.7005, -74.0140]] },
}

export type CorridorId =
  | 'nj-lincoln' | 'nj-holland' | 'nj-amtrak' | 'nj-path-up' | 'nj-path-dn' | 'nj-ferry'
  | 'bk-battery' | 'bk-bb' | 'bk-mb' | 'bk-wb' | 'bk-l'
  | 'qn-59' | 'qn-midtown' | 'qn-tubes'
  | '60-west' | '60-east'
  | 'si-ferry'

/** Crossings that reach Manhattan near each other, sharing an arrow. NJ's six stay apart, as on `/`. */
export const CORRIDORS: Record<CorridorId, FlowGroup & { crossings: CrossingId[] }> = {
  'nj-lincoln': { id: 'nj-lincoln', name: 'Lincoln Tunnel', sector: 'nj', side: 'left', crossings: ['nj-lincoln'],
    path: [[40.7700, -74.0350], [40.7650, -74.0200], [40.7612, -74.0040]] },
  'nj-amtrak': { id: 'nj-amtrak', name: 'NEC / Penn Station', sector: 'nj', side: 'left', crossings: ['nj-amtrak'],
    path: [[40.7575, -74.0380], [40.7555, -74.0220], [40.7540, -74.0075]] },
  'nj-ferry': { id: 'nj-ferry', name: 'Hudson ferries', sector: 'nj', side: 'left', crossings: ['nj-ferry'],
    path: [[40.7470, -74.0360], [40.7465, -74.0230], [40.7470, -74.0090]] },
  'nj-path-up': { id: 'nj-path-up', name: 'Uptown PATH', sector: 'nj', side: 'left', crossings: ['nj-path-up'],
    path: [[40.7365, -74.0380], [40.7350, -74.0230], [40.7340, -74.0100]] },
  'nj-holland': { id: 'nj-holland', name: 'Holland Tunnel', sector: 'nj', side: 'left', crossings: ['nj-holland'],
    path: [[40.7275, -74.0400], [40.7265, -74.0250], [40.7255, -74.0110]] },
  'nj-path-dn': { id: 'nj-path-dn', name: 'Downtown PATH', sector: 'nj', side: 'left', crossings: ['nj-path-dn'],
    path: [[40.7150, -74.0420], [40.7140, -74.0270], [40.7125, -74.0140]] },

  'qn-59': { id: 'qn-59', name: 'Queensboro Br & tubes', sector: 'queens', side: 'right',
    crossings: ['qn-queensboro', 'qn-60', 'qn-63'],
    path: [[40.7560, -73.9280], [40.7562, -73.9460], [40.7562, -73.9640]] },
  'qn-midtown': { id: 'qn-midtown', name: 'Midtown Tunnel & tubes', sector: 'queens', side: 'right',
    crossings: ['qn-qmt', 'qn-53', 'qn-steinway'],
    path: [[40.7495, -73.9260], [40.7495, -73.9470], [40.7500, -73.9690]] },
  'qn-tubes': { id: 'qn-tubes', name: 'East River Tunnels', sector: 'queens', side: 'right',
    crossings: ['qn-lirr', 'qn-amtrak'],
    path: [[40.7410, -73.9290], [40.7420, -73.9500], [40.7430, -73.9725]] },

  'bk-l': { id: 'bk-l', name: 'Canarsie Tunnel', sector: 'brooklyn', side: 'right', crossings: ['bk-canarsie'],
    path: [[40.7180, -73.9520], [40.7235, -73.9650], [40.7285, -73.9750]] },
  'bk-wb': { id: 'bk-wb', name: 'Williamsburg Br', sector: 'brooklyn', side: 'right', crossings: ['bk-wb'],
    path: [[40.7110, -73.9560], [40.7140, -73.9680], [40.7165, -73.9800]] },
  'bk-mb': { id: 'bk-mb', name: 'Manhattan Br & Rutgers', sector: 'brooklyn', side: 'right',
    crossings: ['bk-mb', 'bk-mb-bd', 'bk-mb-nq', 'bk-rutgers'],
    path: [[40.6985, -73.9760], [40.7060, -73.9860], [40.7130, -73.9940]] },
  'bk-bb': { id: 'bk-bb', name: 'Brooklyn Br & tubes', sector: 'brooklyn', side: 'right',
    crossings: ['bk-bb', 'bk-cranberry', 'bk-clark'],
    path: [[40.6930, -73.9820], [40.7000, -73.9930], [40.7075, -74.0020]] },
  'bk-battery': { id: 'bk-battery', name: 'Battery Tunnel & tubes', sector: 'brooklyn', side: 'right',
    crossings: ['bk-battery', 'bk-joralemon', 'bk-montague'],
    path: [[40.6860, -73.9930], [40.6945, -74.0040], [40.7030, -74.0115]] },

  '60-west': { id: '60-west', name: 'West Side', sector: '60th_street', side: 'top',
    crossings: [
      '60-wsh', '60-westend', '60-amst', '60-cols', '60-cpw', '60-bway',
      '60-sub-7av', '60-sub-7av-loc', '60-sub-7av-exp', '60-sub-8av', '60-sub-8av-loc', '60-sub-8av-exp', '60-sub-bway-loc',
    ],
    path: downGrid([40.7700, -73.9850], 0.020) },
  '60-east': { id: '60-east', name: 'East Side', sector: '60th_street', side: 'top',
    crossings: [
      '60-5av', '60-mad', '60-park', '60-lex', '60-3av', '60-2av', '60-1av', '60-york', '60-fdr',
      '60-sub-lex', '60-sub-lex-loc', '60-sub-lex-exp',
      '60-mnr-hudson', '60-mnr-harlem', '60-mnr-newhaven', '60-mnr-empire',
    ],
    path: downGrid([40.7628, -73.9660], 0.020) },

  'si-ferry': { id: 'si-ferry', name: 'Staten Island Ferry', sector: 'staten_island', side: 'left', crossings: ['si-ferry'],
    path: [[40.6700, -74.0460], [40.6860, -74.0300], [40.7005, -74.0140]] },
}

const CROSSING_CORRIDOR = new Map<CrossingId, CorridorId>(
  Object.values(CORRIDORS).flatMap(c => c.crossings.map(x => [x, c.id as CorridorId] as const)),
)

export function corridorOf(cid: CrossingId): FlowGroup | undefined {
  const id = CROSSING_CORRIDOR.get(cid)
  return id && CORRIDORS[id]
}

export function sectorOf(cid: CrossingId): FlowGroup | undefined {
  return SECTOR_GROUPS[CROSSINGS[cid].sector]
}

/** A crossing as its own group, on its own path */
export function crossingOf(cid: CrossingId): FlowGroup {
  const c = CROSSINGS[cid]
  return { id: cid, name: c.name, sector: c.sector, path: c.path, side: SECTOR_SIDE[c.sector] }
}

/** A group's people by one mode, and the crossings they came through */
export interface GroupFlow {
  group: FlowGroup
  mode: NycMode
  persons: number
  crossings: { id: CrossingId; persons: number }[]
}

/** Sum crossing flows into their groups' (group, mode) flows, in mode order within each group. Flows `groupOf` puts
 *  in no group are left out. */
export function groupFlows(flows: CrossingFlow[], groupOf: (cid: CrossingId) => FlowGroup | undefined): GroupFlow[] {
  const acc = new Map<string, GroupFlow>()
  for (const f of flows) {
    const group = groupOf(f.crossingId)
    if (!group) continue
    const k = `${group.id}|${f.mode}`
    let g = acc.get(k)
    if (!g) acc.set(k, g = { group, mode: f.mode, persons: 0, crossings: [] })
    g.persons += f.persons
    g.crossings.push({ id: f.crossingId, persons: f.persons })
  }
  const out = [...acc.values()]
  for (const g of out) g.crossings.sort((a, b) => b.persons - a.persons)
  return out.sort((a, b) => NYC_MODE_ORDER.indexOf(a.mode) - NYC_MODE_ORDER.indexOf(b.mode))
}

export interface MapView { lat: number; lng: number; zoom: number }

const { atan, exp, log, log2, min, PI, tan } = Math
const TILE = 512
const mercY = (lat: number) => log(tan(PI / 4 + lat * PI / 360))
const unMercY = (y: number) => (2 * atan(exp(y)) - PI / 2) * 180 / PI

export interface Pad { left: number; right: number; top: number; bottom: number }

/** `points`' box, and its width and height as fractions of the Mercator world */
function extent(points: LatLon[]) {
  let s = Infinity, n = -Infinity, w = Infinity, e = -Infinity
  for (const [lat, lon] of points) {
    s = min(s, lat); n = Math.max(n, lat); w = min(w, lon); e = Math.max(e, lon)
  }
  return { s, n, w, e, dx: (e - w) / 360, dy: (mercY(n) - mercY(s)) / (2 * PI) }
}

/**
 * The view that fits `points` into a `W`×`H` map with `pad` px kept clear on each side (for labels), centered in the
 * room left between the pads, at no more than `maxZoom`.
 */
export function fitView(points: LatLon[], W: number, H: number, pad: Pad, maxZoom = 14): MapView {
  const { s, n, w, e, dx, dy } = extent(points)
  const availW = Math.max(40, W - pad.left - pad.right)
  const availH = Math.max(40, H - pad.top - pad.bottom)
  const zoom = min(maxZoom, log2(availW / (TILE * dx)), log2(availH / (TILE * dy)))
  const scale = TILE * 2 ** zoom
  // The box's center, moved so it sits mid-way between the pads rather than mid-map
  const cx = (w + e) / 2 - ((pad.left - pad.right) / 2) / scale * 360
  const cy = (mercY(n) + mercY(s)) / 2 + ((pad.top - pad.bottom) / 2) / scale * 2 * PI
  return { lat: unMercY(cy), lng: cx, zoom }
}

/** The height a `W`-wide map needs to show `points` as wide as its pads allow (at no more than `maxZoom`), pads
 *  included */
export function fitHeight(points: LatLon[], W: number, pad: Pad, maxZoom = 14): number {
  const { dx, dy } = extent(points)
  const zoom = min(maxZoom, log2(Math.max(40, W - pad.left - pad.right) / (TILE * dx)))
  return dy * TILE * 2 ** zoom + pad.top + pad.bottom
}
