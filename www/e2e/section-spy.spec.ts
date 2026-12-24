import { test, expect, pathAndQuery, type Page } from './fixtures'
import { PAGE_SECTIONS } from '../src/lib/sections'

/**
 * The section spy (`useSectionSpy`, param mode; `src/lib/sections.ts`): the section in view is named in `?p=`, which
 * reaches the server, so a link to a plot unfurls with that plot's title. Opening a `?p=` link lands on that section.
 */

/** Where a section sits: `parked` at its `scroll-margin-top` (0.5rem, give or take a pixel) below the viewport top,
 *  or, for a section too near the page's end to reach that, `bottom` (scrolled all the way, section in view). */
const placement = (page: Page, id: string) => page.evaluate(id => {
  const el = document.getElementById(id)
  if (!el) return 'not rendered'
  const top = el.getBoundingClientRect().top
  const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight
  return top >= 6 && top <= 10 ? 'parked' : atBottom && top > 10 && top < window.innerHeight ? 'bottom' : `top ${Math.round(top)}`
}, id)

/** Each page's last section sits at the bottom (the page ends before it can park); the rest park. */
const LAST = new Set<string | undefined>(Object.values(PAGE_SECTIONS).map(ss => ss.at(-1)?.id))

async function expectLanded(page: Page, id: string) {
  await expect.poll(() => placement(page, id), { timeout: 20_000 }).toBe(LAST.has(id) ? 'bottom' : 'parked')
}

test.describe('Section spy', () => {
  for (const [path, page_] of [['/nyc', 'nyc'], ['/history', 'history']] as const) {
    for (const { id, code } of PAGE_SECTIONS[page_].slice(1)) {
      test(`${path}?p=${code} lands on #${id}`, async ({ page }) => {
        await page.goto(`${path}?p=${code}`)
        await expectLanded(page, id)
        expect(pathAndQuery(page)).toBe(`${path}?p=${code}`)
      })
    }
  }

  test('an older `?p=<id>` link becomes `?p=<code>`, keeping other params, and lands', async ({ page }) => {
    await page.goto('/nyc?hd=l&p=hourly')
    await expect.poll(() => pathAndQuery(page), { timeout: 20_000 }).toBe('/nyc?hd=l&p=h')
    await expectLanded(page, 'hourly')
  })

  test('scrolling names the section in view, and clears it back at the top', async ({ page }) => {
    await page.goto('/history')
    await expect(page.locator('#crowding .pltly-svg-plot')).toBeVisible()
    for (const { id, code } of PAGE_SECTIONS.history.slice(1)) {
      await page.evaluate(id => document.getElementById(id)!.scrollIntoView(), id)
      await expect.poll(() => pathAndQuery(page)).toBe(`/history?p=${code}`)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => pathAndQuery(page)).toBe('/history')
  })

  test('`p 1`…`p 6` jump to /nyc\'s sections', async ({ page }) => {
    await page.goto('/nyc')
    await expect(page.locator('#peak .pltly-svg-plot')).toBeVisible()
    for (const [i, { id, code }] of [...PAGE_SECTIONS.nyc.entries()].reverse()) {
      await page.keyboard.press('p')
      await page.keyboard.press(String(i + 1))
      await expectLanded(page, id)
      await expect.poll(() => pathAndQuery(page)).toBe(`/nyc?p=${code}`)
    }
  })
})
