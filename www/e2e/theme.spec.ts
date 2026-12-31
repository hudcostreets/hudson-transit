import { test, expect, type Page } from './fixtures'

/**
 * The site theme (`?T=`, `lib/theme.ts`): dark (default) → light → system → dark, from Shift+T or SpeedDial's
 * "Cycle theme". It sets `<html data-theme>`, and the plots follow. The browser prefers light here, so "system"
 * reads as light.
 */

test.use({ colorScheme: 'light' })

const DARK_INK = '#e4e4e4'
const LIGHT_INK = '#212529'

const state = (page: Page) => page.evaluate(() => ({
  T: new URL(location.href).searchParams.get('T'),
  theme: document.documentElement.getAttribute('data-theme'),
  plotInk: (window as unknown as { figureOf(el: Element | null): { layout: { font?: { color?: string } } } | undefined })
    .figureOf(document.querySelector('#hourly .pltly-svg-plot'))?.layout.font?.color,
}))

test.describe('Theme', () => {
  test('Shift+T cycles dark → light → system → dark, and the plots follow', async ({ page }) => {
    await page.goto('/nyc')
    await expect(page.locator('#hourly .pltly-svg-plot')).toBeVisible()
    const seen = [await state(page)]
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Shift+T')
      await expect.poll(() => state(page).then(s => s.theme)).not.toBe(seen.at(-1)!.theme)
      await expect.poll(() => state(page).then(s => s.plotInk)).toBe(i === 2 ? DARK_INK : LIGHT_INK)
      seen.push(await state(page))
    }
    expect(seen).toEqual([
      { T: null, theme: 'dark', plotInk: DARK_INK },
      { T: 'l', theme: 'light', plotInk: LIGHT_INK },
      { T: 's', theme: 'system', plotInk: LIGHT_INK },
      { T: null, theme: 'dark', plotInk: DARK_INK },
    ])
  })

  test('SpeedDial\'s "Cycle theme" sets `?T=l`', async ({ page }) => {
    await page.goto('/nyc')
    await expect(page.locator('#hourly .pltly-svg-plot')).toBeVisible()
    await page.locator('.kbd-speed-dial-chevron').hover()
    await page.locator('.kbd-speed-dial').getByLabel('Cycle theme', { exact: true }).click()
    await expect.poll(() => state(page)).toEqual({ T: 'l', theme: 'light', plotInk: LIGHT_INK })
  })
})
