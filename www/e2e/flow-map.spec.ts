import { test, expect, type Page } from './fixtures'

/**
 * The flow maps (`/`'s NJ→NY crossings, `/nyc`'s CBD flows): their subtitles follow direction, time period and
 * year, from the URL or the map's own controls.
 */

const subtitle = (page: Page, section: string) => page.locator(`section#${section} .chart-subtitle`).first()

test.describe('Flow maps', () => {
  const VIEWS: [string, string, string][] = [
    ['map', '/', 'NJ→NY, 8-9am, 2024'],
    ['map', '/?d=nynj', 'NY→NJ, 5-6pm, 2024'],
    ['map', '/?t=1d', 'NJ→NY, 24hr, 2024'],
    ['map', '/?y=2019', 'NJ→NY, 8-9am, 2019'],
    ['nyc-flow-map', '/nyc', 'Entering CBD, 8-9am, 448k total · 2024'],
    ['nyc-flow-map', '/nyc?d=nynj&t=3h', 'Leaving CBD, 4-7pm, 1.00M total · 2024'],
    ['nyc-flow-map', '/nyc?y=2019', 'Entering CBD, 8-9am, 616k total · 2019'],
  ]
  for (const [section, url, want] of VIEWS) {
    test(`${url} #${section}: “${want}”`, async ({ page, errors }) => {
      await page.goto(url)
      await expect(subtitle(page, section)).toHaveText(want)
      await expect(page.locator(`section#${section} canvas.maplibregl-canvas`)).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('/: the map\'s own toggles change its subtitle @phone', async ({ page }) => {
    await page.goto('/')
    const map = page.locator('section#map')
    await map.getByRole('radio', { name: 'NY→NJ', exact: true }).click()
    await expect(subtitle(page, 'map')).toHaveText('NY→NJ, 5-6pm, 2024')
    await map.getByRole('radio', { name: 'day', exact: true }).click()
    await expect(subtitle(page, 'map')).toHaveText('NY→NJ, 24hr, 2024')
  })

  test('/nyc: the flow map\'s toggles change its subtitle @phone', async ({ page }) => {
    await page.goto('/nyc')
    const map = page.locator('section#nyc-flow-map')
    await map.getByRole('radio', { name: 'Leaving', exact: true }).click()
    await map.getByRole('radio', { name: '3hr', exact: true }).click()
    await expect(subtitle(page, 'nyc-flow-map')).toHaveText('Leaving CBD, 4-7pm, 1.00M total · 2024')
  })

  test('/nyc: a corridor opens its sector, an arrow per crossing; "All corridors" comes back to the whole view @phone', async ({ page }) => {
    await page.goto('/nyc')
    const map = page.locator('section#nyc-flow-map')
    /** The arrows' labels (their groups' ids), and the URL's params but `?p=` */
    const shown = async () => ({
      labels: (await map.locator('[data-label]').evaluateAll(els => els.map(e => e.getAttribute('data-label')))).sort(),
      params: Object.fromEntries([...new URL(page.url()).searchParams].filter(([k]) => k !== 'p')),
    })
    const CORRIDORS = [
      '60-east', '60-west', 'bk-battery', 'bk-bb', 'bk-l', 'bk-mb', 'bk-wb', 'nj-amtrak', 'nj-ferry', 'nj-holland',
      'nj-lincoln', 'nj-path-dn', 'nj-path-up', 'qn-59', 'qn-midtown', 'qn-tubes', 'si-ferry',
    ]
    await expect.poll(shown).toEqual({ labels: CORRIDORS, params: {} })
    await map.locator('[data-label="bk-mb"]').click()
    await expect.poll(shown).toEqual({
      labels: [
        'bk-battery', 'bk-bb', 'bk-canarsie', 'bk-clark', 'bk-cranberry', 'bk-joralemon', 'bk-mb', 'bk-mb-bd', 'bk-mb-nq',
        'bk-montague', 'bk-rutgers', 'bk-wb',
      ],
      params: { sec: 'bk' },
    })
    // Back to the whole view, not the sector's left in `ll=`
    await map.getByRole('button', { name: /All corridors/ }).click()
    await expect.poll(shown).toEqual({ labels: CORRIDORS, params: {} })
  })

  /** `/`'s map: its height, and whether its labels sit inside it and above its "Total" panel (null till drawn) */
  const layout = (page: Page) => page.locator('section#map').evaluate(sec => {
    const mapEl = sec.querySelector('.maplibregl-map'), panelEl = sec.querySelector('.geo-sankey-panel')
    if (!mapEl || !panelEl) return null
    const map = mapEl.getBoundingClientRect()
    const panel = panelEl.getBoundingClientRect()
    const labels = [...sec.querySelectorAll('.geo-sankey-inline-label')].map(e => e.getBoundingClientRect())
    return {
      height: Math.round(map.height),
      labels: labels.length,
      inside: labels.every(r => r.top >= map.top && r.right <= map.right),
      abovePanel: labels.every(r => r.bottom <= panel.top),
    }
  })

  test('/: on a phone, the map is just tall enough for its arrows, their labels, and the panel under them @phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'a phone\'s width sets the zoom')
    await page.goto('/')
    await expect.poll(() => layout(page).then(l => l && { ...l, height: 0 }), { timeout: 20_000 })
      .toEqual({ height: 0, labels: 8, inside: true, abovePanel: true })
    // Pixel 7 (412×839): 434px here, 455 on CI's Linux, whose fonts' wider labels zoom the map out less; 80vh (671px)
    // left the content in a band across its middle
    const { height } = (await layout(page))!
    expect(height).toBeLessThan(520)
  })

  /** The gutters left and right of `/`'s arrows and their labels, inside its map: the labels' from their boxes, the
   *  arrows' from the map's saturated pixels, with the labels, their leaders, the panel and controls hidden (null till
   *  the arrows are drawn) */
  const gutters = async (page: Page) => {
    const sec = page.locator('section#map')
    const lis = await sec.evaluate(sec => {
      const map = sec.querySelector('.maplibregl-map')!.getBoundingClientRect()
      const rects = [...sec.querySelectorAll('.geo-sankey-inline-label')].map(e => e.getBoundingClientRect())
      return { width: map.width, left: Math.min(...rects.map(r => r.left)) - map.left, right: Math.max(...rects.map(r => r.right)) - map.left }
    })
    const hide = await page.addStyleTag({ content: 'section#map :is(.maplibregl-marker, .geo-sankey-panel, .maplibregl-ctrl) { visibility: hidden !important }' })
    const png = await sec.locator('.maplibregl-map').screenshot()
    await hide.evaluate(e => (e as Element).remove())
    const arrows = await page.evaluate(async ([b64, width]) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const canvas = new OffscreenCanvas(img.width, img.height)
      const g = canvas.getContext('2d')!
      g.drawImage(img, 0, 0)
      const { data } = g.getImageData(0, 0, img.width, img.height)
      // Columns with a few saturated pixels: the arrows' colors, on a gray basemap
      const cols = Array.from({ length: img.width }, (_, x) => {
        let n = 0
        for (let y = 0; y < img.height; y++) {
          const i = 4 * (y * img.width + x)
          const hi = Math.max(data[i], data[i + 1], data[i + 2]), lo = Math.min(data[i], data[i + 1], data[i + 2])
          if (hi - lo > 50 && hi > 80) n++
        }
        return n >= 2
      })
      const scale = img.width / width
      return cols.includes(true) ? { left: cols.indexOf(true) / scale, right: (cols.lastIndexOf(true) + 1) / scale } : null
    }, [png.toString('base64'), lis.width] as const)
    return arrows && { left: Math.min(lis.left, arrows.left), right: lis.width - Math.max(lis.right, arrows.right) }
  }

  // Phones' widths set the zoom (the composition spans the map, `PAD` either side); desktops' heights do
  for (const [url, dir] of [['/', 'NJ→NY'], ['/?d=nynj', 'NY→NJ']]) {
    test(`${url}: by default, the map centers its arrows and their labels (${dir}) @phone`, async ({ page }) => {
      await page.goto(url)
      await expect.poll(() => layout(page).then(l => l?.labels), { timeout: 20_000 }).toBe(8)
      // The arrows draw a frame or more after the labels, and the view can still move: on Linux, the page's scrollbar
      // appears as its sections draw, narrowing the map, which re-centers. Wait for two readings that agree.
      let prev: Awaited<ReturnType<typeof gutters>> = null
      await expect.poll(async () => {
        const g = await gutters(page)
        const settled = !!g && !!prev && Math.abs(g.left - prev.left) < 2 && Math.abs(g.right - prev.right) < 2
        prev = g
        return settled
      }, { timeout: 20_000, intervals: [300] }).toBe(true)
      const { left, right } = prev!
      const msg = `gutters ${left.toFixed(0)}, ${right.toFixed(0)}`
      expect(Math.min(left, right), msg).toBeGreaterThanOrEqual(10)
      expect(Math.abs(left - right), msg).toBeLessThanOrEqual(12)
    })
  }

  /** `/`'s labels, and the operator logos and rows in them and in its panel legend */
  const labelParts = (page: Page) => page.locator('section#map').evaluate(sec => ({
    labels: sec.querySelectorAll('.geo-sankey-inline-label').length,
    logos: sec.querySelectorAll('.geo-sankey-inline-label img').length,
    rows: sec.querySelectorAll('.geo-sankey-inline-label .li-row').length,
    panelLogos: sec.querySelectorAll('.geo-sankey-panel-row img').length,
  }))

  // 9 logos: Port Authority's on Lincoln's and Holland's 4, NJ Transit's and Amtrak's, PATH's 2, NY Waterway's
  test('/: on a phone, the map\'s labels leave out operator logos, which its panel legend keeps; `lb` picks a layout @phone', async ({ page, isMobile }) => {
    const none = { labels: 0, logos: 0, rows: 0, panelLogos: 0 }
    await page.goto('/')
    await expect.poll(() => labelParts(page), { timeout: 20_000 }).toEqual({ ...none, labels: 8, logos: isMobile ? 0 : 9 })
    await page.goto('/?lb=2')
    await expect.poll(() => labelParts(page), { timeout: 20_000 }).toEqual({ ...none, labels: 8, logos: 9, rows: 16 })
    await page.goto(isMobile ? '/?lb=r' : '/?lb=b')
    await expect.poll(() => labelParts(page), { timeout: 20_000 }).toEqual({ ...none, labels: 8, logos: isMobile ? 9 : 0 })
    await page.goto('/?il=0')
    await expect.poll(() => labelParts(page), { timeout: 20_000 }).toEqual({ ...none, panelLogos: 9 })
  })

  // A view panned 200px right of the default, which put the labels past the map's right edge: all 8 on a Pixel 7,
  // 3 on a desktop
  test('/: once a pan takes its labels toward the map\'s right edge, they slide left to stay inside it @phone', async ({ page, isMobile }) => {
    await page.goto(isMobile ? '/?ll=40.7378_-74.0441_11.01' : '/?ll=40.7442_-74.0381_12.62')
    const labels = () => page.locator('section#map').evaluate(sec => {
      const mapEl = sec.querySelector('.maplibregl-map')
      if (!mapEl) return null
      const map = mapEl.getBoundingClientRect()
      const rects = [...sec.querySelectorAll('.geo-sankey-inline-label')].map(e => e.getBoundingClientRect())
      return {
        labels: rects.length,
        inside: rects.every(r => r.left >= map.left && r.right <= map.right),
        // From the map's right edge to the rightmost label's
        margin: Math.round(map.right - Math.max(...rects.map(r => r.right))),
      }
    })
    await expect.poll(labels, { timeout: 20_000 }).toEqual({ labels: 8, inside: true, margin: 6 })
  })

  /** `/`'s labels' edges (left, top, right, bottom), in px from its map's top left */
  const labelEdges = (page: Page) => page.locator('section#map').evaluate(sec => {
    const map = sec.querySelector('.maplibregl-map')?.getBoundingClientRect()
    if (!map) return []
    return [...sec.querySelectorAll('.geo-sankey-inline-label')].map(e => {
      const r = e.getBoundingClientRect()
      return [r.left - map.left, r.top - map.top, r.right - map.left, r.bottom - map.top]
    })
  })
  const ll = (page: Page) => new URL(page.url()).searchParams.get('ll')

  // react-map-gl applies a new view to the map only while it isn't moving, so a drag's last move, which renders while
  // it still is, never reached it: the map stayed that move (here 50px) behind its URL, and its labels' slide with it
  test('/: after a drag, the map shows the view in its URL @phone', async ({ page }) => {
    await page.goto('/')
    await expect.poll(() => labelEdges(page).then(e => e.length), { timeout: 20_000 }).toBe(8)
    const b = (await page.locator('section#map canvas.maplibregl-canvas').boundingBox())!
    const x = b.x + b.width / 3, y = b.y + b.height * 0.8
    await page.mouse.move(x, y)
    await page.mouse.down()
    // A pause after each move: the drag ends at rest, with no inertia to move the map again after it
    for (const dx of [50, 100, 150, 200]) {
      await page.mouse.move(x + dx, y)
      await page.waitForTimeout(300)
    }
    await page.mouse.up()
    await page.waitForTimeout(500)
    const dragged = await labelEdges(page)
    await page.goto(`/?ll=${ll(page)}`)
    await expect.poll(() => labelEdges(page).then(e => e.length), { timeout: 20_000 }).toBe(8)
    const loaded = await labelEdges(page)
    // To within the URL's rounding (4 decimals: under 1px)
    const off = Math.max(...dragged.flatMap((e, i) => e.map((v, j) => Math.abs(v - loaded[i][j]))))
    expect(off).toBeLessThanOrEqual(1)
  })

  test('/: the bar under the map drags its height (by touch on a phone), kept across a reload; a double click resets it @phone', async ({ page, isMobile, context }) => {
    await page.goto('/')
    // The map's first draw can take a while on a busy machine
    await expect.poll(() => layout(page).then(l => l?.labels), { timeout: 20_000 }).toBe(8)
    const { height } = (await layout(page))!
    const handle = page.locator('section#map .map-resize-handle')
    await handle.scrollIntoViewIfNeeded()
    const b = (await handle.boundingBox())!
    const x = b.x + b.width / 2, y = b.y + b.height / 2
    if (isMobile) {
      const cdp = await context.newCDPSession(page)
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: dy === undefined ? [] : [{ x, y: y + dy }] })
      await touch('touchStart', 0)
      for (let i = 1; i <= 10; i++) await touch('touchMove', i * 15)
      await touch('touchEnd')
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x, y + 150, { steps: 10 })
      await page.mouse.up()
    }
    await expect.poll(() => layout(page).then(l => l?.height)).toBe(height + 150)
    await page.reload()
    await expect.poll(() => layout(page).then(l => l?.height), { timeout: 20_000 }).toBe(height + 150)
    await page.locator('section#map .map-resize-handle').dblclick()
    await expect.poll(() => layout(page).then(l => l?.height)).toBe(height)
  })
})
