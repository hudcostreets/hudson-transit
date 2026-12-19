import type { Layout } from 'plotly.js'
import { themedLayout, type PlotTheme } from 'pltly/plotly'

/** Plot-area heights (px) for the site's standard charts. */
export const PLOT_PX = { narrow: 300, wide: 400 }

/** Left margin: room for compact y ticks ("40k", "60%"), plus the axis title when wide. */
export const marginL = (narrow: boolean) => narrow ? 38 : 62

/** The layout every chart starts from: theme colors, a unified hover label, no title. */
export function chartLayout(theme: PlotTheme): Partial<Layout> {
  return {
    ...themedLayout(theme),
    title: { text: '' },
    autosize: true,
    showlegend: true,
    hovermode: 'x unified',
    hoverlabel: {
      bgcolor: theme.annBg,
      bordercolor: theme.grid,
      font: { color: theme.font, size: 12 },
    },
  }
}

/** A y axis title, on wide screens only: narrow ones need the room, and the chart's heading names the measure. */
export const yTitle = (text: string, narrow: boolean) => ({ text: narrow ? '' : text, font: { size: 12 } })
