/** Plot icons, as shapes: a mode's (all series drawn), and SOLO / HIGHLIGHT's, in each mode (series `a` alone, or `a`
 *  with the others faded). Plain data, no React (`SeriesIcon` draws them). A copy of path's `www/src/series-icons.ts`,
 *  pending a move into pltly (`~/c/js/pltly/specs/plot-kit.md`); hbt draws only the mode icons (`show: 'all'`) so far. */

/** The icon's mode: its plot's (stacked / grouped bars, lines). */
export type IconMode = 'stack' | 'group' | 'lines'
/** What it shows: every series (the mode's icon), series `a` alone (SOLO), or `a` with the others faded (HIGHLIGHT). */
export type IconShow = 'all' | 'solo' | 'highlight'
/** `a` is the clicked series; `b`, `c` the others. */
export type IconSeries = 'a' | 'b' | 'c'

export type Shape =
  | { kind: 'rect', s: IconSeries, x: number, y: number, w: number, h: number, faded: boolean }
  | { kind: 'line', s: IconSeries, points: [number, number][], width: number, faded: boolean }

export const ICON_W = 20
export const ICON_H = 16
/** Faded series' opacity (HIGHLIGHT). */
export const FADED = 0.5
/** Series colors: Plotly's first three, as the plots draw stations. */
export const ICON_COLORS: Record<IconSeries, string> = { a: '#636efa', b: '#EF553B', c: '#00cc96' }
/** How icons are colored: as series (these colors, or `ICON_COLORS`), or `'mono'`: the text color, the clicked series
 *  solid and the others lighter. */
export type IconColors = Record<IconSeries, string> | 'mono'
/** `'mono'`'s opacities per series (before HIGHLIGHT's fade). */
export const MONO_OPACITY: Record<IconSeries, number> = { a: 1, b: 0.6, c: 0.35 }

/** Three columns' segments, bottom to top: `b`, then `a`, then `c`, a px apart. */
const STACK: { x: number, h: Record<IconSeries, number> }[] = [
  { x: 1, h: { b: 2, a: 5, c: 2 } },
  { x: 8, h: { b: 3, a: 7, c: 2 } },
  { x: 15, h: { b: 2, a: 4, c: 1 } },
]
const STACK_W = 4
const SEG_GAP = 1

/** Two groups of three bars, `b`, `a`, `c` left to right. */
const GROUPS: { x: number, h: Record<IconSeries, number> }[] = [
  { x: 0.5, h: { b: 8, a: 12, c: 6 } },
  { x: 11.3, h: { b: 10, a: 15, c: 7 } },
]
const BAR_W = 2.2
const BAR_GAP = 0.8

/** `a` peaks twice; `b` falls across it; `c` runs low and flat: crossing, unlike paths, they read as a plot's series. */
const LINES: Record<IconSeries, [number, number][]> = {
  b: [[1, 3], [6, 4.5], [11, 6.5], [15, 9], [19, 11]],
  a: [[1, 10], [5, 5], [9, 8], [13, 3.5], [19, 6]],
  c: [[1, 14], [6, 12], [11, 13], [15, 11.5], [19, 13.5]],
}

/** SOLO, stacked or grouped: one series' bars, rescaled to the plot (as its y axis is). */
const SOLO_BARS: { x: number, h: number }[] = [{ x: 1, h: 8 }, { x: 8, h: 13 }, { x: 15, h: 6 }]

const SERIES: IconSeries[] = ['b', 'a', 'c']

export function iconShapes(mode: IconMode, show: IconShow): Shape[] {
  if (mode !== 'lines' && show === 'solo') {
    return SOLO_BARS.map(({ x, h }) => ({ kind: 'rect', s: 'a', x, y: ICON_H - h, w: STACK_W, h, faded: false }))
  }
  // Which series draw, and which of those fade.
  const drawn = show === 'solo' ? ['a'] : SERIES
  const faded = (s: IconSeries) => show === 'highlight' && s !== 'a'
  if (mode === 'stack') {
    return STACK.flatMap(({ x, h }) => {
      let y = ICON_H
      return SERIES.filter(s => drawn.includes(s)).map(s => {
        y -= h[s]
        const rect: Shape = { kind: 'rect', s, x, y, w: STACK_W, h: h[s], faded: faded(s) }
        y -= SEG_GAP
        return rect
      })
    })
  }
  if (mode === 'group') {
    return GROUPS.flatMap(({ x, h }) => SERIES.flatMap((s, j) => drawn.includes(s)
      ? [{ kind: 'rect' as const, s, x: x + j * (BAR_W + BAR_GAP), y: ICON_H - h[s], w: BAR_W, h: h[s], faded: faded(s) }]
      : []))
  }
  // Faded lines first, so the highlighted one draws over them; it's bolder, as the plot draws it.
  return SERIES.filter(s => drawn.includes(s))
    .sort((p, q) => Number(faded(q)) - Number(faded(p)))
    .map(s => ({ kind: 'line', s, points: LINES[s], width: show === 'highlight' && s === 'a' ? 2.2 : 1.7, faded: faded(s) }))
}

/** `shapes` as SVG markup (for pages outside the app); `fill(s)` colors each series. */
export function iconSvg(shapes: Shape[], fill: (s: IconSeries) => string, scale = 1): string {
  const body = shapes.map(sh => {
    const opacity = sh.faded ? ` opacity='${FADED}'` : ''
    return sh.kind === 'rect'
      ? `<rect x='${sh.x}' y='${sh.y}' width='${sh.w}' height='${sh.h}' fill='${fill(sh.s)}'${opacity}/>`
      : `<polyline points='${sh.points.map(p => p.join(',')).join(' ')}' fill='none' stroke='${fill(sh.s)}' stroke-width='${sh.width}' stroke-linejoin='round' stroke-linecap='round'${opacity}/>`
  }).join('')
  return `<svg width='${ICON_W * scale}' height='${ICON_H * scale}' viewBox='0 0 ${ICON_W} ${ICON_H}' aria-hidden='true'>${body}</svg>`
}
