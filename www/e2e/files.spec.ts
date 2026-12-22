import { test, expect, pathAndQuery, seededR2, type Page } from './fixtures'

/**
 * `/files`: the R2 bucket's listing (`/api/files/list`) and its viewers (Parquet table, JSON tree, PDF), against
 * the fixtures `e2e/seed-r2.sh` puts in `wrangler dev`'s local bucket.
 */

test.skip(!seededR2, 'needs the local `wrangler dev`, with `e2e/seed-r2.sh`\'s fixtures in its R2 bucket')

/** A table's rows, header included, as cell texts; `YYYY-MM-DD` dates become `<date>`. */
const tableRows = (page: Page, table = page.locator('table').filter({ has: page.locator('th') }).last()) =>
  table.locator('tr').evaluateAll(rs => rs.map(r => [...r.children].map(c => c.textContent!.trim().replace(/^\d{4}-\d{2}-\d{2}$/, '<date>'))))

const pager = (page: Page) => page.locator('span', { hasText: /^rows \d/ })

test.describe('Files', () => {
  test('/files lists the bucket\'s top level; a directory lists its files @phone', async ({ page, errors }) => {
    await page.goto('/files')
    await expect.poll(() => tableRows(page)).toEqual([['name', 'size'], ['📁 data/', '—'], ['📁 raw/', '—']])
    await page.getByRole('link', { name: 'data/' }).click()
    await expect.poll(() => tableRows(page)).toEqual([
      ['name', 'size', 'modified'],
      ['reverse.json', '24.0 KB', '<date>'],
      ['reverse.parquet', '4.5 KB', '<date>'],
    ])
    expect(pathAndQuery(page)).toBe('/files/data/')
    expect(errors).toEqual([])
  })

  test('a Parquet file opens as a table: filter and sort go in the URL; the breadcrumb goes back @phone', async ({ page, errors }) => {
    await page.goto('/files/data')
    await page.getByRole('link', { name: 'reverse.parquet' }).click()
    await expect(page.getByText(/^\d+ rows · /)).toHaveText('270 rows · 4 columns · 1 row group · 4.5 KB')
    await expect(pager(page)).toHaveText('rows 1–100 / 270 · page 1/3')
    expect((await tableRows(page)).slice(0, 3)).toEqual([
      ['year↕', 'group↕', 'key↕', 'persons↕'],
      ['2004', 'mode', 'Auto', '146,889'],
      ['2004', 'mode', 'Bike', '964'],
    ])

    await page.getByPlaceholder('filter rows').fill('Subway')
    await expect(pager(page)).toHaveText('rows 1–21 / 270')
    const subway = await tableRows(page)
    expect([subway.length - 1, subway.slice(1).filter(r => r[2] !== 'Subway')]).toEqual([21, []])
    expect(pathAndQuery(page)).toBe('/files/data/reverse.parquet?q=Subway')

    await page.locator('th', { hasText: 'persons' }).click()
    await page.locator('th', { hasText: 'persons' }).click()
    await expect.poll(async () => (await tableRows(page)).slice(1, 3)).toEqual([
      ['2015', 'mode', 'Subway', '277,764'],
      ['2017', 'mode', 'Subway', '273,944'],
    ])
    expect(pathAndQuery(page)).toBe('/files/data/reverse.parquet?q=Subway&sort=-persons')

    await page.locator('a', { hasText: /^data$/ }).click()
    await expect.poll(() => pathAndQuery(page)).toBe('/files/data')
    expect(errors).toEqual([])
  })

  test('a JSON file opens as a tree', async ({ page, errors }) => {
    await page.goto('/files/data/reverse.json')
    const tree = page.locator('.rdub-file-tree-json')
    await expect(tree).toBeVisible()
    expect(await tree.evaluate(t => t.textContent!.match(/\{ 4 keys \}/g)?.length)).toBe(270)
    expect(errors).toEqual([])
  })

  test('a PDF renders its page @phone', async ({ page, errors }) => {
    await page.goto('/files/raw/2024/sample.pdf')
    await expect(page.getByText('1 / 1', { exact: true })).toBeVisible()
    const canvas = page.locator('canvas').first()
    await expect(canvas).toBeVisible()
    expect(await canvas.evaluate(c => (c as HTMLCanvasElement).width)).toBeGreaterThan(500)
    expect(errors).toEqual([])
  })
})
