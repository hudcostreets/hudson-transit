import type { Locator } from '@playwright/test'
import type { Layout, Trace } from 'pltly/svg'

/** A chart's root: pltly's SVG backend (`src/components/Plot.tsx`) */
export const PLOT = '.pltly-svg-plot'

/** What the chart in (or around) `container` last drew: its `data` and `layout`, from pltly's `figureOf`, which
 *  `Plot.tsx` puts on `window`; `null` before it draws. These are the traces and layout as given: a solo or highlight
 *  shows only in what's drawn (`drawnTraces`). */
export function figure(container: Locator): Promise<{ data: Trace[], layout: Layout } | null> {
  return container.evaluate(el => {
    const f = (window as unknown as { figureOf(el: Element): { data: Trace[], layout: Layout } | undefined }).figureOf(el)
    return f ? { data: f.data, layout: f.layout } : null
  })
}

/** Each trace with marks drawn (bars or scatter), in trace order, as `<legend text>: <opacity>`: a solo-hidden trace
 *  draws none, and a highlight fades the others' groups. */
export function drawnTraces(container: Locator): Promise<string[]> {
  return container.evaluate(el => {
    const groups = [...el.querySelectorAll('g.pltly-bars[data-trace], g.pltly-scatter[data-trace]')]
    const idxs = [...new Set(groups.map(g => g.getAttribute('data-trace')!))]
    return idxs.map(i => {
      const name = el.querySelector(`.pltly-legend-item[data-trace="${i}"] text`)?.textContent?.trim() ?? `#${i}`
      const opacity = el.querySelector(`[data-trace="${i}"]:is(g.pltly-bars, g.pltly-scatter)`)?.getAttribute('opacity') ?? '1'
      return `${name}: ${opacity}`
    })
  })
}
