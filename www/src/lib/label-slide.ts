// Keeping a map's labels inside it: a label beside a point slides along the map's width rather than cross its edge.

export interface Slide {
  /** The point's x, in px from the map's left edge */
  x: number
  /** From the point to the label's near edge: > 0 puts the label east of the point (its left edge at `x + offset`),
   *  < 0 west of it (its right edge at `x + offset`) */
  offset: number
  /** The label's width */
  width: number
  mapWidth: number
  /** The least room to keep between a label and the map's edge */
  edge?: number
}

/**
 * How far to move a label sideways (px, + east) to keep it inside the map: a label east of its point that would cross
 * the map's right edge slides west until it fits, and one west of its point, east. It slides no further than keeps it
 * clear of the opposite edge, and no further than it had when its point reached the edge, so it then leaves the map
 * with its point rather than stay behind for an arrow no longer there.
 */
export function slideIntoMap({ x, offset, width, mapWidth, edge = 6 }: Slide): number {
  const { max, min } = Math
  if (offset >= 0) {
    const left = x + offset
    const over = left + width - (mapWidth - edge)
    return 0 - max(0, min(over, offset + width + edge, left - edge))
  }
  const right = x + offset
  const over = edge - (right - width)
  return max(0, min(over, -offset + width + edge, mapWidth - edge - right))
}

/**
 * Where a leader line from a point should end on its label, relative to the point. The label's box is `dx` across
 * from the point to its `anchor` edge (its left edge for a label east of the point, its right for one west) and `dy`
 * down to its center. The line meets the side of the box facing the point, or, once the label has slid over the
 * point's x, its top or bottom edge. None when the point is under the label, or the label sits level with it (within
 * 4px).
 */
export function leaderEnd(
  anchor: 'left' | 'right',
  dx: number,
  dy: number,
  width: number,
  height: number,
): [number, number] | null {
  const left = anchor === 'left' ? dx : dx - width
  const right = left + width
  const top = dy - height / 2, bottom = dy + height / 2
  let end: [number, number] | null
  if (left > 0) end = [left, dy]
  else if (right < 0) end = [right, dy]
  else if (top > 0) end = [0, top]
  else if (bottom < 0) end = [0, bottom]
  else end = null
  return end && Math.abs(end[1]) >= 4 ? end : null
}

/**
 * Where to center a column of labels (px, + south), each as near its point's `y` as it can be without overlapping its
 * neighbors: least squared displacement, keeping their order and `gap` apart. Labels whose points crowd together move
 * apart evenly, up as well as down, centered on their points rather than hanging below the first. `items` are in
 * order of `y`.
 */
export function spreadLabels(items: { y: number; height: number }[], gap = 0): number[] {
  // Each label's least distance below the first, by which isotonic regression ("pool adjacent violators") on
  // `y - offset` gives the column's best non-overlapping fit
  const offsets: number[] = []
  items.forEach(({ height }, i) => {
    offsets.push(i ? offsets[i - 1] + (items[i - 1].height + height) / 2 + gap : 0)
  })
  const blocks: { sum: number; n: number }[] = []
  items.forEach(({ y }, i) => {
    let block = { sum: y - offsets[i], n: 1 }
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n > block.sum / block.n) {
      const prev = blocks.pop()!
      block = { sum: prev.sum + block.sum, n: prev.n + block.n }
    }
    blocks.push(block)
  })
  return blocks.flatMap(({ sum, n }) => Array(n).fill(sum / n)).map((s, i) => s + offsets[i])
}
