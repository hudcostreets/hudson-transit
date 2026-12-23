import { test as base, expect, type Page } from '@playwright/test'

/** The configured target is the Vite dev server, which has no Worker (meta tags, `/og/*`, `/api/*`). */
export const viteDev = /:3847\/?$/.test(process.env.BASE_URL ?? '')

/** The target is the local `wrangler dev`, whose R2 bucket `e2e/seed-r2.sh` fills from `e2e/fixtures/files/`. */
export const seededR2 = /^http:\/\/localhost:3848\/?$/.test(process.env.BASE_URL ?? 'http://localhost:3848')

/** Page errors and `console.error`s, collected for the test to assert empty. */
export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(`pageerror: ${e.message.split('\n')[0]}`))
    page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text().split('\n')[0]}`) })
    await use(errors)
  },
})

export { expect, type Page }

/** `page.url()`'s path and query, decoded. */
export function pathAndQuery(page: Page): string {
  const url = new URL(page.url())
  return decodeURIComponent(url.pathname + url.search + url.hash)
}

/** Each `<section id>`, in page order, with what it drew: charts holding traces (`figureOf`, which `Plot.tsx` puts on
 *  `window`), and MapLibre canvases. */
export async function drawnSections(page: Page): Promise<Record<string, { charts: number, maps: number }>> {
  return page.$$eval('section[id]', sections => Object.fromEntries(sections.map(s => [s.id, {
    charts: [...s.querySelectorAll('.pltly-svg-plot')]
      .filter(p => ((window as unknown as { figureOf(el: Element): { data: unknown[] } | undefined }).figureOf(p)?.data.length ?? 0) > 0).length,
    maps: s.querySelectorAll('canvas.maplibregl-canvas').length,
  }])))
}
