import { test, expect, type Page } from './fixtures'

/** Tips (`tk-tooltip`, through `components/Tooltip.tsx`): on hover and on keyboard focus, closed by Escape, in the
 *  theme's colors. Mostly on `/history`, which has no maps to draw in software WebGL. */

const reverse = (page: Page) => page.locator('section#reverse')
const bySector = (page: Page) => reverse(page).getByRole('radio', { name: 'By sector', exact: true })
/** A toggle option's `<label>`, which the radio lies invisibly over, and which takes its tip */
const label = (page: Page) => bySector(page).locator('..')
const tip = (page: Page) => page.getByRole('tooltip')

/** The tip's background, text and border colors, opened by hovering the "By sector" icon. */
async function tipColors(page: Page) {
  await label(page).hover()
  await expect(tip(page)).toHaveText('By the sector they left through')
  const colors = await tip(page).evaluate(t => { const s = getComputedStyle(t); return [s.backgroundColor, s.color, s.borderTopColor] })
  await page.mouse.move(0, 0)
  await expect(tip(page)).toHaveCount(0)
  return colors
}

test.describe('Tips', () => {
  test('an icon\'s tip names it on hover, describes it, and goes when the pointer leaves', async ({ page, errors }) => {
    await page.goto('/history')
    await label(page).hover()
    await expect(tip(page)).toHaveText('By the sector they left through')
    // The tip describes the radio, which a screen reader announces, not the label it lies over
    await expect(bySector(page)).toHaveAccessibleDescription('By the sector they left through')
    await expect(bySector(page)).toHaveAttribute('aria-describedby', (await tip(page).getAttribute('id'))!)
    await expect(label(page)).not.toHaveAttribute('aria-describedby')
    await page.mouse.move(0, 0)
    await expect(tip(page)).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('keyboard focus opens a tip, and Escape closes it', async ({ page }) => {
    await page.goto('/history')
    await bySector(page).focus()
    await expect(tip(page)).toHaveText('By the sector they left through')
    await page.keyboard.press('Escape')
    await expect(tip(page)).toHaveCount(0)
  })

  test('an abbreviation in a heading explains itself, by hover or keyboard', async ({ page }) => {
    await page.goto('/history')
    const hub = reverse(page).locator('h2 abbr')
    await hub.hover()
    await expect(tip(page)).toHaveText('Manhattan below 60th St')
    await page.mouse.move(0, 0)
    await expect(tip(page)).toHaveCount(0)
    await hub.focus()
    await expect(tip(page)).toHaveText('Manhattan below 60th St')
  })

  test('▶\'s tip names its key', async ({ page }) => {
    test.slow()
    await page.goto('/nyc')
    await page.locator('section#hourly').getByRole('button', { name: 'Play through the years' }).focus()
    await expect(tip(page)).toHaveText('Play through the years (y)')
  })

  test('the tips follow the theme', async ({ page }) => {
    await page.goto('/history')
    const dark = await tipColors(page)
    await page.goto('/history?T=l')
    const light = await tipColors(page)
    expect([dark, light]).toEqual([
      ['rgb(30, 42, 69)', 'rgb(224, 224, 224)', 'rgb(74, 111, 165)'],
      ['rgb(255, 255, 255)', 'rgb(51, 51, 51)', 'rgb(187, 187, 187)'],
    ])
  })
})
