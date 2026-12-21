import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `vite build --mode standalone` makes one self-contained HTML file that opens
// by double-click (no server, no tools). The normal build is the installable PWA.
export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone'
  return {
    // Relative base so the build works on GitHub Pages (served from /<repo>/) and locally.
    base: './',
    build: standalone ? { outDir: 'standalone', emptyOutDir: true, copyPublicDir: false } : {},
    plugins: [
      react(),
      tailwindcss(),
      standalone
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg'],
            manifest: {
              name: 'Sailing Course Designer',
              short_name: 'Courses',
              description: 'Design sailing race and training courses on your phone.',
              theme_color: '#ffffff',
              background_color: '#ffffff',
              display: 'standalone',
              orientation: 'any',
              start_url: '.',
              icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
            },
          }),
    ],
  }
})
