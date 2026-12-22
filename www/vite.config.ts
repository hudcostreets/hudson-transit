import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { pdsPlugin } from 'pnpm-dep-source/vite'

export default defineConfig({
  plugins: [react(), pdsPlugin()],

  server: {
    port: 3847,
    host: true,
    allowedHosts: true,  // reached by tailnet short name (e.g. m3:3847)
    // `/api/files/*` is the Worker's (R2); in dev, `/files` reads production's.
    proxy: { '/api': { target: 'https://hbt.hccs.dev', changeOrigin: true } },
  },
  // pdf.js (`/files`' PDF viewer) loads on demand; pre-bundling it would reload the page when the first PDF opens.
  optimizeDeps: { exclude: ['pdfjs-dist'] },
  // `e2e/*.spec.ts` are Playwright's (`pnpm e2e`).
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
})
