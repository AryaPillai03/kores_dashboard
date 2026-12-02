import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: { outDir: process.env.VERCEL ? '../public' : 'dist', emptyOutDir: true },
  server: { proxy: { '/api': { target: 'http://localhost:5001', changeOrigin: true } } },
})
