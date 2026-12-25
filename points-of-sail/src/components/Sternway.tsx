import { useEffect, useRef, useState } from 'react'
import { COLORS } from '../theme'

export type SternwayStyle = 'slide' | 'pulse' | 'static'

/**
 * Going astern: three small chevrons just behind the transom, pointing aft (in boat units, drawn
 * inside the boat's rotation), stronger the quicker the boat reverses. `speed` is the sternway, a
 * share of the wind speed (positive). Styles (switchable in Debug): `slide` they ease a little
 * way out from the stern and fade, over and over; `pulse` a gentle brightness wave runs aft;
 * `static` they just sit there.
 */
export function Sternway({ speed, style = 'slide', ahead = false }: { speed: number; style?: SternwayStyle; ahead?: boolean }) {
  const latest = useRef(speed)
  useEffect(() => {
    latest.current = speed
  })
  const [anim, setAnim] = useState({ phase: 0, strength: 0 })
  useEffect(() => {
    let frame = 0
    let prev = performance.now()
    // The phase advances by rate × dt each frame (so a changing speed changes the pace smoothly,
    // never jumps), and the strength eases in and out rather than switching at a threshold.
    let phase = 0
    let strength = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      const target = Math.min(1, Math.max(0, latest.current) / 0.08)
      strength += (target - strength) * (1 - Math.exp(-dt / 0.4))
      phase = (phase + dt * (0.5 + 0.7 * strength)) % 1
      setAnim({ phase, strength })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  const { phase, strength } = anim
  if (strength < 0.01) return null
  return (
    <g pointerEvents="none" fill="none" stroke={COLORS.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {[0, 1, 2].map((i) => {
        // `ahead`: the same chevrons ahead of the bow, pointing forward (the boat gathering way).
        const dir = ahead ? -1 : 1
        let y = ahead ? -118 - i * 11 : 150 + i * 11
        let opacity = (0.3 + 0.5 * strength) * Math.min(1, strength / 0.15)
        if (style === 'slide') {
          // Each cycle the chevrons drift ~8 units aft and fade.
          y += dir * phase * 8
          opacity *= Math.sin(Math.PI * phase)
        } else if (style === 'pulse') {
          const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (phase - i * 0.2))
          opacity *= 0.35 + 0.65 * pulse
        }
        return <path key={i} d={`M -8 ${y - 5 * dir} L 0 ${y} L 8 ${y - 5 * dir}`} opacity={opacity} />
      })}
    </g>
  )
}
