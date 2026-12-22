/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const appVersion = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version

const backendPort = process.env.QA_COMPANION_PORT ?? '8765'
const backendOrigin = `http://127.0.0.1:${backendPort}`

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      // Dev mode only: the backend accepts only its own origin, so the proxy
      // presents requests as coming from it. Production serves everything from
      // the backend, with no proxy.
      '/api': {
        target: backendOrigin,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (req) => {
            if (req.getHeader('origin')) req.setHeader('origin', backendOrigin)
          })
        },
      },
    },
  },
  // Fonts stay files: the CSP allows fonts from this app only (font-src 'self'), not inlined data: URLs.
  build: { outDir: 'dist', sourcemap: false, assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
})
