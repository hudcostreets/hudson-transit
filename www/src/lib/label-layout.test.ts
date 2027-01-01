import { describe, expect, it } from 'vitest'
import { fitRow, layoutLabels } from './label-layout'

describe('fitRow', () => {
  it('leaves a row that fits where it is', () => {
    expect(fitRow([50, 100], [20, 20], 0, 200, 4)).toEqual([50, 100])
  })

  it('pushes a row off its low end, the rest along with it only as far as they must', () => {
    // The first (20 long) can center no lower than 10; the second then no lower than 10 + 20 + 4
    expect(fitRow([0, 30, 100], [20, 20, 20], 0, 200, 4)).toEqual([10, 34, 100])
  })

  it('pulls a row back off its high end', () => {
    expect(fitRow([100, 185, 200], [20, 20, 20], 0, 200, 4)).toEqual([100, 166, 190])
  })

  it('lets the high end win when the row is longer than the room', () => {
    expect(fitRow([0, 10, 20], [40, 40, 40], 0, 100, 0)).toEqual([0, 40, 80])
  })
})

describe('layoutLabels', () => {
  const W = 400, H = 300
  const label = (key: string, x: number, y: number, side: 'left' | 'right' | 'top' | 'bottom', w = 60, h = 20) =>
    ({ key, x, y, side, w, h })

  it('puts each label beside its point, on its side, with no leader', () => {
    expect(layoutLabels([
      label('l', 200, 150, 'left'),
      label('r', 200, 150, 'right'),
      label('t', 200, 150, 'top'),
      label('b', 200, 150, 'bottom'),
    ], W, H, { gap: 8 })).toEqual([
      { key: 'l', left: 132, top: 140 },
      { key: 'r', left: 208, top: 140 },
      { key: 't', left: 170, top: 122 },
      { key: 'b', left: 170, top: 158 },
    ])
  })

  it('spreads a column of crowded labels up and down, centered on their points', () => {
    // Two right-side labels 10px apart spread to 23px apart (20 tall, 3 between); each still level with its point, so
    // no leaders
    expect(layoutLabels([
      label('a', 100, 100, 'right'),
      label('b', 100, 110, 'right'),
    ], W, H, { gap: 8 })).toEqual([
      { key: 'a', left: 108, top: 83.5 },
      { key: 'b', left: 108, top: 106.5 },
    ])
  })

  it('gives a label spread past its point a leader back to it', () => {
    // Three 20px labels on points 2px apart: the outer two spread past their points
    expect(layoutLabels([
      label('a', 100, 100, 'right'),
      label('b', 100, 102, 'right'),
      label('c', 100, 104, 'right'),
    ], W, H, { gap: 8 })).toEqual([
      { key: 'a', left: 108, top: 69, leader: [100, 100, 108, 89] },
      { key: 'b', left: 108, top: 92 },
      { key: 'c', left: 108, top: 115, leader: [100, 104, 108, 115] },
    ])
  })

  it("doesn't spread labels on one side whose columns don't overlap", () => {
    // Both right of their points, at the same height, but 200px apart across
    expect(layoutLabels([
      label('a', 50, 100, 'right'),
      label('b', 250, 100, 'right'),
    ], W, H, { gap: 8 })).toEqual([
      { key: 'a', left: 58, top: 90 },
      { key: 'b', left: 258, top: 90 },
    ])
  })

  it('keeps labels clear of a strip kept along the top or bottom', () => {
    // A label above a point near the top, and one below a point near the bottom, pushed in to 40px / 30px from them
    // (still in line with their points, so no leaders)
    expect(layoutLabels([
      label('a', 100, 20, 'top'),
      label('b', 100, 290, 'bottom'),
    ], W, H, { gap: 8, top: 40, bottom: 30 })).toEqual([
      { key: 'a', left: 70, top: 40 },
      { key: 'b', left: 70, top: 250 },
    ])
  })

  it('keeps a crowded row inside the map rather than spreading one off its edge', () => {
    // Two labels above points near the left edge: spread apart, then pushed right to sit 6px in, still apart. The
    // first still spans its point; the second, pushed past its, gets a leader
    expect(layoutLabels([
      label('a', 20, 100, 'top'),
      label('b', 40, 100, 'top'),
    ], W, H, { gap: 8 })).toEqual([
      { key: 'a', left: 6, top: 72 },
      { key: 'b', left: 69, top: 72, leader: [40, 100, 69, 92] },
    ])
  })
})
