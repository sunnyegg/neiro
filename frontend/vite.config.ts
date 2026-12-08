import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The desktop app serves /api from Go (internal/api) through the Wails asset
// server, in `wails3 dev` too, so Vite needs no API proxy.
export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  // Wails proxies to 127.0.0.1. Without an explicit host Node binds
  // "localhost" to ::1 only and every proxied request is refused.
  server: {
    host: '127.0.0.1',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
