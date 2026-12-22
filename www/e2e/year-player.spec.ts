import { test, expect, type Page } from './fixtures'

/**
 * The year player (`lib/year-player.ts`): ▶ beside each year control plays one page-wide timeline through `?y=`,
 * 900 ms a year, looping; `y` plays / pauses, `[` / `]` step. The latest year is the default, so it leaves `?y=`
 * out of the URL. Runs on Playwright's fake clock, which also fakes `requestAnimationFrame`: each step replays ~1 s
 * of map and chart frames in software WebGL, so tests take a few steps each.
 */

const STEP_MS = 900

/** `?y=`, or `latest` when absent. */
const year = (page: Page) => new URL(page.url()).searchParams.get('y') ?? 'latest'

const sliders = (page: Page) => page.getByRole('slider', { name: 'Year' })
const sliderValues = (page: Page) => sliders(page).evaluateAll(ss => ss.map(s => (s as HTMLInputElement).value))
const playPressed = (page: Page) =>
  page.getByRole('button', { name: /^(Play through the years|Pause)$/ }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-pressed')))

/** Stop the installed clock, which otherwise keeps pace with the wall clock: from here only `runFor` moves it. (Its
 *  target has to stay ahead of the still-running clock until the call lands; nothing is playing yet.) */
async function pause(page: Page) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 5_000))
}

/** React commits on the scheduler's `MessageChannel`, which the fake clock doesn't run, so each read polls. */
const expectYear = (page: Page, want: string) => expect.poll(() => year(page)).toBe(want)

test.describe('Year player', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install()
    await page.goto('/nyc')
    await expect(sliders(page)).toHaveCount(2)
    await pause(page)
  })

  test('▶ at the latest year restarts from 2014 and steps a year at a time; both sliders follow', async ({ page }) => {
    expect(await playPressed(page)).toEqual(['false', 'false'])
    await page.locator('section#hourly').getByRole('button', { name: 'Play through the years' }).click()
    await expectYear(page, '2014')
    await expect.poll(() => playPressed(page)).toEqual(['true', 'true'])
    await page.clock.runFor(STEP_MS)
    await expectYear(page, '2015')
    await expect.poll(() => sliderValues(page)).toEqual(['2015', '2015'])
  })

  test('from the last years, it loops back to 2014', async ({ page }) => {
    await page.keyboard.press('[')
    await page.keyboard.press('[')
    await expectYear(page, '2022')
    await page.locator('section#nyc-flow-map').getByRole('button', { name: 'Play through the years' }).click()
    await expect.poll(() => playPressed(page)).toEqual(['true', 'true'])
    for (const want of ['2023', 'latest', '2014']) {
      await page.clock.runFor(STEP_MS)
      await expectYear(page, want)
    }
  })

  test('`y` plays and pauses; `[` / `]` step a year', async ({ page }) => {
    await page.keyboard.press('y')
    await expect.poll(() => playPressed(page)).toEqual(['true', 'true'])
    await page.clock.runFor(STEP_MS)
    await expectYear(page, '2015')
    await page.keyboard.press('y')
    await expect.poll(() => playPressed(page)).toEqual(['false', 'false'])
    await page.clock.runFor(STEP_MS)
    await expectYear(page, '2015')
    await page.keyboard.press(']')
    await expectYear(page, '2016')
    await page.keyboard.press(']')
    await expectYear(page, '2017')
    await page.keyboard.press('[')
    await expectYear(page, '2016')
    await expect.poll(() => sliderValues(page)).toEqual(['2016', '2016'])
  })
})
