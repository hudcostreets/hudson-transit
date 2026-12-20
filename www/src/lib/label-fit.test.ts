import { describe, expect, it } from 'vitest'
import type { PlotSeries } from 'pltly/plotly'
import { fittedSeriesTraces, insideFit, placeAbove } from './label-fit'

describe('insideFit', () => {
  const texts = ['400k', '28k']
  it('across when the widest fits at 8px', () => expect(insideFit(texts, 27)).toBe('across'))
  it('along when only a line fits', () => expect(insideFit(texts, 25)).toBe('along'))
  it('along down to a line at 8px', () => expect(insideFit(texts, 16)).toBe('along'))
  it('not at all on bars a phone gives 24 hours', () => expect(insideFit(texts, 11.7)).toBe(null))
})

describe('placeAbove', () => {
  // six 10px bars, 26px labels: the peak and the shoulder clear their neighbors; edge labels overflow
  const tops = [10, 40, 100, 60, 65, 30]
  const bars = tops.map((top, i) => ({ x: 5 + 10 * i, w: 10, top }))
  const opts = { h: 13, pad: 4, xMin: 0, xMax: 60 }
  it('labels the peaks that clear their neighbors', () => {
    expect(placeAbove(bars, tops.map(() => 26), opts)).toEqual([2, 4])
  })
  it('labels every bar when labels are no wider than bars', () => {
    expect(placeAbove(bars, tops.map(() => 10), opts)).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('skips a label that would overlap one already placed', () => {
    // the middle label overlaps both of its neighbors' labels, which don't overlap each other
    const flat = [50, 50, 50].map((top, i) => ({ x: 15 + 15 * i, w: 10, top }))
    expect(placeAbove(flat, [26, 26, 26], opts)).toEqual([0, 2])
  })
})

describe('fittedSeriesTraces', () => {
  // a morning peak and an evening shoulder, over 24 hours
  const hours = Array.from({ length: 24 }, (_, h) => `${h}`)
  const total = [28, 17, 14, 13, 27, 94, 237, 413, 620, 411, 215, 165, 152, 146, 157, 180, 193, 202, 169, 120, 89, 76, 68, 49]
  const series: PlotSeries[] = [
    { name: 'a', color: '#00f', values: total.map(v => v * 600) },
    { name: 'b', color: '#f00', values: total.map(v => v * 400) },
  ]
  const opts = { mode: 'stack' as const, value: 'n' as const, plotHeight: 280, bargap: 0.15 }

  it('keeps labels inside, across the bars, on a wide plot', () => {
    const r = fittedSeriesTraces(hours, series, { ...opts, labels: 'in', plotWidth: 1000 })
    expect([r.labels, r.unfit, r.traces.map(t => t.textangle)]).toEqual(['in', [], [0, 0]])
  })
  it('turns inside labels along the bars when they are too narrow to cross', () => {
    const r = fittedSeriesTraces(hours, series, { ...opts, labels: 'in', plotWidth: 480 })
    expect([r.labels, r.unfit, r.traces.map(t => t.textangle)]).toEqual(['in', [], [-90, -90]])
  })
  it('on a phone, labels the totals that clear their neighbors instead of none inside', () => {
    const r = fittedSeriesTraces(hours, series, { ...opts, labels: 'in', plotWidth: 330 })
    expect([r.labels, r.unfit]).toEqual(['out', ['in']])
    expect(r.annotations!.map(a => [a.x, a.text])).toEqual([
      ['0', '28k'],
      ['2', '14k'],
      ['8', '620k'],
      ['17', '202k'],
      ['22', '68k'],
    ])
  })
})
