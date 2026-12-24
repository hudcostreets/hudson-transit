import { figureOf } from 'pltly/svg'
import { SvgBackend, type SvgBackendProps } from 'pltly/react/svg'

declare global {
  interface Window {
    /** What a chart last drew (`figureOf(el).data` / `.layout`), for e2e tests, as plotly kept `data` / `layout` on its
     *  div */
    figureOf: typeof figureOf
    /** e2e: every plot gets an attribute strict mode rejects (`e2e/section-errors.spec.ts`) */
    plotFault?: boolean
  }
}
window.figureOf = figureOf

export type PlotProps = SvgBackendProps

/** Every chart's plot: pltly's SVG backend, strict. An attribute it can't draw fails the plot, naming it; a box the
 *  plot's size says so in its place, and the rest of the section stays. */
export function Plot(props: PlotProps) {
  const layout = window.plotFault ? { ...props.layout, plotFault: true } as PlotProps['layout'] : props.layout
  return <SvgBackend {...props} layout={layout} />
}
