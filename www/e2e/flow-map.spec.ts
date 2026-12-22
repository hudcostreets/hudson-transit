import { test, expect, type Page } from './fixtures'

/**
 * The flow maps (`/`'s NJ→NY crossings, `/nyc`'s CBD flows): their subtitles follow direction, time period and
 * year, from the URL or the map's own controls.
 */

const subtitle = (page: Page, section: string) => page.locator(`section#${section} .chart-subtitle`).first()

test.describe('Flow maps', () => {
  const VIEWS: [string, string, string][] = [
    ['map', '/', 'NJ→NY, 8-9am, 2024'],
    ['map', '/?d=nynj', 'NY→NJ, 5-6pm, 2024'],
    ['map', '/?t=1d', 'NJ→NY, 24hr, 2024'],
    ['map', '/?y=2019', 'NJ→NY, 8-9am, 2019'],
    ['nyc-flow-map', '/nyc', 'Entering CBD, 8-9am, 448k total · 2024'],
    ['nyc-flow-map', '/nyc?d=nynj&t=3h', 'Leaving CBD, 4-7pm, 1.00M total · 2024'],
    ['nyc-flow-map', '/nyc?y=2019', 'Entering CBD, 8-9am, 616k total · 2019'],
  ]
  for (const [section, url, want] of VIEWS) {
    test(`${url} #${section}: “${want}”`, async ({ page, errors }) => {
      await page.goto(url)
      await expect(subtitle(page, section)).toHaveText(want)
      await expect(page.locator(`section#${section} canvas.maplibregl-canvas`)).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('/: the map\'s own toggles change its subtitle @phone', async ({ page }) => {
    await page.goto('/')
    const map = page.locator('section#map')
    await map.getByRole('button', { name: 'NY→NJ', exact: true }).click()
    await expect(subtitle(page, 'map')).toHaveText('NY→NJ, 5-6pm, 2024')
    await map.getByRole('button', { name: 'day', exact: true }).click()
    await expect(subtitle(page, 'map')).toHaveText('NY→NJ, 24hr, 2024')
  })

  test('/nyc: the flow map\'s toggles change its subtitle @phone', async ({ page }) => {
    await page.goto('/nyc')
    const map = page.locator('section#nyc-flow-map')
    await map.getByRole('button', { name: 'Leaving', exact: true }).click()
    await map.getByRole('button', { name: '3hr', exact: true }).click()
    await expect(subtitle(page, 'nyc-flow-map')).toHaveText('Leaving CBD, 4-7pm, 1.00M total · 2024')
  })
})
