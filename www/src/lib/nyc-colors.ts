// `/nyc` series colors + stacking order, shared by `NycBubbleChart` and the
// OG-image data build (`scripts/og-data.ts`).
import { DEFAULT_SCHEME } from './colors'
import type { NycMode, Sector } from './nyc-types'

export const MODE_COLORS: Record<NycMode, string> = {
  Auto: DEFAULT_SCHEME.mode.Autos,
  Bus: DEFAULT_SCHEME.mode.Bus,
  Subway: DEFAULT_SCHEME.mode.PATH,
  Rail: DEFAULT_SCHEME.mode.Rail,
  Ferry: DEFAULT_SCHEME.mode.Ferries,
}
/** Every chart's sector colors (one per sector, site-wide). The four big sectors clear the data-viz palette checks
 *  against every pair, in both themes: ΔE (OKLab ×100) ≥ 9.2 under protan/deutan simulation and ≥ 15.2 with normal
 *  vision. Staten Island is a deliberate gray; Roosevelt Island's green clears its stack neighbor, but sits 3.6 from
 *  New Jersey's orange under red-green colorblindness, so the bubble chart tells those two apart by size. */
export const SECTOR_COLORS: Record<Sector, string> = {
  '60th_street': '#338ced',
  queens: '#6a4ce2',
  brooklyn: '#00b894',
  nj: '#f47230',
  staten_island: '#8c8c8c',
  roosevelt_island: '#008a17',
}

export const SECTOR_ORDER: Sector[] = ['60th_street', 'queens', 'brooklyn', 'nj', 'staten_island', 'roosevelt_island']
