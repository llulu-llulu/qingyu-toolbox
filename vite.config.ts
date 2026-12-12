import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // A private reverse proxy may set its exact host in .env.local.
  const { PREVIEW_HOST } = loadEnv(mode, process.cwd(), 'PREVIEW_')
  const host = {
    port: 3000,
    host: PREVIEW_HOST ? '0.0.0.0' : '127.0.0.1',
    strictPort: true,
    allowedHosts: PREVIEW_HOST ? [PREVIEW_HOST] : [],
  }
  return {
    base: './',
    plugins: [react()],
    server: host,
    preview: host,
    worker: { format: 'es' },
    build: { target: 'baseline-widely-available', chunkSizeWarningLimit: 700 },
  }
})
