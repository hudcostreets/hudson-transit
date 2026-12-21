import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pdsPlugin } from 'pnpm-dep-source/vite'

export default defineConfig({
  plugins: [react(), pdsPlugin()],

  server: {
    port: 3847,
    host: true,
    allowedHosts: true,  // reached by tailnet short name (e.g. m3:3847)
  },
})
