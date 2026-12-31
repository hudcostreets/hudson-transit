import { test, expect, type Page } from './fixtures'

/**
 * The SpeedDial (lower right) on a phone: a tap on its chevron opens it. An action closes it (use-kbd's
 * `closeOnAction`), but for those meant to be pressed again, "Cycle theme" and the button style (`keepOpen`).
 */

const dial = (page: Page) => page.evaluate(() => ({
  open: document.querySelector('.kbd-speed-dial-chevron')?.getAttribute('aria-expanded'),
  T: new URL(location.href).searchParams.get('T'),
  creditsInView: (() => {
    const r = document.getElementById('credits')!.getBoundingClientRect()
    return r.top >= 0 && r.bottom <= innerHeight
  })(),
}))

test.describe('SpeedDial', () => {
  test('on a phone, "Cycle theme" and the button style work and leave the dial open; "Sources & credits" closes it and scrolls to them @phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a tap opens the dial on a phone; a desktop\'s opens on hover')
    await page.goto('/')
    await page.locator('.kbd-speed-dial-chevron').tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: null, creditsInView: false })
    await page.getByRole('button', { name: 'Cycle theme (Shift+T)' }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await page.getByRole('button', { name: 'Show button text (Shift+I)' }).tap()
    await expect(page.getByRole('button', { name: 'Show button icons (Shift+I)' })).toBeVisible()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await page.getByRole('button', { name: 'Sources & credits' }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'false', T: 'l', creditsInView: true })
  })
})
