/** Shape of `og-data.json` (written by `scripts/og-data.ts`). */
export interface OgSeries {
  label: string
  color: string
  /** Passengers per year, aligned with `OgData.years`. */
  values: number[]
}

/** Series over a chart's x values (years, or hours). */
export interface OgChart {
  x: number[]
  series: OgSeries[]
}

/** Page cards keyed by `${direction}|${timePeriod}`, then granularity; `/nyc` section cards (`?p=`) by their plots'
 *  params. */
export interface OgData {
  years: number[]
  index: Record<string, { crossing: OgSeries[]; mode: OgSeries[] }>
  nyc: Record<string, { mode: OgSeries[]; sector: OgSeries[] }>
  /** `?p=h`: persons per hour, by `${direction}|${breakdown}|${year}` */
  hourly: Record<string, OgChart>
  hourlyYears: number[]
  /** `?p=d`: daily persons by mode, per year, by direction */
  modeShare: Record<string, OgChart>
  /** `?p=s`: motor vehicles by sector, per year, by `${direction}|${timePeriod}` */
  sectors: Record<string, OgChart>
}
