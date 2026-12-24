import { test, expect, drawnSections } from './fixtures'

test.describe('A section that fails to draw', () => {
  test('/nyc: says so in its place, and the rest of the page draws; "Try again" draws it', async ({ page, errors }) => {
    await page.addInitScript(() => { Object.assign(window, { sectionFault: 'hourly' }) })
    await page.goto('/nyc')
    await expect.poll(() => drawnSections(page), { timeout: 20_000 }).toEqual({
      'nyc-bubble': { charts: 1, maps: 0 },
      'nyc-flow-map': { charts: 0, maps: 1 },
      hourly: { charts: 0, maps: 0 },
      'mode-share': { charts: 1, maps: 0 },
      sectors: { charts: 1, maps: 0 },
      peak: { charts: 1, maps: 0 },
    })
    const fallback = page.locator('section#hourly .section-error')
    expect([await fallback.locator('p').textContent(), await fallback.locator('code').textContent()]).toEqual([
      'Persons entering the CBD by hour couldn’t be drawn. Try again',
      'sectionFault: hourly',
    ])
    expect(errors).toEqual(['console: Error: sectionFault: hourly'])

    await page.evaluate(() => { Object.assign(window, { sectionFault: undefined }) })
    await fallback.getByRole('button', { name: 'Try again' }).click()
    await expect.poll(() => drawnSections(page).then(s => s.hourly)).toEqual({ charts: 1, maps: 0 })
    expect(errors).toEqual(['console: Error: sectionFault: hourly'])
  })
})
