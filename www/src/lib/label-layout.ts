// Laying out labels beside points on a map, each on its own side of its point: labels on a side that crowd each other
// spread apart along it (`spreadLabels`), kept inside the map. A label moved off its point gets a leader line back to
// it.

import type { LabelSide } from './nyc-groups'
import { spreadLabels } from './label-slide'

export interface LabelIn {
  key: string
  /** The point, in px from the map's top left */
  x: number
  y: number
  side: LabelSide
  w: number
  h: number
}

export interface LabelOut {
  key: string
  left: number
  top: number
  /** From the point to the nearest point of the label, when the label no longer faces its point */
  leader?: [number, number, number, number]
}

/** The box a label takes beside its point, `gap` px off it */
function ideal({ x, y, side, w, h }: LabelIn, gap: number): { left: number; top: number } {
  switch (side) {
    case 'left': return { left: x - gap - w, top: y - h / 2 }
    case 'right': return { left: x + gap, top: y - h / 2 }
    case 'top': return { left: x - w / 2, top: y - gap - h }
    case 'bottom': return { left: x - w / 2, top: y + gap }
  }
}

const { max, min } = Math

/**
 * Centers for a row of items (in order, each `extents[i]` long) at least `between` apart, moved as little as they must
 * to also fit between `lo` and `hi`: pushed right off `lo`, then back left off `hi` (which wins if they can't fit).
 */
export function fitRow(centers: number[], extents: number[], lo: number, hi: number, between: number): number[] {
  const out = [...centers]
  for (let i = 0; i < out.length; i++) {
    const least = i ? out[i - 1] + (extents[i - 1] + extents[i]) / 2 + between : lo + extents[i] / 2
    out[i] = max(out[i], least)
  }
  for (let i = out.length - 1; i >= 0; i--) {
    const most = i < out.length - 1 ? out[i + 1] - (extents[i + 1] + extents[i]) / 2 - between : hi - extents[i] / 2
    out[i] = min(out[i], most)
  }
  return out
}

/** Items' groups whose `[lo, hi)` spans overlap, directly or through others */
function overlapping<T>(items: T[], span: (t: T) => [number, number]): T[][] {
  const sorted = [...items].sort((a, b) => span(a)[0] - span(b)[0])
  const out: T[][] = []
  let end = -Infinity
  for (const it of sorted) {
    const [lo, hi] = span(it)
    if (lo < end) out[out.length - 1].push(it)
    else out.push([it])
    end = max(end, hi)
  }
  return out
}

/**
 * Where each label goes: beside its point on its side. Labels on a side that share a column (left or right of their
 * points, with overlapping x) or a row (above or below, with overlapping y) spread apart along it, `between` px
 * apart, moving as little as they can while keeping their order and staying inside the map's `W`×`H`: `edge` px in from
 * its sides, `top` px from its top and `bottom` from its bottom (`edge` too, by default), clear of what's drawn there.
 */
export function layoutLabels(
  items: LabelIn[],
  W: number,
  H: number,
  { gap = 6, edge = 6, between = 3, top: topIn = edge, bottom: bottomIn = edge }: {
    gap?: number; edge?: number; between?: number; top?: number; bottom?: number
  } = {},
): LabelOut[] {
  const boxes = new Map(items.map(it => [it.key, ideal(it, gap)]))
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    const column = side === 'left' || side === 'right'
    const onSide = items.filter(it => it.side === side)
    // Labels in one column overlap across (in x); in one row, up and down (in y)
    const groups = overlapping(onSide, it => {
      const b = boxes.get(it.key)!
      return column ? [b.left, b.left + it.w] : [b.top, b.top + it.h]
    })
    for (const group of groups) {
      const row = group
        .map(it => {
          const b = boxes.get(it.key)!
          return { it, center: column ? b.top + it.h / 2 : b.left + it.w / 2, extent: column ? it.h : it.w }
        })
        .sort((a, b) => a.center - b.center)
      const extents = row.map(r => r.extent)
      const spread = spreadLabels(row.map(r => ({ y: r.center, height: r.extent })), between)
      const centers = column
        ? fitRow(spread, extents, topIn, H - bottomIn, between)
        : fitRow(spread, extents, edge, W - edge, between)
      row.forEach(({ it }, i) => {
        const b = boxes.get(it.key)!
        if (column) b.top = centers[i] - it.h / 2
        else b.left = centers[i] - it.w / 2
      })
    }
  }
  return items.map(it => {
    const b = boxes.get(it.key)!
    const left = max(edge, min(W - edge - it.w, b.left))
    const top = max(topIn, min(H - bottomIn - it.h, b.top))
    const out: LabelOut = { key: it.key, left, top }
    // A label that no longer faces its point (level with it, beside it; or above or below it) gets a leader from the
    // point to the label's nearest point
    const faces = it.side === 'left' || it.side === 'right'
      ? top <= it.y && it.y <= top + it.h
      : left <= it.x && it.x <= left + it.w
    if (!faces) out.leader = [it.x, it.y, max(left, min(left + it.w, it.x)), max(top, min(top + it.h, it.y))]
    return out
  })
}
