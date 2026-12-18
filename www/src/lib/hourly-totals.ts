import type { HourlyRecord } from './hourly-types'

export type Direction = 'entering' | 'leaving'

/** Each direction's rush: the 3-hour peak period and the peak hour within it (start hours). */
export const PEAKS: Record<Direction, { period: [number, number], hour: number, periodLabel: string, hourLabel: string }> = {
  entering: { period: [7, 10], hour: 8, periodLabel: '7–10 AM', hourLabel: '8–9 AM' },
  leaving: { period: [16, 19], hour: 17, periodLabel: '4–7 PM', hourLabel: '5–6 PM' },
}

export interface DayTotals {
  year: number
  day: number
  peak_period: number
  peak_hour: number
}

/** All-day, peak-period and peak-hour persons crossing the cordon in one direction, per year, from
 *  the hourly totals (Table 21A). */
export function hourlyTotals(data: HourlyRecord[], direction: Direction): DayTotals[] {
  const { period: [from, to], hour } = PEAKS[direction]
  const byYear = new Map<number, DayTotals>()
  for (const r of data) {
    if (r.category !== 'total_persons' || r.key !== 'all' || r.direction !== direction) continue
    const t = byYear.get(r.year) ?? { year: r.year, day: 0, peak_period: 0, peak_hour: 0 }
    t.day += r.persons
    if (r.hour >= from && r.hour < to) t.peak_period += r.persons
    if (r.hour === hour) t.peak_hour += r.persons
    byYear.set(r.year, t)
  }
  return [...byYear.values()].sort((a, b) => a.year - b.year)
}
