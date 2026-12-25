import { useEffect, useState } from 'react'
import { sailShape } from '../sail'
import { TELLTALE, telltaleState } from '../telltale'

/** How far along the sail (luff to leech) the pair of telltales is stuck on. */
const AT = 0.3
const LENGTH = 32
const SEGMENTS = 9

/**
 * A pair of telltales on the sail, one each side, in boat units (draw inside the boat's
 * rotation). Streaming aft along the sail when the flow is attached; the windward one lifts
 * away and spins when under-sheeted, the leeward one drops and wanders when over-sheeted.
 */
export function Telltales({ boom, draft, attack, luffing }: { boom: number; draft: number; attack: number; luffing: boolean }) {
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

  const { mast, ctrl, end, leeward } = sailShape(boom, draft)
  const k = AT
  const at = {
    x: (1 - k) ** 2 * mast.x + 2 * (1 - k) * k * ctrl.x + k * k * end.x,
    y: (1 - k) ** 2 * mast.y + 2 * (1 - k) * k * ctrl.y + k * k * end.y,
  }
  const d = { x: 2 * (1 - k) * (ctrl.x - mast.x) + 2 * k * (end.x - ctrl.x), y: 2 * (1 - k) * (ctrl.y - mast.y) + 2 * k * (end.y - ctrl.y) }
  const dl = Math.hypot(d.x, d.y) || 1
  const tan = { x: d.x / dl, y: d.y / dl }
  // Normal to the sail here, pointing to leeward.
  let nrm = { x: -tan.y, y: tan.x }
  if (nrm.x * leeward.x + nrm.y * leeward.y < 0) nrm = { x: -nrm.x, y: -nrm.y }
  const { lift, stall } = telltaleState(attack, luffing)

  /** One telltale: `side` +1 leeward, -1 windward; `base` its mean angle off the sail (toward its own side). */
  const tail = (side: number, base: number, amp: number, speed: number, length: number, phase: number) => {
    const root = { x: at.x + nrm.x * 4 * side, y: at.y + nrm.y * 4 * side }
    let p = root
    let out = `M ${root.x.toFixed(1)} ${root.y.toFixed(1)}`
    for (let i = 0; i < SEGMENTS; i++) {
      const f = (i + 1) / SEGMENTS
      const wave = Math.sin(t * speed - i * 0.8 + phase) + 0.5 * Math.sin(t * speed * 1.7 - i * 1.3 + phase * 2)
      const ang = ((base + amp * wave * f) * Math.PI) / 180
      const dir = { x: tan.x * Math.cos(ang) + nrm.x * side * Math.sin(ang), y: tan.y * Math.cos(ang) + nrm.y * side * Math.sin(ang) }
      p = { x: p.x + (dir.x * length) / SEGMENTS, y: p.y + (dir.y * length) / SEGMENTS }
      out += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    }
    return out
  }

  // Windward: lifts away from the sail (up to ~80°) and spins faster the worse it is.
  const windward = tail(-1, 4 + lift * 75, 5 + lift * 45, 9 + lift * 10, LENGTH, 0)
  // Leeward: drops, falls forward and wanders; seen from above it also looks shorter (hanging).
  const leeward2 = tail(1, 4 + stall * 120, 5 + stall * 40, 7 - stall * 3, LENGTH * (1 - 0.45 * stall), 1.7)

  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={windward} stroke={TELLTALE.windward} strokeWidth={2.2} />
      <path d={leeward2} stroke={TELLTALE.leeward} strokeWidth={2.2} />
      <circle cx={at.x} cy={at.y} r={1.8} fill="#ffffff" stroke="#555" strokeWidth={0.6} />
    </g>
  )
}
