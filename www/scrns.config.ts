import type { ScreenshotConfig, Screens } from 'scrns'

const W = 1200

// URL param encoding:
//   y: view mode   — b(ubble, default), n(bar), p(ct), c(recovery)
//   d: direction   — njny(entering, default), nynj(leaving)
//   t: time period — 1h(default), 3h, 1d
//   g: granularity — c(rossing, default), m(ode)
//   T: theme       — d(ark, default), l(ight)

const dirs = [
  { key: 'nj-ny', params: '' },
  { key: 'ny-nj', params: 'd=nynj' },
] as const

const times = [
  { key: '1h', params: '' },
  { key: '3h', params: 't=3h' },
  { key: '1d', params: 't=1d' },
] as const

function join(...parts: string[]) { return parts.filter(Boolean).join('&') }

const screenshots: Screens = {}

// README images (`scrns/<name>.png`): one section each, cropped from a 1200px-wide page. After each deploy, CI renders
// them from production and overwrites them in R2, and the Worker serves them at `/scrns/<name>.png`, which the README
// links (`.github/workflows/scrns.yml`). Headless, with WebGL from SwiftShader for the maps (as in `playwright.config.ts`).
const SWIFTSHADER = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const MAP_SECTIONS = new Set(['map', 'nyc-flow-map'])
function sectionShot(path: string, id: string): ScreenshotConfig {
  const map = MAP_SECTIONS.has(id)
  return {
    query: path,
    width: W,
    // Taller than any page, so the speed dial (fixed to the viewport's bottom right) sits below the last section, out
    // of every crop
    height: 5000,
    selector: `section#${id} ${map ? 'canvas.maplibregl-canvas' : '.js-plotly-plot .main-svg'}`,
    crop: { selector: `section#${id}`, padding: 16 },
    // Map tiles and ribbons, or Plotly's first transition
    preScreenshotSleep: map ? 5000 : 2000,
    browserArgs: SWIFTSHADER,
  }
}
/** Name → page and `<section id>` */
const README_SHOTS: Record<string, [string, string]> = {
  'map-nj-ny': ['', 'map'],
  'map-ny-nj': ['?d=nynj', 'map'],
  'bubble': ['', 'chart'],
  'nyc-map': ['nyc', 'nyc-flow-map'],
  'nyc-hourly': ['nyc', 'hourly'],
  'history': ['history', 'history'],
  'history-reverse': ['history', 'reverse'],
}
for (const [name, [path, id]] of Object.entries(README_SHOTS)) {
  screenshots[`scrns/${name}`] = sectionShot(path, id)
}

// OG-card map captures (`og-maps/<width>/<dir>-<time>.jpg`, composed into
// `/og/index.png` cards by the Worker): fullscreen + clean = map only.
// Headful for WebGL, which headless Chromium leaves blank without the SwiftShader args above.
// Two widths: 1200 (full-bleed card) and 780 (map beside a text/chart column).
for (const width of [1200, 780]) {
  for (const dir of dirs) {
    for (const time of times) {
      screenshots[`og-maps/${width}/${dir.key}-${time.key}`] = {
        query: `?${join('fs=1', 'clean', dir.params, time.params)}`,
        width,
        height: 630,
        preScreenshotSleep: 4000,
        headless: false,
      }
    }
  }
}

// og:image — canonical bubble chart, clean mode (no toggles/SpeedDial, larger text)
// Standard og:image is 1200x630
screenshots['og'] = {
  query: '?clean',
  width: W,
  height: 630,
  selector: '#chart',
  preScreenshotSleep: 1500,
}

// Usage:
//   scrns -h hbt.hccs.dev --https -o tmp -i '^scrns/'  # README images → tmp/scrns/*.png (CI uploads them to R2)
//   scrns -h 3847 -o public -i '^og$'                  # og:image → public/og.png
//   pnpm og-maps                                       # OG-card map captures → public/og-maps/*/*.jpg
export default screenshots
