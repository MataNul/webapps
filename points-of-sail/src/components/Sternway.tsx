import { useEffect, useState } from 'react'
import { COLORS } from '../theme'

/**
 * Going astern: chevrons streaming back from the transom (in boat units, drawn inside the boat's
 * rotation) and a label, stronger the faster the boat reverses. `speed` is the sternway, a share
 * of the wind speed (positive).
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
  const strength = Math.min(1, speed / 0.06)
  if (strength < 0.05) return null
  const gap = 22
  const shift = ((t * 40 * strength) % gap + gap) % gap
  return (
    <g pointerEvents="none" opacity={strength}>
      {[0, 1, 2, 3].map((i) => {
        const y = 150 + i * gap + shift
        const fade = 1 - (i * gap + shift) / (4 * gap)
        return (
          <path
            key={i}
            d={`M -14 ${y - 8} L 0 ${y} L 14 ${y - 8}`}
            fill="none"
            stroke={COLORS.course}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.8 * fade}
          />
        )
      })}
    </g>
  )
}
