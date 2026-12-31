import { test, expect, type Page } from './fixtures'

/**
 * The SpeedDial (lower right). On a phone, a tap on its chevron opens it. An action closes it (use-kbd's
 * `closeOnAction`), but for those meant to be pressed again, "Cycle theme" and the button style (`keepOpen`).
 * Actions are found by label, not role: they're buttons, a link, and (in a coming use-kbd) menu items.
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
    const sd = page.locator('.kbd-speed-dial')
    // Top to bottom; use-kbd adds "Shortcuts" and "Hide button" (`movable`)
    const items = await sd.getByRole('menuitem').evaluateAll(es => es.map(e => e.getAttribute('aria-label')))
    expect(items.reverse()).toEqual(['Hide button', 'Show button text', 'Cycle theme', 'Sources & credits', 'GitHub', 'Shortcuts'])
    await sd.getByLabel('Cycle theme', { exact: true }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await sd.getByLabel('Show button text', { exact: true }).tap()
    await expect(sd.getByLabel('Show button icons', { exact: true })).toBeVisible()
    await expect.poll(() => dial(page)).toEqual({ open: 'true', T: 'l', creditsInView: false })
    await sd.getByLabel('Sources & credits', { exact: true }).tap()
    await expect.poll(() => dial(page)).toEqual({ open: 'false', T: 'l', creditsInView: true })
  })

  test('on a desktop, an open tooltip follows a label its click changes, and adds the hotkey of the action its button runs (use-kbd formats it per platform)', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'a phone shows no tooltips')
    await page.goto('/')
    // use-kbd's `isMac`: macOS draws "⇧T" and "⌘K", Linux (CI) "Shift+T" and "Ctrl+K" (the palette's `mod+k`)
    const mac = await page.evaluate(() => {
      const platform = (navigator as Navigator & { userAgentData?: { platform: string } }).userAgentData?.platform
      return platform ? platform === 'macOS' || platform === 'iOS' : /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)
    })
    const [shift, mod] = mac ? ['⇧', '⌘'] : ['Shift+', 'Ctrl+']
    const sd = page.locator('.kbd-speed-dial')
    const tip = page.getByRole('tooltip')
    // Hover opens the dial; a click on its chevron pins it open, and the tip, still open, follows the chevron's label
    const chevron = page.locator('.kbd-speed-dial-chevron')
    await chevron.hover()
    await expect(tip).toHaveText('Keep actions open')
    await chevron.click()
    await expect(tip).toHaveText('Collapse actions')
    const tips: Record<string, string> = {}
    for (const name of ['Open command palette', 'GitHub', 'Sources & credits', 'Cycle theme', 'Show button text']) {
      await sd.getByLabel(name, { exact: true }).hover()
      await expect(tip).toHaveCount(1)
      tips[name] = await tip.innerText()
    }
    expect.soft(tips).toEqual({
      'Open command palette': `Open command palette (${mod}K)`,
      'GitHub': 'GitHub',
      'Sources & credits': 'Sources & credits',
      'Cycle theme': `Cycle theme (${shift}T)`,
      'Show button text': `Show button text (${shift}I)`,
    })
    // Still hovered: a click flips the button style, and the tip follows its new label
    await sd.getByLabel('Show button text', { exact: true }).click()
    await expect(tip).toHaveText(`Show button icons (${shift}I)`)
  })
})
