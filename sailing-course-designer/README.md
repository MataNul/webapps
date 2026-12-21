# Sailing Course Designer

Mobile-first web app (installable PWA) for designing sailing race and training courses.

## Stack
- TypeScript + React + Vite
- Tailwind CSS
- SVG for the course drawing
- vite-plugin-pwa (offline + add to home screen)

## Develop
```bash
npm install
npm run dev -- --host   # --host lets you open it on your phone over the local network
npm run build
npm run lint
```

## Deploy
Pushes to `main` that touch this folder deploy to GitHub Pages via
`.github/workflows/deploy-sailing-course-designer.yml`
(enable Pages → Source: "GitHub Actions" in the repo settings once).
