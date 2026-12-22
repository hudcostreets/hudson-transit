// Appendix I ("time series tables") records, from `extract.py`.
import type { Sector } from './nyc-types'

/** Table 1A: people entering the Hub on a fall business day, by mode or by sector, and motor
 *  vehicles entering by sector, for each survey year since 1932. */
export interface HistoryRecord {
  year: number
  group: 'mode' | 'sector' | 'vehicles'
  key: HistoryMode | Sector
  thousands: number
  /** Set where Table 1A's count was replaced by Table 16's. */
  source?: 'Table 16'
}

export type HistoryMode = 'Auto' | 'Bus' | 'Trolley' | 'Subway' | 'Rail' | 'Ferry' | 'Tram' | 'Bike'

/** Table 3: people entering the Hub, and jobs in it, by year. */
export interface EmploymentRecord {
  year: number
  entries_24hr: number | null
  entries_peak_period: number | null
  entries_peak_hour: number | null
  hub_jobs: number | null
}

/** Table 8: average floor space per passenger entering the Hub at 8–9 AM, in square feet. */
export interface CrowdingRecord {
  year: number
  sector: Sector | 'all'
  mode: 'Subway express' | 'Subway local' | 'Subway' | 'Rail' | 'Bus' | 'Ferry' | 'Tram' | 'All'
  sq_ft: number
}

/** Table 12: people leaving the Hub in the AM peak period (7–10 AM), against the morning flow, by sector or by
 *  mode. Includes through trips. */
export interface ReverseRecord {
  year: number
  group: 'sector' | 'mode'
  key: Sector | ReverseMode
  persons: number
}

export type ReverseMode = 'Auto' | 'Bus' | 'Subway' | 'Rail' | 'Ferry' | 'Tram' | 'Bike'
