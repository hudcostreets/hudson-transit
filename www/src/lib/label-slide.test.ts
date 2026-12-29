import { describe, expect, it } from 'vitest'
import { leaderEnd, slideIntoMap, spreadLabels } from './label-slide'

describe('slideIntoMap', () => {
  // A 200px label 10px east of its point, in a 400px map
  const east = (x: number) => slideIntoMap({ x, offset: 10, width: 200, mapWidth: 400 })
  // …and 10px west of it
  const west = (x: number) => slideIntoMap({ x, offset: -10, width: 200, mapWidth: 400 })

  it('leaves a label that fits where it is', () => {
    expect([0, 100, 184].map(east)).toEqual([0, 0, 0])
    expect([400, 300, 216].map(west)).toEqual([0, 0, 0])
  })

  it('slides one that would cross the far edge back inside it, 6px clear', () => {
    // East: right edge x + 210 kept at 394
    expect([185, 250, 300, 399].map(east)).toEqual([-1, -66, -116, -215])
    // West: left edge x - 210 kept at 6
    expect([215, 150, 100, 1].map(west)).toEqual([1, 66, 116, 215])
  })

  it('once its point leaves the map, leaves with it', () => {
    // East: the slide stops growing at 216 (10 + 200 + 6), reached as x reaches the edge
    expect([400, 450, 1000].map(east)).toEqual([-216, -216, -216])
    expect([0, -50, -1000].map(west)).toEqual([216, 216, 216])
  })

  it('doesn\'t push a label wider than the map past its near edge', () => {
    // 500px label: from x = 100 its left edge (110) can only come back to 6
    expect(slideIntoMap({ x: 100, offset: 10, width: 500, mapWidth: 400 })).toBe(-104)
    expect(slideIntoMap({ x: 0, offset: 10, width: 500, mapWidth: 400 })).toBe(-4)
    // Its left edge already past it: no slide
    expect(slideIntoMap({ x: -10, offset: 10, width: 500, mapWidth: 400 })).toBe(0)
  })
})

describe('leaderEnd', () => {
  // A 100×20 label
  it('meets the side facing the point', () => {
    expect(leaderEnd('left', 10, 30, 100, 20)).toEqual([10, 30])
    expect(leaderEnd('left', 10, -30, 100, 20)).toEqual([10, -30])
    expect(leaderEnd('right', -10, 30, 100, 20)).toEqual([-10, 30])
  })

  it('meets its top or bottom once the label has slid over the point\'s x', () => {
    expect(leaderEnd('left', -40, 30, 100, 20)).toEqual([0, 20])
    expect(leaderEnd('left', -40, -30, 100, 20)).toEqual([0, -20])
    // A west label slid east past the point
    expect(leaderEnd('right', 40, 30, 100, 20)).toEqual([0, 20])
  })

  it('a west label slid east, still clear of the point, keeps its side', () => {
    expect(leaderEnd('right', 140, 30, 100, 20)).toEqual([40, 30])
  })

  it('none when the label is level with the point, or over it', () => {
    expect(leaderEnd('left', 10, 3, 100, 20)).toBe(null)
    expect(leaderEnd('left', -40, 5, 100, 20)).toBe(null)
  })
})

describe('spreadLabels', () => {
  const at = (...ys: number[]) => spreadLabels(ys.map(y => ({ y, height: 20 })))

  it('leaves labels that don\'t overlap where they are', () => {
    expect(at(0, 20, 100)).toEqual([0, 20, 100])
  })

  it('spreads crowded ones evenly about their points, up as well as down', () => {
    expect(at(0, 0, 0)).toEqual([-20, 0, 20])
    expect(at(0, 10)).toEqual([-5, 15])
  })

  it('merges a spread group with the next labels it then reaches', () => {
    // 0, 0, 0 spread to -20..20, overlapping the label at 30, so all four spread about their mean (7.5)
    expect(at(0, 0, 0, 30)).toEqual([-22.5, -2.5, 17.5, 37.5])
    // …but one at 60 is clear of them
    expect(at(0, 0, 0, 60)).toEqual([-20, 0, 20, 60])
  })

  it('spaces labels by their heights and the gap', () => {
    expect(spreadLabels([{ y: 0, height: 10 }, { y: 0, height: 30 }], 4)).toEqual([-12, 12])
  })
})
