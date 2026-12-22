import { type Param, useUrlState } from 'use-prms'
import { NYC_PARAMS } from './param-docs'

/** `?y=` (as on `/`'s map): the year every chart on the page without a time axis shows; absent, each chart's latest. */
const yearParam: Param<number | null> = {
  encode: y => y === null ? undefined : String(y),
  decode: s => {
    const y = s ? parseInt(s, 10) : NaN
    return isNaN(y) ? null : y
  },
}

/** The page's year (`?y=`), snapped to the nearest of `years` (sorted) a chart has data for. Every hook on the page
 *  reads and writes the same param, so moving one chart's slider moves them all. */
export function usePageYear(years: number[]): [number, (y: number) => void] {
  const [requested, setYear] = useUrlState('y', yearParam, { describe: NYC_PARAMS.y })
  const latest = years[years.length - 1]
  const year = requested === null
    ? latest
    : years.reduce((best, y) => Math.abs(y - requested) < Math.abs(best - requested) ? y : best, latest)
  return [year, y => setYear(y === latest ? null : y)]
}
