import { figureOf } from 'pltly/svg'
import { SvgBackend, type SvgBackendProps } from 'pltly/react/svg'

declare global {
  interface Window {
    /** What a chart last drew (`figureOf(el).data` / `.layout`), for e2e tests, as plotly kept `data` / `layout` on its
     *  div */
    figureOf: typeof figureOf
  }
}
window.figureOf = figureOf

export type PlotProps = SvgBackendProps

/** Every chart's plot: pltly's SVG backend, strict (an attribute it can't draw throws, naming it) */
export function Plot(props: PlotProps) {
  return <SvgBackend {...props} />
}
