import { describe, expect, it } from 'vitest'
import hourlyData from '../data/hourly.json'
import employmentData from '../data/employment.json'
import type { HourlyRecord } from './hourly-types'
import type { EmploymentRecord } from './history-types'
import { hourlyTotals } from './hourly-totals'

const hourly = hourlyData as HourlyRecord[]
const employment = employmentData as EmploymentRecord[]

describe('hourlyTotals', () => {
  // Table 21A (hourly, both directions) and Table 3 (entering only) are separate tables; their
  // entering totals agree in every year both cover. From the 2023 report on, Table 21A's year labels
  // sit over OUTBOUND rather than INBOUND, which once shifted 2023–24 by a column.
  it('entering totals match Table 3 in every year', () => {
    const entering = hourlyTotals(hourly, 'entering')
    expect(entering.map(t => t.year)).toEqual([2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024])
    expect(entering).toEqual(entering.map(({ year }) => {
      const e = employment.find(r => r.year === year)!
      return { year, day: e.entries_24hr, peak_period: e.entries_peak_period, peak_hour: e.entries_peak_hour }
    }))
  })

  it('leaving totals: 24 hours, 4–7 PM, 5–6 PM', () => {
    const leaving = hourlyTotals(hourly, 'leaving')
    expect(leaving.filter(t => [2019, 2023, 2024].includes(t.year))).toEqual([
      { year: 2019, day: 3808382, peak_period: 1272405, peak_hour: 490230 },
      { year: 2023, day: 2866543, peak_period: 916259, peak_hour: 360482 },
      { year: 2024, day: 3139417, peak_period: 1023153, peak_hour: 406390 },
    ])
  })
})
