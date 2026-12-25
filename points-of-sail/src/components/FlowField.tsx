import type { Vortex } from '../flow'
import { COLORS } from '../theme'

/** A loose one-and-a-half-turn spiral: how an eddy (a shed vortex) is drawn. */
const SPIRAL = (() => {
  let d = ''
  for (let i = 0; i <= 30; i++) {
    const t = (i / 30) * 3 * Math.PI
    const r = 3 + (i / 30) * 13
    d += `${i ? ' L' : 'M'} ${(Math.cos(t) * r).toFixed(1)} ${(Math.sin(t) * r).toFixed(1)}`
  }
  return d
})()

/**
 * Wind-tunnel smoke: each streamline is drawn faintly, with dashes flowing along it at the
 * speed of the air so the direction of flow shows.
 */
export function FlowField({ lines, speed, eddies }: { lines: string[]; speed: number; eddies: Vortex[] }) {
  const dash = 8
  const gap = 46
  const duration = (dash + gap) / Math.max(20, speed)
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round">
      {lines.map((d, i) => (
        <g key={i}>
          <path d={d} stroke={COLORS.guide} strokeOpacity={0.45} strokeWidth={1} />
          <path
            d={d}
            className="wind-streak"
            stroke={COLORS.layline}
            strokeOpacity={0.6}
            strokeWidth={1.6}
            strokeDasharray={`${dash} ${gap}`}
            style={{
              ['--wind-cycle' as string]: `${dash + gap}`,
              animationDuration: `${duration}s`,
              animationDelay: `${-((i * 0.37) % 1) * duration}s`,
            }}
          />
        </g>
      ))}
      {/* Eddies in a stalled sail's wake: spinning the way they turn, fading as they drift. */}
      {eddies.map((e, i) => {
        const age = e.age ?? 0
        const spin = Math.sign(e.g) * age * 260
        const scale = 0.7 + Math.min(1, age / 1.5) * 0.6
        return (
          <path
            key={i}
            d={SPIRAL}
            transform={`translate(${e.x.toFixed(1)} ${e.y.toFixed(1)}) rotate(${spin.toFixed(0)}) scale(${Math.sign(e.g) || 1} 1) scale(${scale.toFixed(2)})`}
            stroke={COLORS.course}
            strokeOpacity={Math.max(0, 0.55 * (1 - age / 5))}
            strokeWidth={1.4}
          />
        )
      })}
    </g>
  )
}
