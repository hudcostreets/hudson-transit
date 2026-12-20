/** `/nyc`'s stacked charts' series (hourly, daily by mode, vehicles by sector) and URL codecs. React-free: the charts,
 *  the OG data script (`scripts/og-data.ts`) and the Worker's cards share them, so a card draws what its plot does. */
import { codeParam } from 'use-prms/core'
import type { HourlyRecord } from './hourly-types'
import { MODE_COLORS, MODE_ORDER } from './mode-share-colors'
import type { CrossingRecord, Direction, TimePeriod } from './types'
import type { PlotSeries } from 'pltly/plotly'

/** Entering / leaving the CBD: `?<key>=l` for leaving. */
export const cbdDirParam = codeParam<Direction>('entering', [['entering', 'e'], ['leaving', 'l']])

export type Breakdown = 'mode' | 'sector'
/** By mode / by sector: `?<key>=s` for sector. */
export const breakdownParam = codeParam<Breakdown>('mode', [['mode', 'm'], ['sector', 's']])

/** `hourly.json`'s sectors. */
export const HOURLY_SECTOR_ORDER = ['60th_street', 'brooklyn', 'queens', 'nj', 'staten_island', 'roosevelt_island']
export const SECTOR_COLORS: Record<string, string> = {
  '60th_street': '#e8a838',
  brooklyn: '#e05555',
  queens: '#7b68ee',
  nj: '#2daa6e',
  staten_island: '#0099c6',
  roosevelt_island: '#990099',
}
export const SECTOR_LABELS: Record<string, string> = {
  '60th_street': '60th Street',
  brooklyn: 'Brooklyn',
  queens: 'Queens',
  nj: 'New Jersey',
  staten_island: 'Staten Island',
  roosevelt_island: 'Roosevelt Island',
}
/** `vehicles.json`'s sectors. */
export const VEHICLE_SECTORS = ['60th_street', 'brooklyn', 'queens', 'nj'] as const

export const HOURS = Array.from({ length: 24 }, (_, h) => h)
/** Hour names ("8am"), for hover labels and x categories; tick labels are shorter (`hourTicks`). */
export const HOUR_NAMES = HOURS.map(h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`)

/** The years `hourly.json` covers. */
export function hourlyYears(data: HourlyRecord[]): number[] {
  return [...new Set(data.filter(r => r.category === 'mode').map(r => r.year))].sort((a, b) => a - b)
}

/** Persons crossing into (or out of) the CBD in each hour of `year`, by mode or sector. */
export function hourlySeries(data: HourlyRecord[], direction: Direction, breakdown: Breakdown, year: number): PlotSeries[] {
  const filtered = data.filter(r => r.category === breakdown && r.direction === direction && r.year === year)
  const keys = breakdown === 'mode' ? MODE_ORDER : HOURLY_SECTOR_ORDER
  return keys.map(key => {
    const byHour = new Map(filtered.filter(r => r.key === key).map(r => [r.hour, r.persons]))
    return {
      name: breakdown === 'mode' ? key : SECTOR_LABELS[key] ?? key,
      color: breakdown === 'mode' ? MODE_COLORS[key] : SECTOR_COLORS[key],
      values: HOURS.map(h => byHour.get(h) ?? 0),
    }
  }).filter(s => s.values.some(v => v > 0))
}

/** Each mode's daily total (its 24 hours summed), per year. */
export function modeShareSeries(data: HourlyRecord[], direction: Direction): { years: number[], series: PlotSeries[] } {
  const filtered = data.filter(r => r.category === 'mode' && r.direction === direction)
  const years = [...new Set(filtered.map(r => r.year))].sort((a, b) => a - b)
  const series = MODE_ORDER.map(m => ({
    name: m,
    color: MODE_COLORS[m],
    values: years.map(y => filtered.filter(r => r.key === m && r.year === y).reduce((sum, r) => sum + r.persons, 0)),
  }))
  return { years, series }
}

/** Motor vehicles crossing into (or out of) the CBD by sector, per year. */
export function sectorSeries(data: CrossingRecord[], direction: Direction, timePeriod: TimePeriod): { years: number[], series: PlotSeries[] } {
  const filtered = data.filter(r => r.direction === direction && r.time_period === timePeriod)
  const years = [...new Set(filtered.map(r => r.year))].sort((a, b) => a - b)
  const series = VEHICLE_SECTORS.map(sector => ({
    name: SECTOR_LABELS[sector],
    color: SECTOR_COLORS[sector],
    values: years.map(y => filtered
      .filter(r => r.sector === sector && r.year === y)
      .reduce((sum, r) => sum + r.passengers, 0)),
  }))
  return { years, series }
}
