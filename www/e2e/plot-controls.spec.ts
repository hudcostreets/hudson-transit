import { test, expect, type Page } from './fixtures'

/**
 * pltly's shared plot controls, through `/nyc`'s hourly chart: what each one does to the Plotly figure.
 */

type Trace = { name: string, type: string, mode?: string, textposition?: string, visible?: boolean | 'legendonly', opacity?: number, y: number[] }
type Figure = { traces: Trace[], barmode?: string, yTitle?: string, annotations: number }

/** The hourly chart's figure; no traces until it has drawn. */
const figure = (page: Page): Promise<Figure> => page.evaluate(() => {
  const el = document.querySelector('#hourly .js-plotly-plot') as HTMLElement & { data?: Trace[], layout: { barmode?: string, yaxis?: { title?: { text?: string } }, annotations?: unknown[] } } | null
  if (!el?.data) return { traces: [], annotations: 0 }
  const { data, layout } = el
  return {
    traces: data.map(({ name, type, mode, textposition, visible, opacity, y }) => ({ name, type, mode, textposition, visible, opacity, y: [...y] })),
    barmode: layout.barmode,
    yTitle: layout.yaxis?.title?.text,
    annotations: layout.annotations?.length ?? 0,
  }
})

/** Each trace's `name: kind`, e.g. `Subway: bar inside`, `Subway: scatter lines+markers`. */
const kinds = (f: Figure) => f.traces.map(t => `${t.name}: ${t.type} ${t.type === 'bar' ? t.textposition : t.mode}`)

const MODES = ['Subway', 'Auto', 'Rail', 'Bus', 'Ferry', 'Bicycle', 'Tramway']

async function load(page: Page, query: string) {
  await page.goto(`/nyc?p=h${query}`)
  await expect.poll(async () => (await figure(page)).traces.length, { timeout: 20_000 }).toBeGreaterThan(0)
  return figure(page)
}

test.describe('Plot controls (hourly)', () => {
  test('default: stacked bars by mode, labels inside', async ({ page }) => {
    const f = await load(page, '')
    expect(kinds(f)).toEqual(MODES.map(m => `${m}: bar inside`))
    expect([f.barmode, f.yTitle, f.annotations]).toEqual(['stack', 'Persons', 0])
  })

  test('`hm=l`: lines', async ({ page }) => {
    expect(kinds(await load(page, '&hm=l'))).toEqual(MODES.map(m => `${m}: scatter lines+markers`))
  })

  test('`hv=p`: each hour\'s shares sum to 1', async ({ page }) => {
    const f = await load(page, '&hv=p')
    expect(f.yTitle).toBe('Share of persons')
    const sums = f.traces[0].y.map((_, h) => f.traces.reduce((s, t) => s + t.y[h], 0))
    expect(sums.filter(s => Math.abs(s - 1) > 1e-9)).toEqual([])
  })

  test('`hn=0`: no labels; `hn=o`: a total above each hour\'s bar', async ({ page }) => {
    const none = await load(page, '&hn=0')
    expect([kinds(none), none.annotations]).toEqual([MODES.map(m => `${m}: bar none`), 0])
    const above = await load(page, '&hn=o')
    expect([kinds(above), above.annotations]).toEqual([MODES.map(m => `${m}: bar none`), 24])
  })

  test('a legend click solos the series; `hl=h` highlights it instead', async ({ page }) => {
    await load(page, '')
    await page.locator('#hourly .legendtoggle').nth(1).click()
    await expect.poll(async () => (await figure(page)).traces.map(t => `${t.name}: ${t.visible ?? true}`))
      .toEqual(MODES.map(m => `${m}: ${m === 'Auto' ? true : 'legendonly'}`))
    await load(page, '&hl=h')
    await page.locator('#hourly .legendtoggle').nth(1).click()
    await expect.poll(async () => (await figure(page)).traces.map(t => `${t.name}: ${t.visible ?? true} ${t.opacity ?? 1}`))
      .toEqual(MODES.map(m => `${m}: true ${m === 'Auto' ? 1 : 0.4}`))
  })
})
