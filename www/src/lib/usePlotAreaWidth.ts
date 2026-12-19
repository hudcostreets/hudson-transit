import { type RefObject, useEffect, useState } from 'react'

/** Before the plot first draws: the window's width less typical margins. */
const guess = () => Math.max(0, window.innerWidth - (window.innerWidth < 600 ? 60 : 120))

/** The px width of the Plotly plot area (the `xy` subplot) inside `ref`'s element, re-measured whenever Plotly
 *  re-renders and the element resizes. For layouts that adapt to it (tick density, legend rows): those only change
 *  the plot's height, never its width, so this settles in one pass. Same as path's `usePlotAreaWidth`. */
export function usePlotAreaWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(guess)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    const measure = () => {
      frame = 0
      const area = el.querySelector('.nsewdrag[data-subplot="xy"]')
      if (!area) return
      const w = Math.round(area.getBoundingClientRect().width)
      if (w > 0) setWidth(w)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure) }
    measure()
    const mutations = new MutationObserver(schedule)
    mutations.observe(el, { childList: true, subtree: true })
    const resizes = new ResizeObserver(schedule)
    resizes.observe(el)
    return () => {
      mutations.disconnect()
      resizes.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ref])
  return width
}
