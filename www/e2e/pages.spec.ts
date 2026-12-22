import { test, expect, drawnSections } from './fixtures'
import { PAGE_SECTIONS } from '../src/lib/sections'

/** What each page's sections draw. */
const DRAWN = {
  '/': {
    map: { charts: 0, maps: 1 },
    chart: { charts: 1, maps: 0 },
  },
  '/nyc': {
    'nyc-bubble': { charts: 1, maps: 0 },
    'nyc-flow-map': { charts: 0, maps: 1 },
    hourly: { charts: 1, maps: 0 },
    'mode-share': { charts: 1, maps: 0 },
    sectors: { charts: 1, maps: 0 },
    peak: { charts: 1, maps: 0 },
  },
  '/history': {
    history: { charts: 1, maps: 0 },
    jobs: { charts: 1, maps: 0 },
    reverse: { charts: 1, maps: 0 },
    crowding: { charts: 1, maps: 0 },
  },
}

const PAGE_OF = { '/': 'index', '/nyc': 'nyc', '/history': 'history' } as const

test.describe('Pages', () => {
  for (const [path, drawn] of Object.entries(DRAWN) as [keyof typeof DRAWN, Record<string, { charts: number, maps: number }>][]) {
    test(`${path} draws each of its sections, in order, with no errors @smoke @phone`, async ({ page, errors }) => {
      await page.goto(path)
      await expect.poll(() => drawnSections(page), { timeout: 20_000 }).toEqual(drawn)
      expect(Object.keys(await drawnSections(page))).toEqual(PAGE_SECTIONS[PAGE_OF[path]].map(s => s.id))
      expect(errors).toEqual([])
    })
  }

  test('/files mounts, with no errors @smoke @phone', async ({ page, errors }) => {
    await page.goto('/files')
    await expect(page.locator('.files-page')).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(errors).toEqual([])
  })

  for (const path of ['/', '/nyc', '/history', '/files']) {
    test(`${path} fits the viewport's width @phone`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      expect(scrollWidth).toBe(innerWidth)
    })
  }
})
