import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/notifications': { target: 'http://127.0.0.1:8082', changeOrigin: false },
      '/api': { target: 'http://127.0.0.1:8080', changeOrigin: false },
      '/events': { target: 'http://127.0.0.1:8081', changeOrigin: false },
      '/ws': { target: 'ws://127.0.0.1:8081', ws: true, changeOrigin: false },
    },
  },
})
