import { readFileSync } from 'node:fs'
import { test, expect, seededR2 } from './fixtures'

/** The README's screenshots: `/scrns/<name>.png`, served from R2's `scrns/` (`worker/index.ts`, `serveScrn`). */
test.skip(!seededR2, 'needs the local `wrangler dev`, with `e2e/seed-r2.sh`\'s fixtures in its R2 bucket')

const PNG = readFileSync(new URL('fixtures/files/scrns/e2e.png', import.meta.url))

test('`/scrns/<name>.png` serves the R2 object, revalidated on each use, and a 304 while it\'s unchanged', async ({ request }) => {
  const res = await request.get('/scrns/e2e.png')
  const { etag } = res.headers()
  expect(etag).toMatch(/^"[0-9a-f]{32}"$/)
  expect({ status: res.status(), type: res.headers()['content-type'], cache: res.headers()['cache-control'] })
    .toEqual({ status: 200, type: 'image/png', cache: 'public, no-cache' })
  expect((await res.body()).equals(PNG)).toBe(true)
  const again = await request.get('/scrns/e2e.png', { headers: { 'if-none-match': etag } })
  expect({ status: again.status(), etag: again.headers().etag, body: (await again.body()).length })
    .toEqual({ status: 304, etag, body: 0 })
})

test('a missing or malformed `/scrns/*` path is a 404 nothing caches, not the app', async ({ request }) => {
  const paths = ['/scrns/missing.png', '/scrns/e2e.jpg', '/scrns/', '/scrns/a/e2e.png']
  const results = await Promise.all(paths.map(async path => {
    const res = await request.get(path)
    return { path, status: res.status(), cache: res.headers()['cache-control'], body: await res.text() }
  }))
  expect(results).toEqual(paths.map(path => ({ path, status: 404, cache: 'no-store', body: 'not found' })))
})
