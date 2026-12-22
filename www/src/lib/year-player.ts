/** Playing through the years: one year control at a time runs the timer, page-wide. A page's year controls share
 *  `?y=`, so they share playback too (each shows ⏸ while any plays, and pausing any stops it). */
import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { useActions } from 'use-kbd'

/** How long each year shows while playing. */
export const YEAR_STEP_MS = 900

/** The `useId` of the control whose timer is running, or null. */
let owner: string | null = null
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function setOwner(id: string | null) {
  owner = id
  listeners.forEach(l => l())
}

export interface YearPlayer {
  playing: boolean
  toggle: () => void
}

/** Play / pause stepping through `years` (sorted), one per `YEAR_STEP_MS`, looping. With `keys`, also binds `y`
 *  (play / pause) and `[` / `]` (previous / next year); one control per page should. */
export function useYearPlayer(
  years: number[],
  year: number,
  setYear: (y: number) => void,
  { keys = false }: { keys?: boolean } = {},
): YearPlayer {
  const id = useId()
  const current = useSyncExternalStore(subscribe, () => owner)
  const latest = useRef({ years, year, setYear })
  useEffect(() => { latest.current = { years, year, setYear } })

  /** Move to `years[index]` (wrapping), noting it so a second step before the re-render goes on from there. */
  const go = (index: number) => {
    const { years, setYear } = latest.current
    const y = years[(index + years.length) % years.length]
    latest.current.year = y
    setYear(y)
  }

  useEffect(() => {
    if (current !== id) return
    const timer = setInterval(() => {
      const { years, year } = latest.current
      go(years.indexOf(year) + 1)
    }, YEAR_STEP_MS)
    return () => clearInterval(timer)
  }, [current, id])
  // A control that unmounts while playing stops playback.
  useEffect(() => () => { if (owner === id) setOwner(null) }, [id])

  const toggle = () => {
    if (owner !== null) {
      setOwner(null)
      return
    }
    // From the last year, start over.
    if (latest.current.year === years[years.length - 1]) go(0)
    setOwner(id)
  }
  const step = (by: number) => {
    const { years, year } = latest.current
    const i = years.indexOf(year) + by
    if (i >= 0 && i < years.length) go(i)
  }
  useActions(keys ? {
    'year:play': { label: 'Play / pause the years', group: 'Year', keywords: ['animate'], defaultBindings: ['y'], handler: toggle },
    'year:prev': { label: 'Previous year', group: 'Year', defaultBindings: ['['], handler: () => step(-1) },
    'year:next': { label: 'Next year', group: 'Year', defaultBindings: [']'], handler: () => step(1) },
  } : {})

  return { playing: current !== null, toggle }
}
