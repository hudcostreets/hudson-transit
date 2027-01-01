import { readFileSync } from 'node:fs'
import { test, expect, drawnSections, pathAndQuery, viteDev } from './fixtures'

/**
 * Hashed build files under `/assets/`. In production Cloudflare marks every `/assets/*` response `immutable` for a
 * year, and the asset server answers a missing file with `index.html` (the SPA fallback). A browser asking for a new
 * chunk before a deploy reached its edge would then keep HTML as that chunk for a year, so the Worker answers misses
 * with a 404 nothing caches. A file an earlier deploy had comes from R2 (`assets/`, `scripts/keep-assets.sh`).
 */

test.skip(viteDev, 'the Vite dev server has no Worker')

/** Status, content type (no parameters) and cache policy of a response. */
type Served = { status: number, type: string, cache: string | undefined }

test.describe('Assets @smoke', () => {
  test('the page\'s entry script is served as JavaScript; a missing file under /assets/ is a 404 nothing caches', async ({ request }) => {
    const html = await (await request.get('/')).text()
    const entry = html.match(/<script type="module" crossorigin src="(\/assets\/index-[^"]+\.js)"/)![1]
    const served = async (path: string): Promise<Served> => {
      const r = await request.get(path)
      return { status: r.status(), type: r.headers()['content-type']?.split(';')[0], cache: r.headers()['cache-control'] }
    }
    expect((await served(entry)).type).toBe('text/javascript')
    expect(await served('/assets/App-0000missing.js')).toEqual({ status: 404, type: 'text/plain', cache: 'no-store' })
  })
})

test.describe('Assets', () => {
  test('a file an earlier deploy had, kept in R2, is served from there and cached like the rest', async ({ request }) => {
    // `e2e/seed-r2.sh` puts it at `assets/App-e2eKept0.js`; the build has no such file
    const r = await request.get('/assets/App-e2eKept0.js')
    expect({
      status: r.status(),
      type: r.headers()['content-type']?.split(';')[0],
      cache: r.headers()['cache-control'],
      body: await r.text(),
    }).toEqual({
      status: 200,
      type: 'text/javascript',
      cache: 'public, max-age=31536000, immutable',
      body: readFileSync(new URL('fixtures/files/assets/App-e2eKept0.js', import.meta.url), 'utf8'),
    })
  })

  test('a lazy chunk that fails to load (a deploy replaced it) reloads the page into the new build', async ({ page }) => {
    // The first request for one of `App`'s chunks 404s, as one replaced by a deploy would.
    let failed: string | undefined
    await page.route(/\/assets\/App-[^/]+\.js$/, route => {
      if (failed) return route.continue()
      failed = new URL(route.request().url()).pathname.replace(/-[\w-]+\.js$/, '-<hash>.js')
      return route.fulfill({ status: 404, body: 'not found' })
    })
    const loads: string[] = []
    page.on('load', () => loads.push(pathAndQuery(page)))
    await page.goto('/history')
    // Reloaded before polling what it drew: a poll landing mid-reload throws ("Execution context was destroyed")
    await expect.poll(() => loads.length, { timeout: 20_000 }).toBe(2)
    const chart = { charts: 1, maps: 0 }
    await expect.poll(() => drawnSections(page), { timeout: 20_000 }).toEqual({ history: chart, jobs: chart, reverse: chart, crowding: chart })
    expect([failed, loads]).toEqual(['/assets/App-<hash>.js', ['/history', '/history']])
  })

  test('the page keeps reloading, further apart each time, while its chunks are missing (machines still on the old build)', async ({ page }) => {
    // The second and third reloads wait 2s and 4s
    test.slow()
    // `App`'s chunks 404 for the first 3 loads, as when each lands on a machine the deploy hasn't reached yet.
    let navs = 0
    page.on('framenavigated', f => { if (f === page.mainFrame()) navs++ })
    await page.route(/\/assets\/App-[^/]+\.js$/, route => navs <= 3 ? route.fulfill({ status: 404, body: 'not found' }) : route.continue())
    const loads: string[] = []
    page.on('load', () => loads.push(pathAndQuery(page)))
    await page.goto('/history')
    // All 3 reloads first, as above
    await expect.poll(() => loads.length, { timeout: 40_000 }).toBe(4)
    const chart = { charts: 1, maps: 0 }
    await expect.poll(() => drawnSections(page), { timeout: 20_000 }).toEqual({ history: chart, jobs: chart, reverse: chart, crowding: chart })
    expect(loads).toEqual(['/history', '/history', '/history', '/history'])
  })
})
