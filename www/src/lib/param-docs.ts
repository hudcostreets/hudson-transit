/** Copy for the URL params, which use-prms reports to its reflection registry (use-kbd lists them in the omnibar's
 *  "URL parameters"). Each hook passes its entry as `describe`, so a page lists only the params it mounts. `values`
 *  labels the short codes a param writes; a param left at its default isn't in the URL. */
import type { ParamDescribe } from 'use-prms/core'

const TIME_VALUES = { '1h': 'Peak hour', '3h': 'Peak period (3 hours)', '1d': 'All 24 hours' }

/** `/`: the NJ → NY crossings map and chart. */
export const INDEX_PARAMS = {
  d: { label: 'Direction', description: 'Which way across the Hudson', values: { njny: 'NJ → NY', nynj: 'NY → NJ' } },
  t: { label: 'Time period', description: 'The peak hour, the 3-hour peak period, or the whole day', values: TIME_VALUES },
  y: { label: 'Year', description: 'The year the map shows (default: the latest)' },
  v: { label: 'Chart view', values: { b: 'Bubbles', n: 'Grouped bars', p: 'Stacked %', c: 'Recovery vs. 2019' } },
  g: { label: 'Chart: group by', values: { c: 'Crossing', m: 'Mode' } },
  A: { label: 'Chart annotations', description: 'Present (empty) when annotations are hidden' },
  s: { label: 'Chart colors', values: { s: 'Semantic', t: 'Tyler', p: 'Plotly' } },
  il: { label: 'Map legend', description: 'Present (`0`) when the map\'s inline legend is hidden' },
  lb: { label: 'Map labels', description: 'How the map\'s labels lay out (default: one row, without logos on a narrow map)', values: { r: 'One row, with logos', b: 'One row, no logos', 2: 'Two rows' } },
  fs: { label: 'Map fullscreen', values: { 1: 'Fullscreen' } },
} satisfies Record<string, ParamDescribe>

/** The flow maps' view and tuning (`/` and `/nyc`). */
export const MAP_PARAMS = {
  ll: { label: 'Map view', description: 'Center and zoom, as `lat_lng_zoom`' },
  ws: { label: 'Map: ribbon width', description: 'Multiplier on flow ribbon widths' },
  gs: { label: 'Map: geometry scale', description: 'Multiplier on ribbon offsets and arrowheads' },
  hp: { label: 'Map: hover padding', description: 'Pixels around a ribbon that still count as hovering it' },
} satisfies Record<string, ParamDescribe>

const CBD_DIR = { e: 'Entering the CBD', l: 'Leaving the CBD' }

/** Stacked / grouped / lines, # / %, value labels and legend clicks: pltly's shared plot controls, per chart. */
function plotParams(chart: string) {
  return {
    mode: { label: `${chart}: plot type`, values: { s: 'Stacked bars', g: 'Grouped bars', l: 'Lines' } },
    value: { label: `${chart}: counts or %`, values: { n: 'Counts', p: 'Percent' } },
    labels: { label: `${chart}: value labels`, values: { 0: 'None', i: 'Inside bars', o: 'Above bars' } },
    legend: { label: `${chart}: legend clicks`, values: { s: 'Solo the clicked item', h: 'Highlight the clicked item' } },
  } satisfies Record<string, ParamDescribe>
}

/** `/nyc`: the Manhattan CBD's maps and charts. */
export const NYC_PARAMS = {
  y: { label: 'Year', description: 'The year the maps and single-year charts show (default: the latest)' },
  d: { label: 'Maps: direction', values: { njny: 'Entering the CBD', nynj: 'Leaving the CBD' } },
  t: { label: 'Maps: time period', description: 'The peak hour, the 3-hour peak period, or the whole day', values: TIME_VALUES },
  g: { label: 'Bubble chart: group by', values: { m: 'Mode', s: 'Sector' } },
  sub: { label: 'Flow map: subway lines', values: { m: 'Express and local merged', s: 'Express and local split' } },
  fv: {
    label: 'Flow map: arrows',
    values: { x: 'One per crossing', c: 'One per corridor', s: 'One per sector', d: 'Sectors, each opening to its crossings' },
  },
  sec: {
    label: 'Flow map: sector opened',
    values: { a: 'None (all sectors)', nj: 'New Jersey', 60: '60th Street', qn: 'Queens', bk: 'Brooklyn', si: 'Staten Island' },
  },
  hourly: {
    ...plotParams('Hourly'),
    dir: { label: 'Hourly: direction', values: CBD_DIR },
    breakdown: { label: 'Hourly: breakdown', values: { m: 'By mode', s: 'By sector' } },
  },
  daily: { ...plotParams('Daily by mode'), dir: { label: 'Daily by mode: direction', values: CBD_DIR } },
  sectors: {
    ...plotParams('Vehicles by sector'),
    dir: { label: 'Vehicles by sector: direction', values: CBD_DIR },
    time: { label: 'Vehicles by sector: time period', values: TIME_VALUES },
  },
  peak: plotParams('Peak accumulation'),
}

/** `/history`. */
export const HISTORY_PARAMS = {
  by: { label: 'History: series', values: { m: 'People, by mode', s: 'People, by sector', v: 'Motor vehicles, by sector' } },
  u: plotParams('History').value,
  legend: plotParams('History').legend,
  gv: { label: 'History: gap shading', description: 'How visible the years between surveys are, 0–1 (default 0.2)' },
  jd: { label: 'Jobs: direction', values: { e: 'People entering', l: 'People leaving' } },
  jl: plotParams('Jobs').legend,
  cg: { label: 'Room per rider: color by', values: { s: 'Sector', m: 'Mode' } },
  cs: {
    label: 'Room per rider: sectors',
    description: 'One letter per sector shown: j New Jersey, 6 North of 60th St, b Brooklyn, q Queens, s Staten Island, r Roosevelt Island (default: the first four)',
  },
  cm: {
    label: 'Room per rider: modes',
    description: 'One letter per mode shown: s Subway & PATH, r Rail, b Bus, f Ferry, t Tram (default: all)',
  },
  cl: plotParams('Room per rider').legend,
  cb: { label: 'Room per rider: 2020', values: { b: 'Above an axis break', c: 'Clipped' } },
  cy: { label: 'Room per rider: y-axis', values: { f: 'Fit to the data', 0: 'From 0' } },
  ob: { label: 'Leaving in the morning: breakdown', values: { m: 'By mode', s: 'By sector' } },
  om: plotParams('Leaving in the morning').mode,
  ov: plotParams('Leaving in the morning').value,
  on: plotParams('Leaving in the morning').labels,
  ol: plotParams('Leaving in the morning').legend,
} satisfies Record<string, ParamDescribe>

/** Every page: the color theme. */
export const THEME_PARAM: ParamDescribe = { label: 'Theme', values: { d: 'Dark', l: 'Light', s: 'System' } }
