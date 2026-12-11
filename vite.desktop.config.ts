import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { 'import.meta.env.VITE_DESKTOP': 'true' },
  build: {
    outDir: 'dist-desktop',
    rolldownOptions: { input: path.resolve(import.meta.dirname, 'desktop.html') },
  },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
})
