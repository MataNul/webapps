import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { execSync } from 'node:child_process'

// Build label: the GitHub Actions run number on deploys (counts up with every deploy), plus the
// commit. Local builds show "dev" and the local commit.
const sha = (process.env.GITHUB_SHA ?? (() => {
  try {
    return execSync('git rev-parse HEAD').toString().trim()
  } catch {
    return ''
  }
})()).slice(0, 7)
const BUILD = `${process.env.GITHUB_RUN_NUMBER ? `build ${process.env.GITHUB_RUN_NUMBER}` : 'dev'}${sha ? ` · ${sha}` : ''}`

// `vite build --mode standalone` makes one self-contained HTML file that opens
// by double-click (no server, no tools). The normal build is the installable PWA.
export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone'
  return {
    // Relative base so the build works on GitHub Pages (served from /<repo>/) and locally.
    base: './',
    define: { __BUILD__: JSON.stringify(BUILD) },
    build: standalone ? { outDir: 'standalone', emptyOutDir: true, copyPublicDir: false } : {},
    plugins: [
      react(),
      tailwindcss(),
      standalone
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['favicon.svg'],
            // The other apps share this site (/apps/ hub, /points-of-sail/): the designer's
            // offline cache must not answer for them with its own page.
            workbox: { navigateFallbackDenylist: [/\/apps\//, /\/points-of-sail\//] },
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
