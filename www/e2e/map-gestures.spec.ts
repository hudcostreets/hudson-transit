import type { CDPSession } from '@playwright/test'
import { test, expect, type Page } from './fixtures'

/**
 * The flow maps (`/`'s `#map`, `/nyc`'s `#nyc-flow-map`) pass page scrolls over them until clicked or tapped, with
 * MapLibre's hint held back once it can't help: `@rdub/deck-map`'s `focusToZoom`. These check hbt's wiring; deck-map's
 * own tests cover the timing. Their credits stay open throughout, even after a drag: hbt hides the (i) that would show
 * them again.
 */

const NYC = 'section#nyc-flow-map'
const NJ = 'section#map'
/** `/?fs=1`: the map alone, outside any section */
const FULLSCREEN = '.geo-sankey-fullscreen'

type State = {
  /** MapLibre's cooperative gestures: one finger and a plain scroll wheel `blocked`, or `on` (focused, or free) */
  gestures: 'blocked' | 'on'
  /** Whether MapLibre's hint has shown since `open` */
  hinted: boolean
  /** The frame's focus outline */
  focused: boolean
  /** The credits: `full` (always open), or MapLibre's compact control, `open` or `folded` into its (i), which hbt hides */
  credits: 'full' | 'open' | 'folded'
  /** The map's view in the URL (`lat_lng_zoom`), absent at the default view */
  ll: string | null
}

type Window_ = Window & { hinted?: boolean }

const state = (page: Page, root: string): Promise<State> => page.evaluate(root => {
  const map = document.querySelector<HTMLElement>(`${root} .maplibregl-map`)!
  let frame: HTMLElement | null = map
  while (frame && !frame.style.outline) frame = frame.parentElement
  const attrib = map.querySelector('.maplibregl-ctrl-attrib')!
  return {
    gestures: map.querySelector('.maplibregl-cooperative-gesture-screen') ? 'blocked' as const : 'on' as const,
    hinted: !!(window as Window_).hinted,
    focused: !!frame && frame.style.outline !== 'none',
    credits: !attrib.classList.contains('maplibregl-compact') ? 'full' as const
      : attrib.classList.contains('maplibregl-compact-show') ? 'open' as const : 'folded' as const,
    ll: new URLSearchParams(location.search).get('ll'),
  }
}, root)

/** Forget any hint shown so far */
const unhint = (page: Page) => page.evaluate(() => { (window as Window_).hinted = false })

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/**
 * Loads `url` once `root`'s map exists, and starts noting whether MapLibre's hint shows: its screen gets
 * `maplibregl-show`, without deck-map's inline `opacity: 0` holding it back. Noted as it happens, not read after a
 * delay, so that it holds however slowly a busy machine delivers a gesture.
 */
async function open(page: Page, url: string, root: string) {
  await page.goto(url)
  // Loaded, so that `focusToZoom` (attached in `onLoad`) is listening: MapLibre writes its credits once the style has
  // loaded, and its first tiles have come in once the network's idle. (The map can be made again before then, so
  // `root`, not the map, is what's watched.)
  await expect(page.locator(`${root} .maplibregl-ctrl-attrib-inner`)).toContainText('CARTO', { timeout: 20_000 })
  await page.waitForLoadState('networkidle')
  await page.evaluate(root => {
    const el = document.querySelector(root)!
    const w = window as Window_
    w.hinted = false
    new MutationObserver(() => {
      const screen = el.querySelector<HTMLElement>('.maplibregl-cooperative-gesture-screen')
      if (screen?.classList.contains('maplibregl-show') && screen.style.getPropertyValue('opacity') !== '0') w.hinted = true
    }).observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] })
  }, root)
  return center(page, root)
}

/** Centers `root`'s map in the viewport; returns the middle of its visible part */
async function center(page: Page, root: string) {
  const map = page.locator(`${root} .maplibregl-map`)
  await map.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  const box = (await map.boundingBox())!
  const vh = page.viewportSize()!.height
  const top = Math.max(box.y, 0), bottom = Math.min(box.y + box.height, vh)
  return { cx: box.x + box.width / 2, cy: (top + bottom) / 2 }
}

/** `ll` once the map has moved off its default view (`lat_lng_zoom`; both maps are around lower Manhattan) */
const MOVED = /^40\.\d{4}_-7[34]\.\d{4}_\d+\.\d{2}$/

/** Real touches (CDP `Input.dispatchTouchEvent`), as deck-map's tests use */
function finger(page: Page, cdp: CDPSession) {
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  return {
    /** One finger from (x, y) by (dx, dy), over 8 moves */
    async swipe(x: number, y: number, dx: number, dy: number) {
      await touch('touchStart', x, y)
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', x + dx * i / 8, y + dy * i / 8)
        await page.waitForTimeout(30)
      }
      await touch('touchEnd')
      await page.waitForTimeout(500)
    },
    /** Then a pause, so that a swipe next isn't MapLibre's tap-then-drag zoom */
    async tap(x: number, y: number) {
      await touch('touchStart', x, y)
      await touch('touchEnd')
      await page.waitForTimeout(700)
    },
  }
}

test.describe('Map gestures', () => {
  test.describe('by touch', () => {
    test.skip(({ isMobile }) => !isMobile, 'touches, on a phone')

    /**
     * The page scrolls and the map stays put: cooperative gestures are on. (`hinted: false` is weaker than it looks: in
     * headless Chromium MapLibre shows its touch hint only now and then, deck-map or not, so this passes on the old
     * code too. deck-map's own tests, in real Chrome, cover which touches hint.)
     */
    test('/nyc: an up swipe over the map scrolls the page, with no hint @phone', async ({ page, context, errors }) => {
      const touch = finger(page, await context.newCDPSession(page))
      const { cx, cy } = await open(page, '/nyc', NYC)
      await expect.poll(() => state(page, NYC)).toEqual({ gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: null })
      const y0 = await scrollY(page)
      await touch.swipe(cx, cy + 80, 0, -160)
      expect([await scrollY(page) > y0, await state(page, NYC)]).toEqual([
        true, { gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: null },
      ])
      expect(errors).toEqual([])
    })

    test('/: a tap focuses the map; one finger then pans it, leaving the credits open; scrolling on lets go @phone', async ({ page, context }) => {
      const touch = finger(page, await context.newCDPSession(page))
      const { cx, cy } = await open(page, '/', NJ)
      await expect.poll(() => state(page, NJ)).toEqual({ gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: null })
      // `focusToZoom` attaches in `onLoad`, which can follow the idle network: tap until it's listening
      await expect(async () => {
        await touch.tap(cx, cy)
        expect(await state(page, NJ)).toEqual({ gestures: 'on', hinted: false, focused: true, credits: 'full', ll: null })
      }).toPass({ timeout: 15_000 })
      await touch.swipe(cx - 70, cy, 140, 6)
      await expect.poll(async () => (await state(page, NJ)).ll, { timeout: 15_000 }).toMatch(MOVED)
      await page.evaluate(() => scrollBy(0, 200))
      await expect.poll(async () => (await state(page, NJ)).gestures).toBe('blocked')
      const after = await state(page, NJ)
      expect({ ...after, ll: MOVED.test(after.ll ?? '') }).toEqual({ gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: true })
    })
  })

  test.describe('credits', () => {
    for (const [url, root] of [['/', NJ], ['/nyc', NYC]] as const) {
      // The basemap's (MapLibre's own is in the footer: nothing asks for it on the map)
      test(`${url}: every credit shows, none under the map's panels @phone`, async ({ page }) => {
        await open(page, url, root)
        // Each link, and whether it's what's on top at its middle
        await expect.poll(() => page.evaluate(root => [...document.querySelectorAll(`${root} .maplibregl-ctrl-attrib-inner a`)].map(a => {
          const { x, y, width, height } = a.getBoundingClientRect()
          return [a.textContent, a.contains(document.elementFromPoint(x + width / 2, y + height / 2))]
        }), root)).toEqual([['OpenStreetMap', true], ['CARTO', true]])
      })
    }
  })

  for (const [url, root] of [['/', NJ], ['/nyc', NYC]] as const) {
    // MapLibre's `resize()` also stops any gesture under way: a wheel turn's zoom before its first frame, which on a slow
    // machine was every one while `/nyc` resized its map every 200 ms, for good
    test(`${url}: once drawn, the map's canvas is left alone @phone`, async ({ page }) => {
      await open(page, url, root)
      const writes = await page.evaluate(root => new Promise<number>(resolve => {
        const canvas = document.querySelector(`${root} canvas.maplibregl-canvas`)!
        let n = 0
        const observer = new MutationObserver(records => { n += records.length })
        observer.observe(canvas, { attributes: true, attributeFilter: ['width', 'height', 'style'] })
        setTimeout(() => { observer.disconnect(); resolve(n) }, 1000)
      }), root)
      expect(writes).toBe(0)
    })
  }

  test.describe('by mouse', () => {
    test.skip(({ isMobile }) => isMobile, 'a scroll wheel, on a desktop')

    /**
     * One wheel turn down over the map's middle (deck-map's `wheel.spec.ts` explains why one); whether the page scrolled
     * within 1.5 s (a busy machine can take a while to start the smooth scroll)
     */
    async function wheel(page: Page, cx: number, cy: number) {
      await page.mouse.move(cx, cy)
      const y0 = await scrollY(page)
      await page.mouse.wheel(0, 100)
      for (let t = 0; t < 1500; t += 100) {
        await page.waitForTimeout(100)
        if (await scrollY(page) > y0) return true
      }
      return false
    }

    test('/nyc: a wheel turn over the map scrolls the page and hints; after a click it zooms the map, and once let go, scrolls the page with no hint', async ({ page, errors }) => {
      const { cx, cy } = await open(page, '/nyc', NYC)
      await expect.poll(() => state(page, NYC)).toEqual({ gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: null })
      expect([await wheel(page, cx, cy), await state(page, NYC)]).toEqual([
        true, { gestures: 'blocked', hinted: true, focused: false, credits: 'full', ll: null },
      ])
      let at = await center(page, NYC)
      // `focusToZoom` attaches in `onLoad`, which can follow the idle network: click until it's listening
      await expect(async () => {
        await page.mouse.click(at.cx, at.cy)
        expect(await state(page, NYC)).toEqual({ gestures: 'on', hinted: true, focused: true, credits: 'full', ll: null })
      }).toPass({ timeout: 15_000 })
      // With the whole suite running, a wheel turn the map takes sometimes doesn't move it: turn until it does
      await expect(async () => {
        expect(await wheel(page, at.cx, at.cy)).toBe(false)
        await expect.poll(async () => (await state(page, NYC)).ll, { timeout: 3_000 }).toMatch(MOVED)
      }).toPass({ timeout: 20_000 })
      await page.evaluate(() => scrollBy(0, 200))
      await expect.poll(async () => (await state(page, NYC)).gestures).toBe('blocked')
      // Whoever clicked the map knows how: no hint again (MapLibre alone would show one on every wheel turn)
      await unhint(page)
      at = await center(page, NYC)
      const scrolled = await wheel(page, at.cx, at.cy)
      const after = await state(page, NYC)
      expect([scrolled, { ...after, ll: MOVED.test(after.ll ?? '') }]).toEqual([
        true, { gestures: 'blocked', hinted: false, focused: false, credits: 'full', ll: true },
      ])
      expect(errors).toEqual([])
    })

    test('/?fs=1: in fullscreen the map takes the wheel, with no hint and no focus outline', async ({ page }) => {
      const { cx, cy } = await open(page, '/?fs=1', FULLSCREEN)
      await expect.poll(() => state(page, FULLSCREEN)).toEqual({ gestures: 'on', hinted: false, focused: false, credits: 'full', ll: null })
      expect(await wheel(page, cx, cy)).toBe(false)
      await expect.poll(async () => (await state(page, FULLSCREEN)).ll, { timeout: 15_000 }).toMatch(MOVED)
      expect((await state(page, FULLSCREEN)).hinted).toBe(false)
    })
  })
})
