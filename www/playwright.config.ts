import { defineConfig, devices } from '@playwright/test'

// Default target: `wrangler dev` (`wrangler.jsonc`'s `dev.port`) serving the built `dist/` through the Worker, which
// injects each route's meta tags and serves `/og/*` and `/api/*`. `BASE_URL` targets another server: the Vite dev
// server (`http://localhost:3847`; Worker-dependent tests skip) or production (the post-deploy `@smoke` run).
const baseURL = process.env.BASE_URL ?? 'http://localhost:3848'

// Software WebGL: headless Chromium has none by default, and the flow maps (MapLibre) need it.
const launchOptions = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: { baseURL, trace: 'on-first-retry' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions } },
    { name: 'phone', use: { ...devices['Pixel 7'], launchOptions }, grep: /@phone/ },
  ],
  webServer: process.env.BASE_URL ? undefined : {
    command: 'pnpm og-data && pnpm build && e2e/seed-r2.sh && pnpm db:local && pnpm exec wrangler dev --port 3848 --var TELEMETRY_SECRET:e2e-only-visitor-hash-key --var TELEMETRY_CHANNEL:',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
})
