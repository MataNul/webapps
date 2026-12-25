import type { Vortex } from '../flow'

/** The dead air behind a sail sailing downwind: a polygon and the direction it fades along. */
export type Wake = { d: string; from: { x: number; y: number }; to: { x: number; y: number } }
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
 * Wind-tunnel smoke: plain streamlines, the eddies of a stalled sail as spinning swirls, and
 * downwind a still, shaded wake of dead air behind the sail.
 */
export function FlowField({
  lines,
  eddies,
  wake,
  particles = false,
}: {
  lines: string[]
  eddies: Vortex[]
  wake: Wake | null
  /** Lines are short particle trails, drawn finer. */
  particles?: boolean
}) {
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round">
      {wake && (
        <>
          <defs>
            <linearGradient id="wake-fade" gradientUnits="userSpaceOnUse" x1={wake.from.x} y1={wake.from.y} x2={wake.to.x} y2={wake.to.y}>
              <stop offset="0" stopColor={COLORS.course} stopOpacity={0.16} />
              <stop offset="1" stopColor={COLORS.course} stopOpacity={0} />
            </linearGradient>
          </defs>
          <path d={wake.d} fill="url(#wake-fade)" stroke="none" />
        </>
      )}
      {lines.map((d, i) => (
        <path key={i} d={d} stroke={COLORS.layline} strokeOpacity={particles ? 0.55 : 0.4} strokeWidth={particles ? 1.3 : 1.1} />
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
