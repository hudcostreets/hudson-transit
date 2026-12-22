import { describe, expect, it } from 'vitest'
import { fmtCount } from './format'

describe('fmtCount', () => {
  it('uses k from 1,000 and M once a count would round to 1000k', () => {
    expect([950, 999.6, 1000, 447_812, 999_499, 999_500, 1_000_573, 1_070_402].map(fmtCount))
      .toEqual(['950', '1,000', '1k', '448k', '999k', '1.00M', '1.00M', '1.07M'])
  })
})
