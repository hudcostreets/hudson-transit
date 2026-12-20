/** Toggle options several charts share, each with a text label and an icon (see `useControlStyle`). */
import { createElement as h } from 'react'
import type { ToggleOption } from '../components/Toggle'
import { CarIcon, ClockIcon, EnterIcon, LeaveIcon, ModeIcon, SectorIcon } from '../components/control-icons'
import { timeOptions } from './time-period'
import type { Direction, TimePeriod } from './types'

/** Entering / leaving; `labels` for e.g. "NJ→NY". */
export function dirOptions(
  tooltips: Record<Direction, string>,
  labels: Record<Direction, string> = { entering: 'Entering', leaving: 'Leaving' },
): ToggleOption<Direction>[] {
  return [
    { value: 'entering', label: labels.entering, icon: h(EnterIcon), tooltip: tooltips.entering },
    { value: 'leaving', label: labels.leaving, icon: h(LeaveIcon), tooltip: tooltips.leaving },
  ]
}

export const CBD_DIR_OPTIONS = dirOptions({ entering: 'Entering the CBD', leaving: 'Leaving the CBD' })

/** NJ → NY is entering Manhattan, NY → NJ leaving. */
export const NJ_DIR_OPTIONS = dirOptions(
  { entering: 'NJ → NY (entering Manhattan)', leaving: 'NY → NJ (leaving Manhattan)' },
  { entering: 'NJ→NY', leaving: 'NY→NJ' },
)

export const MODE_OPTION = { label: 'By mode', icon: h(ModeIcon) }
export const SECTOR_OPTION = { label: 'By sector', icon: h(SectorIcon) }
export const VEHICLES_OPTION = { label: 'Vehicles', icon: h(CarIcon) }

/** Each period's clock hours (12h), as the window `timeWindow` names. */
const HOURS: Record<Direction, Record<TimePeriod, [number, number]>> = {
  entering: { peak_1hr: [8, 9], peak_period: [7, 10], '24hr': [0, 24] },
  leaving: { peak_1hr: [17, 18], peak_period: [16, 19], '24hr': [0, 24] },
}

/** `timeOptions`, each with a clock showing its hours. */
export function timeToggleOptions(direction: Direction): ToggleOption<TimePeriod>[] {
  return timeOptions(direction).map(o => {
    const [from, to] = HOURS[direction][o.value]
    return { ...o, icon: h(ClockIcon, { from, to }) }
  })
}
