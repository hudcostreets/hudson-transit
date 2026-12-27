import { test, expect, type Page } from './fixtures'

/** Toggles (`tk-toggle`, through `components/Toggle.tsx`): rows of radios showing icons or text site-wide (Shift+I),
 *  each icon named by its tip; disabled options that keep their tips; and the on/off `ToggleButton`s. */

const params = (page: Page) => Object.fromEntries([...new URL(page.url()).searchParams].filter(([k]) => k !== 'p'))
const reverse = (page: Page) => page.locator('section#reverse')
const radio = (page: Page, name: string) => reverse(page).getByRole('radio', { name, exact: true })
const tip = (page: Page) => page.getByRole('tooltip')
/** Each option of `/history` #reverse's "Group by" row: [name, checked, showing its icon]. */
const groupBy = (page: Page) => reverse(page).getByRole('group', { name: 'Group by' })
  .locator('.tk-tg-option').evaluateAll(ls => ls.map(l => [
    l.textContent, (l.querySelector('input') as HTMLInputElement).checked, l.hasAttribute('data-icon'),
  ]))

test.describe('Toggles', () => {
  test('Shift+I switches every toggle between icons and text, and a reload keeps it', async ({ page, errors }) => {
    await page.goto('/history')
    await expect.poll(() => groupBy(page)).toEqual([['By mode', true, true], ['By sector', false, true]])
    await page.keyboard.press('Shift+I')
    await expect.poll(() => groupBy(page)).toEqual([['By mode', true, false], ['By sector', false, false]])
    await page.reload()
    await expect.poll(() => groupBy(page)).toEqual([['By mode', true, false], ['By sector', false, false]])
    expect(errors).toEqual([])
  })

  test('a second tab follows the icons/text setting', async ({ page, context }) => {
    await page.goto('/history')
    const other = await context.newPage()
    await other.goto('/history')
    await expect.poll(() => groupBy(other)).toEqual([['By mode', true, true], ['By sector', false, true]])
    await page.keyboard.press('Shift+I')
    await expect.poll(() => groupBy(other)).toEqual([['By mode', true, false], ['By sector', false, false]])
  })

  test('arrow keys move along a row and pick; the picked icon\'s tip names it', async ({ page }) => {
    await page.goto('/history')
    await radio(page, 'By mode').focus()
    await page.keyboard.press('ArrowRight')
    await expect(radio(page, 'By sector')).toBeChecked()
    await expect(tip(page)).toHaveText('By the sector they left through')
    await expect.poll(() => params(page)).toEqual({ ob: 's' })
  })

  test('arrow keys reach a disabled option, which shows why it\'s off but can\'t be picked', async ({ page }) => {
    await page.goto('/history')
    await radio(page, 'Lines').click()
    const inside = radio(page, 'Inside')
    await expect(inside).toHaveAttribute('aria-disabled', 'true')
    await expect(radio(page, 'No labels')).toBeChecked()
    // A key press, not the click above, makes the next focus a keyboard one, which opens tips
    await radio(page, 'No labels').focus()
    await page.keyboard.press('ArrowRight')
    await expect(inside).toBeFocused()
    await expect(tip(page)).toHaveText('Values inside bars (where they fit): lines have no value labels')
    await expect(inside).not.toBeChecked()
    await expect(radio(page, 'No labels')).toBeChecked()
    // `force`: Playwright otherwise waits for an `aria-disabled` control to be enabled before clicking it
    await inside.locator('..').click({ force: true })
    await expect(inside).not.toBeChecked()
    await expect.poll(() => params(page)).toEqual({ om: 'l' })
  })

  test('the annotations button switches, following icons/text; ▶ stays an icon', async ({ page }) => {
    test.slow()
    await page.goto('/')
    const chart = page.locator('section#chart')
    const annotations = chart.getByRole('button', { name: 'Annotations', exact: true })
    const play = page.locator('section#map').getByRole('button', { name: 'Play through the years', exact: true })
    /** [pressed, showing its icon, text] */
    const state = () => annotations.evaluate(b => [b.getAttribute('aria-pressed'), b.hasAttribute('data-icon'), b.textContent])
    expect(await state()).toEqual(['true', true, '\u{1F4DD}Annotations'])
    await annotations.click()
    await expect.poll(() => params(page)).toEqual({ A: '' })
    expect(await state()).toEqual(['false', true, '\u{1F4DD}Annotations'])
    await page.keyboard.press('Shift+I')
    await expect.poll(state).toEqual(['false', false, 'Annotations'])
    await expect(play).toHaveAttribute('data-icon')
  })
})
