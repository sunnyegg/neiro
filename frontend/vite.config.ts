import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The desktop window gets /api from Go (internal/api) through the Wails asset
// server. A browser opened on this dev server has no Wails in front of it, so
// Vite forwards /api to the dev build's loopback listener (devapi.go).
export default defineConfig({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(
      readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim(),
    ),
  },
  plugins: [react(), tailwindcss()],
  // Wails proxies to 127.0.0.1. Without an explicit host Node binds
  // "localhost" to ::1 only and every proxied request is refused.
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api/': { target: 'http://127.0.0.1:9246' },
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
