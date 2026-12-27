import { test, expect, type Page } from './fixtures'

/** `/history`'s #crowding pickers (`tk-multi-select`, through `components/MultiSelect.tsx`): "only", the locked last
 *  item, and the keyboard. */

const params = (page: Page) => Object.fromEntries([...new URL(page.url()).searchParams].filter(([k]) => k !== 'p'))
const modes = (page: Page) => page.locator('section#crowding').getByRole('button', { name: /^Modes: / })
/** The list is in a portal under `<body>`, not inside the section */
const list = (page: Page) => page.getByRole('dialog', { name: 'Modes' })
/** Each mode's row: [name, checked, disabled] */
const rows = (page: Page) => list(page).getByRole('checkbox').evaluateAll(cs => cs.map(c => [
  c.closest('label')!.textContent, (c as HTMLInputElement).checked, (c as HTMLInputElement).disabled,
]))

test.describe('Multi-select', () => {
  test('"only" picks one mode, which then can\'t be unchecked; Escape closes the list and refocuses its button', async ({ page, errors }) => {
    test.slow()
    await page.goto('/history')
    await expect(modes(page)).toHaveAccessibleName('Modes: All Modes')
    await modes(page).click()
    await list(page).getByRole('button', { name: 'Only Bus', exact: true }).click()
    await expect.poll(() => params(page)).toEqual({ cm: 'b' })
    await expect(modes(page)).toHaveAccessibleName('Modes: Bus')
    expect(await rows(page)).toEqual([
      ['All Modes', false, false],
      ['Subway & PATH', false, false],
      ['Rail', false, false],
      ['Bus', true, true],
      ['Ferry', false, false],
      ['Tram', false, false],
    ])
    await page.keyboard.press('Escape')
    await expect(list(page)).toHaveCount(0)
    await expect(modes(page)).toBeFocused()
    expect(errors).toEqual([])
  })
})
