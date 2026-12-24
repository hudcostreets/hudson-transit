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

test.describe('A plot that fails to draw', () => {
  test('/history: says so in its box; its section, with its controls, and the other sections stay', async ({ page, errors }) => {
    await page.addInitScript(() => { Object.assign(window, { plotFault: true }) })
    await page.goto('/history')
    await expect(page.locator('[data-pltly-error]')).toHaveCount(4, { timeout: 20_000 })
    expect(await page.$$eval('section[id]', sections => sections.map(s => ({
      id: s.id,
      plotError: s.querySelector('[data-pltly-error]')?.getAttribute('data-pltly-error'),
      sectionError: !!s.querySelector('.section-error'),
    })))).toEqual(['history', 'jobs', 'reverse', 'crowding'].map(id => ({
      id,
      plotError: 'UnsupportedFeatureError: layout.plotFault',
      sectionError: false,
    })))
    expect((await page.locator('section#history [data-pltly-error]').innerText()).split('\n')).toEqual([
      "This chart couldn't be drawn",
      'UnsupportedFeatureError: layout.plotFault',
    ])
    expect(await page.locator('section#history .slider-value').textContent()).toBe('20%')
    // React logs each failure it catches. pltly retries a failed plot when its `data` / `layout` change, and the charts
    // pass new ones as they settle after mounting, so how many times each fails depends on how many renders that takes
    expect([...new Set(errors)]).toEqual(['console: UnsupportedFeatureError: layout.plotFault'])
  })
})
