import { test, expect, type Page } from './fixtures'

/**
 * The SpeedDial (lower right). On a phone, a tap on its chevron opens it. An action closes it (use-kbd's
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
    await page.getByRole('button', { name: 'Cycle theme' }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await page.getByRole('button', { name: 'Show button text' }).tap()
    await expect(page.getByRole('button', { name: 'Show button icons' })).toBeVisible()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await page.getByRole('button', { name: 'Sources & credits' }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'false', T: 'l', creditsInView: true })
  })

  test('on a desktop, a button\'s tooltip adds the hotkey of the action it runs (use-kbd formats it per platform)', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'a phone shows no tooltips')
    await page.goto('/')
    // use-kbd's `isMac`: macOS draws "⇧T", Linux (CI) "Shift+T"
    const mac = await page.evaluate(() => {
      const platform = (navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform
      return platform ? platform === 'macOS' || platform === 'iOS' : /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)
    })
    const shift = mac ? '⇧' : 'Shift+'
    const sd = page.locator('.kbd-speed-dial')
    await page.locator('.kbd-speed-dial-chevron').hover()
    const tips: Record<string, string> = {}
    for (const [role, name] of [['link', 'GitHub'], ['button', 'Sources & credits'], ['button', 'Show button text'], ['button', 'Cycle theme']] as const) {
      await sd.getByRole(role, { name, exact: true }).hover()
      await expect(page.getByRole('tooltip')).toHaveCount(1)
      tips[name] = await page.getByRole('tooltip').innerText()
    }
    expect(tips).toEqual({
      'GitHub': 'GitHub',
      'Sources & credits': 'Sources & credits',
      'Show button text': `Show button text (${shift}I)`,
      'Cycle theme': `Cycle theme (${shift}T)`,
    })
  })
})
