import { codeParam } from 'use-prms/core'
import type { Direction, TimePeriod } from './types'

/** `?t=1h|3h|1d`; absent: the peak hour. */
export const timeParam = codeParam<TimePeriod>('peak_1hr', [['peak_1hr', '1h'], ['peak_period', '3h'], ['24hr', '1d']])

/** The clock window a period covers: NYMTC's AM peaks for people entering the CBD, PM peaks for people leaving. */
export function timeWindow(t: TimePeriod, direction: Direction): string {
  if (t === '24hr') return '24hr'
  if (t === 'peak_1hr') return direction === 'entering' ? '8-9am' : '5-6pm'
  return direction === 'entering' ? '7-10am' : '4-7pm'
}

/** The 1hr / 3hr / day toggle; each button's tooltip gives its window. */
export function timeOptions(direction: Direction): { value: TimePeriod, label: string, tooltip: string }[] {
  return [
    { value: 'peak_1hr', label: '1hr', tooltip: `Peak hour: ${timeWindow('peak_1hr', direction)}` },
    { value: 'peak_period', label: '3hr', tooltip: `Peak period: ${timeWindow('peak_period', direction)}` },
    { value: '24hr', label: 'day', tooltip: 'All 24 hours' },
  ]
}
