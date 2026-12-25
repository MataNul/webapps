import { COLORS } from '../theme'

/**
 * Subtle animated streaks blowing down the screen: the wind comes from the north (top).
 * Kept on its own so it can later be swapped for streamlines (laminar / turbulent flow).
 */
export function WindField({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const count = 22
  // Fixed pseudo-random spread so the streaks do not jump on every render.
  const rand = (i: number, k: number) => {
    const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
    return v - Math.floor(v)
  }
  return (
    <g pointerEvents="none" stroke={COLORS.guide} strokeLinecap="round" opacity={0.55}>
      {Array.from({ length: count }, (_, i) => {
        const x = left + ((i + 0.5 + (rand(i, 1) - 0.5) * 0.8) / count) * width
        const dash = 14 + rand(i, 2) * 22
        const gap = 90 + rand(i, 3) * 140
        const duration = 3.2 + rand(i, 4) * 2.4
        return (
          <line
            key={i}
            className="wind-streak"
            x1={x}
            y1={top}
            x2={x}
            y2={top + height}
            strokeWidth={1}
            strokeDasharray={`${dash} ${gap}`}
            style={{
              ['--wind-cycle' as string]: `${dash + gap}`,
              animationDuration: `${duration}s`,
              animationDelay: `${-rand(i, 5) * duration}s`,
            }}
          />
        )
      })}
    </g>
  )
}
