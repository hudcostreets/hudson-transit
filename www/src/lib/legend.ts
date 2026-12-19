import type { Layout } from 'plotly.js'

/** Px per character of the 11px legend font (Open Sans, mixed case). */
const LEGEND_CHAR_PX = 5.7
/** Plotly's horizontal legend: symbol and padding before each item's text (`itemwidth` 30 + 2 × item gap 5), and the gap
 *  between items. */
const ITEM_PAD_PX = 40
const ITEM_GAP_PX = 5
const ROW_PX = 20

/** Rows Plotly's horizontal legend takes for `names` across `width` px (the plot area's, for a centered legend): one
 *  row if every item fits, else equal columns as wide as the widest item. */
export function legendRows(names: string[], width: number): number {
  if (!names.length) return 0
  const widths = names.map(n => ITEM_PAD_PX + n.length * LEGEND_CHAR_PX)
  const total = widths.reduce((a, b) => a + b, 0) + (names.length - 1) * ITEM_GAP_PX
  if (total < width) return 1
  const perRow = Math.max(1, Math.floor((width + ITEM_GAP_PX) / (Math.max(...widths) + ITEM_GAP_PX)))
  return Math.ceil(names.length / perRow)
}

/** A horizontal legend `below` px under the plot area (past the x tick labels), and the bottom margin that holds it.
 *  The figure's height is then `margin.t + plotHeight + marginB`, so the plot area keeps its height however many
 *  rows the legend takes. */
export function legendBelow({ names, plotWidth, plotHeight, below = 26 }: {
  names: string[]
  plotWidth: number
  plotHeight: number
  below?: number
}): { legend: Partial<Layout['legend']>, marginB: number } {
  const rows = legendRows(names, plotWidth)
  return {
    legend: {
      orientation: 'h',
      // Left to right in trace order (Plotly reverses a stacked-bar legend, to mirror the stack)
      traceorder: 'normal',
      x: 0.5, xanchor: 'center',
      y: -below / plotHeight, yanchor: 'top',
      font: { size: 11 },
    },
    marginB: below + rows * ROW_PX + 8,
  }
}
