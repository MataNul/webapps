import { useEffect, useState } from 'react'
import { COLORS } from '../theme'

/**
 * Going astern: three chevrons fixed just behind the transom, pointing aft (in boat units, drawn
 * inside the boat's rotation). They glow and pulse, a wave running aft, brighter and faster the
 * quicker the boat reverses. `speed` is the sternway, a share of the wind speed (positive).
 */
export function Sternway({ speed }: { speed: number }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    let frame = 0
    const tick = (now: number) => {
      setT(now / 1000)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  const strength = Math.min(1, speed / 0.08)
  if (strength < 0.03) return null
  const rate = 1 + 3 * strength
  return (
    <g pointerEvents="none">
      <defs>
        <filter id="sternway-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={3 + 3 * strength} />
        </filter>
      </defs>
      {[0, 1, 2].map((i) => {
        const y = 156 + i * 20
        // A pulse running aft along the chevrons.
        const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t * rate - i * 0.25))
        const glow = (0.25 + 0.75 * pulse) * strength
        const d = `M -16 ${y - 10} L 0 ${y} L 16 ${y - 10}`
        return (
          <g key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={d} stroke={COLORS.course} strokeWidth={9} opacity={glow * 0.8} filter="url(#sternway-glow)" />
            <path d={d} stroke={COLORS.course} strokeWidth={3.5} opacity={0.35 + 0.65 * glow} />
          </g>
        )
      })}
    </g>
  )
}
