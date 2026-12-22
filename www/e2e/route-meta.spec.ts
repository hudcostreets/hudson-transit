import { test, expect, viteDev } from './fixtures'

/**
 * The `<title>` and `og:*` tags the Worker writes into each route's HTML (`worker/index.ts`, `resolveOgMeta`).
 * Crawlers don't run JS, so these are read from the served HTML. URLs are shown origin-relative, with the deploy
 * version (`v=`) as `<v>`.
 */

type Meta = { title: string, description: string, url: string, image: string, alt: string }

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, '\'').replace(/&amp;/g, '&')
const relative = (s: string) => s.replace(/^https?:\/\/[^/]+/, '').replace(/([?&]v=)[^&]+/, '$1<v>')

function parseMeta(html: string): Meta {
  const og: Record<string, string> = {}
  for (const [, key, content] of html.matchAll(/<meta property="og:([^"]+)" content="([^"]*)"/g)) {
    if (key in og) throw new Error(`duplicate og:${key}`)
    og[key] = unescape(content)
  }
  const title = unescape(html.match(/<title>([^<]*)<\/title>/)![1])
  expect(og.title).toBe(title)
  return { title, description: og.description, url: relative(og.url), image: relative(og.image), alt: og['image:alt'] }
}

const SOURCE = 'From NYMTC Hub Bound Travel reports.'
const HERO = { image: '/og.png?v=<v>', alt: 'NJ→NY passengers by mode/crossing, 8-9am, Fall business day, 2014-2024' }
const HISTORY = `People entering Manhattan's Central Business District by mode and sector since 1932, jobs vs. entries since 1991, people leaving in the morning peak and transit crowding since 2004. ${SOURCE}`
const FILES = 'NYMTC Hub Bound Travel reports (2014-2024) and the data extracted from them.'
const NYC = {
  title: 'All sectors — Hub Bound Travel',
  description: `Travel into Manhattan's Central Business District from all sectors, 8-9am, 2014-2024. ${SOURCE}`,
  image: '/og/nyc.png?v=<v>',
  alt: 'Entering Manhattan\'s CBD, by mode, 8-9am, Fall business day · 2014–2024',
}

const ROUTES: Record<string, Meta> = {
  '/': {
    title: 'Hub Bound Travel', description: `NJ→NY transit trends, 2014-2024. ${SOURCE}`, url: '/', ...HERO,
  },
  '/?d=nynj&t=3h': {
    title: 'NY→NJ, 4-7pm — Hub Bound Travel',
    description: `NY→NJ transit trends, 4-7pm, 2014-2024. ${SOURCE}`,
    url: '/?d=nynj&t=3h',
    image: '/og/index.png?d=nynj&t=3h&v=<v>',
    alt: 'NY→NJ passengers by crossing, 4-7pm, Fall business day · 2014–2024',
  },
  '/?g=m': {
    title: 'Hub Bound Travel',
    description: `NJ→NY transit trends, 2014-2024. ${SOURCE}`,
    url: '/?g=m',
    image: '/og/index.png?g=m&v=<v>',
    alt: 'NJ→NY passengers by mode, 8-9am, Fall business day · 2014–2024',
  },
  '/nyc': { ...NYC, url: '/nyc' },
  '/nyc?d=nynj&t=1d': {
    title: 'All sectors — Hub Bound Travel',
    description: `Travel out of Manhattan's Central Business District from all sectors, 24hr, 2014-2024. ${SOURCE}`,
    url: '/nyc?d=nynj&t=1d',
    image: '/og/nyc.png?d=nynj&t=1d&v=<v>',
    alt: 'Leaving Manhattan\'s CBD, by mode, 24hr, Fall business day · 2014–2024',
  },
  '/nyc?p=f': { ...NYC, title: 'NYC-wide CBD flows — Hub Bound Travel', url: '/nyc?p=f' },
  '/nyc?p=h': {
    title: 'Persons entering the CBD by hour — Hub Bound Travel',
    description: `2024, Fall business day, by mode. ${SOURCE}`,
    url: '/nyc?p=h',
    image: '/og/nyc/h.png?v=<v>',
    alt: 'Persons entering the CBD by hour, 2024, Fall business day, by mode',
  },
  // An older link: `?p=<id>` is read as `?p=<code>`.
  '/nyc?p=hourly&hd=l': {
    title: 'Persons leaving the CBD by hour — Hub Bound Travel',
    description: `2024, Fall business day, by mode. ${SOURCE}`,
    url: '/nyc?p=h&hd=l',
    image: '/og/nyc/h.png?hd=l&v=<v>',
    alt: 'Persons leaving the CBD by hour, 2024, Fall business day, by mode',
  },
  '/nyc?p=d&md=l': {
    title: 'Daily persons leaving the CBD by mode — Hub Bound Travel',
    description: `All sectors, 24hr, Fall business day · 2014–2024. ${SOURCE}`,
    url: '/nyc?p=d&md=l',
    image: '/og/nyc/d.png?md=l&v=<v>',
    alt: 'Daily persons leaving the CBD by mode, All sectors, 24hr, Fall business day · 2014–2024',
  },
  '/nyc?p=s&st=3h': {
    title: 'Motor vehicles entering the CBD by sector — Hub Bound Travel',
    description: `7-10am, Fall business day · 2014–2024. ${SOURCE}`,
    url: '/nyc?p=s&st=3h',
    image: '/og/nyc/s.png?st=3h&v=<v>',
    alt: 'Motor vehicles entering the CBD by sector, 7-10am, Fall business day · 2014–2024',
  },
  '/history': { title: 'History — Hub Bound Travel', description: HISTORY, url: '/history', ...HERO },
  '/history?p=o': { title: 'Leaving the Hub in the morning peak — Hub Bound Travel', description: HISTORY, url: '/history?p=o', ...HERO },
  '/files': { title: 'Files — Hub Bound Travel', description: FILES, url: '/files', ...HERO },
  '/files/data/reverse.parquet': {
    title: 'data/reverse.parquet — Hub Bound Travel files', description: FILES, url: '/files/data/reverse.parquet', ...HERO,
  },
}

/** A PNG's width × height, from its IHDR chunk. */
function pngSize(buf: Buffer): [number, number] {
  expect([...buf.subarray(1, 4)].map(c => String.fromCharCode(c)).join('')).toBe('PNG')
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)]
}

test.describe('Route meta', () => {
  test.skip(viteDev, 'the Vite dev server has no Worker')

  for (const [route, want] of Object.entries(ROUTES)) {
    test(`${route} @smoke`, async ({ request }) => {
      const res = await request.get(route)
      expect(res.status()).toBe(200)
      expect(parseMeta(await res.text())).toEqual(want)
    })
  }

  for (const image of new Set(Object.values(ROUTES).map(m => m.image))) {
    test(`og:image ${image} is a 1200×630 PNG`, async ({ request }) => {
      const res = await request.get(image.replace('<v>', 'e2e'))
      expect(res.status()).toBe(200)
      expect(res.headers()['content-type']).toBe('image/png')
      expect(pngSize(await res.body())).toEqual([1200, 630])
    })
  }
})
