import { test, expect, pathAndQuery, type Page } from './fixtures'

/**
 * The command palette (use-kbd's omnibar): section jumps, and the "URL parameters" action, which lists the params
 * each page mounts (use-prms' reflection) with the labels `lib/param-docs.ts` gives them.
 */

async function search(page: Page, query: string) {
  await page.getByRole('button', { name: 'Open command palette' }).click()
  await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT')
  await page.keyboard.type(query)
}

/** The URL-parameters dialog's rows: `key` → `[label, state]`. */
async function paramRows(page: Page): Promise<Record<string, [string | null, string]>> {
  const dialog = page.getByRole('dialog', { name: 'URL parameters' })
  await expect(dialog).toBeVisible()
  return dialog.locator('.kbd-url-param').evaluateAll(rows => Object.fromEntries(rows.map(r => [
    r.getAttribute('data-key'),
    [r.querySelector('.kbd-url-param-label')?.textContent ?? null, r.getAttribute('data-state')],
  ])))
}

test.describe('Omnibar', () => {
  test('a section\'s title jumps to it', async ({ page }) => {
    await page.goto('/nyc')
    await expect(page.locator('#peak .pltly-svg-plot')).toBeVisible()
    await search(page, 'Motor vehicles entering')
    await page.keyboard.press('Enter')
    await expect.poll(() => pathAndQuery(page)).toBe('/nyc?p=s')
  })

  for (const path of ['/', '/nyc', '/history']) {
    test(`${path}: every URL param it mounts has a label`, async ({ page }) => {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await search(page, 'params')
      await page.keyboard.press('Enter')
      const rows = await paramRows(page)
      expect(Object.keys(rows).length).toBeGreaterThan(5)
      expect(Object.entries(rows).filter(([key, [label]]) => label === null || label === key)).toEqual([])
    })
  }

  test('the dialog says which params are set, defaulted, malformed or unknown', async ({ page }) => {
    await page.goto('/nyc?hd=l&md=zz&zz=1')
    await page.waitForLoadState('networkidle')
    await search(page, 'params')
    await page.keyboard.press('Enter')
    const rows = await paramRows(page)
    expect(Object.fromEntries(['hd', 'hb', 'md', 'zz'].map(k => [k, rows[k]?.[1]]))).toEqual({
      hd: 'canonical', hb: 'absent', md: 'malformed', zz: 'unknown',
    })
  })

  test('a value\'s label finds its param', async ({ page }) => {
    await page.goto('/nyc')
    await page.waitForLoadState('networkidle')
    await search(page, 'Leaving the CBD')
    const results = page.locator('.kbd-omnibar-result')
    await expect(results.first()).toBeVisible()
    const firsts = (await results.allInnerTexts()).slice(0, 4).map(t => t.split('\n')[0])
    expect(firsts).toEqual([
      'Maps: direction: d (default: njny · Entering the CBD)',
      'Hourly: direction: hd (default: e · Entering the CBD)',
      'Daily by mode: direction: md (default: e · Entering the CBD)',
      'Vehicles by sector: direction: sd (default: e · Entering the CBD)',
    ])
  })
})
