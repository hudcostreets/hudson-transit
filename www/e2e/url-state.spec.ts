import { test, expect, drawnSections, type Page } from './fixtures'

/**
 * Each control writes its state to one URL param (`useUrlState`), replacing the history entry rather than adding
 * one, and a reload restores it. `?p=` (the section spy) is left out of the comparisons.
 */

/** The URL's params, minus `?p=`. */
const params = (page: Page) => Object.fromEntries([...new URL(page.url()).searchParams].filter(([k]) => k !== 'p'))

/** [section, button, param, value]: clicking `button` in `section#<id>` sets `?<param>=<value>`. */
const TOGGLES: Record<string, [string, string, string, string][]> = {
  '/': [
    ['map', 'NY→NJ', 'd', 'nynj'],
    ['map', '3hr', 't', '3h'],
    ['map', 'day', 't', '1d'],
    ['chart', '#', 'v', 'n'],
    ['chart', '%', 'v', 'p'],
    ['chart', 'vs. \'19', 'v', 'c'],
    ['chart', 'mode', 'g', 'm'],
  ],
  '/nyc': [
    ['nyc-bubble', 'By sector', 'g', 's'],
    ['nyc-bubble', 'Leaving', 'd', 'nynj'],
    ['nyc-bubble', '3hr', 't', '3h'],
    ['nyc-flow-map', 'day', 't', '1d'],
    ['nyc-flow-map', 'split', 'sub', 's'],
    ['hourly', 'Lines', 'hm', 'l'],
    ['hourly', 'Highlight', 'hl', 'h'],
    ['hourly', '%', 'hv', 'p'],
    ['hourly', 'No labels', 'hn', '0'],
    ['hourly', 'Above', 'hn', 'o'],
    ['hourly', 'By sector', 'hb', 's'],
    ['hourly', 'Leaving', 'hd', 'l'],
    ['mode-share', 'Lines', 'mm', 'l'],
    ['mode-share', 'Highlight', 'ml', 'h'],
    ['mode-share', '%', 'mv', 'p'],
    ['mode-share', 'Above', 'mn', 'o'],
    ['mode-share', 'Leaving', 'md', 'l'],
    ['sectors', 'Grouped', 'sm', 'g'],
    ['sectors', 'Lines', 'sm', 'l'],
    ['sectors', 'Highlight', 'sl', 'h'],
    ['sectors', '%', 'sv', 'p'],
    ['sectors', 'No labels', 'sn', '0'],
    ['sectors', 'Leaving', 'sd', 'l'],
    ['sectors', 'day', 'st', '1d'],
    ['peak', 'Highlight', 'pl', 'h'],
    ['peak', '% of peak', 'pv', 'p'],
  ],
  '/history': [
    ['history', 'Highlight', 'hl', 'h'],
    ['history', 'By sector', 'by', 's'],
    ['history', 'Vehicles', 'by', 'v'],
    ['history', '%', 'u', 'p'],
    ['jobs', 'Highlight', 'jl', 'h'],
    ['jobs', 'Leaving', 'jd', 'l'],
    ['reverse', 'By sector', 'ob', 's'],
    ['reverse', 'Grouped', 'om', 'g'],
    ['reverse', 'Lines', 'om', 'l'],
    ['reverse', 'Highlight', 'ol', 'h'],
    ['reverse', '%', 'ov', 'p'],
    ['reverse', 'No labels', 'on', '0'],
    ['crowding', 'Highlight', 'cl', 'h'],
    ['crowding', 'By mode', 'cg', 'm'],
    ['crowding', 'From 0', 'cy', '0'],
    ['crowding', 'Clip 2020', 'cb', 'c'],
  ],
}

const button = (page: Page, section: string, name: string) =>
  page.locator(`section#${section}`).getByRole('button', { name, exact: true })

test.describe('URL state', () => {
  for (const [path, toggles] of Object.entries(TOGGLES)) {
    for (const [section, name, key, value] of toggles) {
      test(`${path} #${section} “${name}” sets ?${key}=${value}, and a reload keeps it`, async ({ page }) => {
        await page.goto(path)
        const btn = button(page, section, name)
        await expect(btn).toHaveAttribute('aria-pressed', 'false')
        const entries = await page.evaluate(() => history.length)
        await btn.click()
        await expect.poll(() => params(page)).toEqual({ [key]: value })
        await expect(btn).toHaveAttribute('aria-pressed', 'true')
        expect(await page.evaluate(() => history.length)).toBe(entries)
        await page.reload()
        await expect(button(page, section, name)).toHaveAttribute('aria-pressed', 'true')
        expect(params(page)).toEqual({ [key]: value })
      })
    }
  }

  test('an unknown value shows the default', async ({ page }) => {
    await page.goto('/nyc?hd=zzz&hb=s')
    await expect(button(page, 'hourly', 'Entering')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'hourly', 'By sector')).toHaveAttribute('aria-pressed', 'true')
  })

  test('/history: a hand-edited `?gv=` past the gap slider\'s range is clamped to it, and one that isn\'t a number is the default', async ({ page, errors }) => {
    const shown: Record<string, string | null> = {}
    for (const gv of ['-1', '5', 'abc']) {
      await page.goto(`/history?gv=${gv}`)
      await expect.poll(() => drawnSections(page).then(s => s.history), { timeout: 20_000 }).toEqual({ charts: 1, maps: 0 })
      shown[gv] = await page.locator('section#history .slider-value').textContent()
    }
    expect([shown, errors]).toEqual([{ '-1': '0%', '5': '100%', 'abc': '20%' }, []])
  })

  test('/history #crowding: the sector filter writes `?cs=`, omitted at its default (the 4 big sectors)', async ({ page }) => {
    // Two loads of the heaviest page, and four interactions that each redraw its charts (3-5s apiece under load)
    test.slow()
    await page.goto('/history')
    const sectors = page.locator('section#crowding').getByRole('button', { name: /^Sectors: / })
    // The list is in a portal under `<body>`, not inside the section
    const box = (name: string) => page.getByRole('dialog', { name: 'Sectors' }).getByRole('checkbox', { name, exact: true })
    // The button's text holds the label (visually hidden) and a caret too, so check its name
    await expect(sectors).toHaveAccessibleName('Sectors: 4 Sectors')
    await expect(sectors).not.toHaveAttribute('data-filtered')
    await sectors.click()
    await box('Staten Island').check()
    await expect.poll(() => params(page)).toEqual({ cs: 'j6bqs' })
    await expect(sectors).toHaveAccessibleName('Sectors: 5 Sectors')
    await expect(sectors).toHaveAttribute('data-filtered')
    await page.reload()
    await expect(sectors).toHaveAccessibleName('Sectors: 5 Sectors')
    expect(params(page)).toEqual({ cs: 'j6bqs' })
    await sectors.click()
    await box('Staten Island').uncheck()
    await expect.poll(() => params(page)).toEqual({})
    await expect(sectors).toHaveAccessibleName('Sectors: 4 Sectors')
  })

  test('/nyc\'s year sliders share `?y=`', async ({ page }) => {
    await page.goto('/nyc')
    const sliders = page.getByRole('slider', { name: 'Year' })
    await expect(sliders).toHaveCount(2)
    await sliders.nth(1).fill('2019')
    await expect.poll(() => params(page)).toEqual({ y: '2019' })
    expect(await sliders.evaluateAll(ss => ss.map(s => (s as HTMLInputElement).value))).toEqual(['2019', '2019'])
    await page.reload()
    await expect(sliders).toHaveCount(2)
    expect(await sliders.evaluateAll(ss => ss.map(s => (s as HTMLInputElement).value))).toEqual(['2019', '2019'])
  })
})
