import { test, expect, type Page } from './fixtures'
import { drawnTraces, figure as figureIn, PLOT } from './plot-dom'

/**
 * pltly's shared plot controls, through `/nyc`'s hourly chart: what each one does to the figure.
 */

type Trace = { name: string, type: string, mode?: string, textposition?: string, y: number[] }
type Figure = { traces: Trace[], barmode?: string, yTitle?: string, annotations: number }

const plot = (page: Page) => page.locator(`#hourly ${PLOT}`)

/** The hourly chart's figure; no traces until it has drawn. */
async function figure(page: Page): Promise<Figure> {
  const f = await figureIn(plot(page))
  if (!f) return { traces: [], annotations: 0 }
  const { data, layout } = f
  return {
    traces: data.map(t => {
      const { name, type, textposition, y } = t as Trace
      return { name, type, mode: t.type === 'scatter' ? t.mode : undefined, textposition, y: [...y] }
    }),
    barmode: layout.barmode,
    yTitle: typeof layout.yaxis?.title === 'string' ? layout.yaxis.title : layout.yaxis?.title?.text,
    annotations: layout.annotations?.length ?? 0,
  }
}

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
    await plot(page).locator('.pltly-legend-hit').nth(1).click()
    await expect.poll(() => drawnTraces(plot(page))).toEqual(['Auto: 1'])
    await load(page, '&hl=h')
    await plot(page).locator('.pltly-legend-hit').nth(1).click()
    await expect.poll(() => drawnTraces(plot(page))).toEqual(MODES.map(m => `${m}: ${m === 'Auto' ? 1 : 0.4}`))
  })
})
