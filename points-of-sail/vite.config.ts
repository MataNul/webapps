import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative base: served from /webapps/points-of-sail/ on GitHub Pages, and locally.
  base: './',
  plugins: [react(), tailwindcss()],
})
