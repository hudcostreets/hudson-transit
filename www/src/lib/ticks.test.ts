import { describe, expect, it } from 'vitest'
import { hourTicks, yearTicks } from './ticks'
import { legendRows } from './legend'

const years = (first: number, last: number, width: number, span?: number) => yearTicks(first, last, width, span).ticktext.join(' ')

describe('yearTicks', () => {
  it('labels every year where they fit, else every 2nd, 5th … on round years', () => {
    expect(years(2004, 2024, 700)).toBe("'04 '05 '06 '07 '08 '09 '10 '11 '12 '13 '14 '15 '16 '17 '18 '19 '20 '21 '22 '23 '24")
    expect(years(2004, 2024, 330)).toBe("'04 '06 '08 '10 '12 '14 '16 '18 '20 '22 '24")
    expect(years(2004, 2024, 250)).toBe("'05 '10 '15 '20")
    expect(years(2014, 2024, 330)).toBe("'14 '15 '16 '17 '18 '19 '20 '21 '22 '23 '24")
  })
  it('spells out the first tick and the new century’s first, on an axis spanning two', () => {
    expect(years(1975, 2024, 330)).toBe("1975 '80 '85 '90 '95 2000 '05 '10 '15 '20")
    expect(years(1975, 2024, 250)).toBe("1980 '90 2000 '10 '20")
    expect(years(1932, 2024, 1100, 95)).toBe("1935 '40 '45 '50 '55 '60 '65 '70 '75 '80 '85 '90 '95 2000 '05 '10 '15 '20")
    expect(years(1932, 2024, 330, 95)).toBe("1940 '50 '60 '70 '80 '90 2000 '10 '20")
  })
  it('returns the ticked years', () => {
    expect(yearTicks(1975, 2024, 250).tickvals).toEqual([1980, 1990, 2000, 2010, 2020])
  })
})

describe('hourTicks', () => {
  const hours = (width: number) => hourTicks(width).text.join(' ')
  it('labels every hour on wide plots, fewer and shorter on narrow ones', () => {
    expect(hours(1100)).toBe('12a 1a 2a 3a 4a 5a 6a 7a 8a 9a 10a 11a 12p 1p 2p 3p 4p 5p 6p 7p 8p 9p 10p 11p')
    expect(hours(380)).toBe('12a 2a 4a 6a 8a 10a 12p 2p 4p 6p 8p 10p')
    expect(hours(330)).toBe('12a 2 4 6 8 10 12p 2 4 6 8 10')
    expect(hours(250)).toBe('12a 3a 6a 9a 12p 3p 6p 9p')
  })
})

describe('legendRows', () => {
  const modes = ['Subway', 'Rail', 'Bus', 'Ferry', 'Tramway', 'Auto', 'Bicycle']
  it('fits one row when every item does, else equal columns of the widest', () => {
    expect(legendRows(modes, 1000)).toBe(1)
    expect(legendRows(modes, 330)).toBe(3)
    expect(legendRows(['New Jersey', 'Queens', 'Brooklyn', '60th Street'], 330)).toBe(2)
    expect(legendRows([], 330)).toBe(0)
  })
})
