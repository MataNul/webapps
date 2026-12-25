import { useEffect, useState } from 'react'
import { COLORS } from '../theme'

export type SternwayStyle = 'slide' | 'pulse' | 'static'

/**
 * Going astern: three small chevrons just behind the transom, pointing aft (in boat units, drawn
 * inside the boat's rotation), stronger the quicker the boat reverses. `speed` is the sternway, a
 * share of the wind speed (positive). Styles (switchable in Debug): `slide` they ease a little
 * way out from the stern and fade, over and over; `pulse` a gentle brightness wave runs aft;
 * `static` they just sit there.
 */
export function Sternway({ speed, style = 'slide' }: { speed: number; style?: SternwayStyle }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (style === 'static') return
    let frame = 0
    const tick = (now: number) => {
      setT(now / 1000)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [style])
  const strength = Math.min(1, speed / 0.08)
  if (strength < 0.03) return null
  return (
    <g pointerEvents="none" fill="none" stroke={COLORS.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {[0, 1, 2].map((i) => {
        let y = 150 + i * 11
        let opacity = 0.3 + 0.5 * strength
        if (style === 'slide') {
          // Each cycle the chevrons drift ~8 units aft and fade; quicker when going faster.
          const phase = (t * (0.5 + 0.7 * strength)) % 1
          y += phase * 8
          opacity *= Math.sin(Math.PI * phase)
        } else if (style === 'pulse') {
          const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (t * (0.4 + 0.5 * strength) - i * 0.2))
          opacity *= 0.35 + 0.65 * pulse
        }
        return <path key={i} d={`M -8 ${y - 5} L 0 ${y} L 8 ${y - 5}`} opacity={opacity} />
      })}
    </g>
  )
}
