/**
 * Colours shared with the Sailing Course Designer, as CSS variables so the light and dark themes
 * (index.css) swap them everywhere: SVG fills and strokes, inline styles and gradients.
 */
export const COLORS = {
  water: 'var(--c-water)',
  grid: 'var(--c-grid)',
  gridMajor: 'var(--c-grid-major)',
  ink: 'var(--c-ink)',
  muted: 'var(--c-muted)',
  course: 'var(--c-course)',
  guide: 'var(--c-guide)',
  layline: 'var(--c-layline)',
  /** Deck of the boat, and halos round labels. */
  hull: 'var(--c-hull)',
  cockpit: 'var(--c-cockpit)',
  /** The apparent wind and its ghost diagram. */
  apparent: 'var(--c-apparent)',
} as const

/** The current theme's ink as an RGB triple (0–255), for canvas and WebGL drawing. */
export function inkRgb(): [number, number, number] {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--c-particle')
  const parts = v.split(',').map((n) => Number(n.trim()))
  return parts.length === 3 && parts.every((n) => Number.isFinite(n)) ? (parts as [number, number, number]) : [40, 40, 40]
}
