import { describe, expect, it } from 'vitest'
import { fmtNum, fmtPct } from './fmt'

describe('fmtNum', () => {
  it('rounds to whole units from 10 up, one decimal below', () => {
    expect([0, 950, 999, 1234, 9600, 9960, 17118, 405000, 999600, 1510000, 12e6].map(fmtNum)).toEqual([
      '0', '950', '999', '1.2k', '9.6k', '10k', '17k', '405k', '1M', '1.5M', '12M',
    ])
  })
})

describe('fmtPct', () => {
  it('rounds to whole percents from 10% up, one decimal below', () => {
    expect([0, 0.045, 0.0996, 0.398, 1].map(fmtPct)).toEqual(['0%', '4.5%', '10%', '40%', '100%'])
  })
})
