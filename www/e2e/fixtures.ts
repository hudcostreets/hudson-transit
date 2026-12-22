import { test as base, expect, type Page } from '@playwright/test'

/** The configured target is the Vite dev server, which has no Worker (meta tags, `/og/*`, `/api/*`). */
export const viteDev = /:3847\/?$/.test(process.env.BASE_URL ?? '')

/** Page errors and `console.error`s, collected for the test to assert empty. */
export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message.split('\n')[0]}`))
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text().split('\n')[0]}`) })
    await use(errors)
  },
})

export { expect }

/** `page.url()`'s path and query, decoded. */
export function pathAndQuery(page: Page): string {
  const url = new URL(page.url())
  return decodeURIComponent(url.pathname + url.search + url.hash)
}

/** Each `<section id>`, in page order, with what it drew: Plotly charts holding traces, and MapLibre canvases. */
export async function drawnSections(page: Page): Promise<Record<string, { charts: number, maps: number }>> {
  return page.$$eval('section[id]', sections => Object.fromEntries(sections.map(s => [s.id, {
    charts: [...s.querySelectorAll('.js-plotly-plot')]
      .filter(p => ((p as HTMLElement & { data?: unknown[] }).data?.length ?? 0) > 0).length,
    maps: s.querySelectorAll('canvas.maplibregl-canvas').length,
  }])))
}
