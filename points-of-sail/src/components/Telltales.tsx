import { useEffect, useRef, useState } from 'react'
import { sailCurve, sailShape, type Point } from '../sail'
import { TELLTALE, telltaleState, windwardLift } from '../telltale'
import { COLORS } from '../theme'

/** How far along the sail (luff to leech) the pair of telltales is stuck on. */
const AT = 0.3
const LENGTH = 32
const SEGMENTS = 9

type Props = {
  boom: number
  boomSide: number
  flutter: number
  wave: number
  draft: number
  attack: number
  luffing: boolean
  heading: number
  /** The air at a world point; `side` -1 for the windward yarn, +1 for the leeward one. */
  sample?: (p: Point, side: number) => Point | null
}

/** Trace both telltales for time `t`, easing from the angles in `smooth` (updated in place). */
function trace({ boom, boomSide, flutter, wave, draft, attack, luffing, heading, sample }: Props, t: number, smooth: number[][]) {
  const { leeward } = sailShape(boom, draft, boomSide)
  // On the drawn sail (waves and all) so the telltales ride the cloth.
  const N = 40
  const curve = sailCurve(boom, draft, boomSide, flutter, wave, N)
  const i0 = Math.round(AT * N)
  const at = curve[i0]
  const d = { x: curve[i0 + 1].x - curve[i0 - 1].x, y: curve[i0 + 1].y - curve[i0 - 1].y }
  const dl = Math.hypot(d.x, d.y) || 1
  const tan = { x: d.x / dl, y: d.y / dl }
  // Normal to the sail here, pointing to leeward.
  let nrm = { x: -tan.y, y: tan.x }
  if (nrm.x * leeward.x + nrm.y * leeward.y < 0) nrm = { x: -nrm.x, y: -nrm.y }
  const { lift, stall } = telltaleState(attack, luffing)
  // The windward yarn's nudge off the sail when under-sheeted (see windwardLift).
  const push = Math.sqrt(windwardLift(attack, luffing))
  const rad = (heading * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const toWorld = (p: Point) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos })
  const toBoat = (v: Point) => ({ x: v.x * cos + v.y * sin, y: -v.x * sin + v.y * cos })

  /**
   * One telltale (`side` +1 leeward, -1 windward), as segment angles off the sail's tangent
   * (toward its own side). From the flow if it is known, else from `base`/`amp`.
   */
  const tail = (index: number, side: number, base: number, amp: number, speed: number, length: number, phase: number) => {
    const root = { x: at.x + nrm.x * 4 * side, y: at.y + nrm.y * 4 * side }
    const prev = smooth[index]
    const angles: number[] = []
    let p = root
    let out = `M ${root.x.toFixed(1)} ${root.y.toFixed(1)}`
    // Both yarns are the same length, whatever the air does.
    const len = length
    for (let i = 0; i < SEGMENTS; i++) {
      const f = (i + 1) / SEGMENTS
      const wave = Math.sin(t * speed - i * 0.8 + phase) + 0.5 * Math.sin(t * speed * 1.7 - i * 1.3 + phase * 2)
      let ang = base + amp * wave * f
      const v = sample?.(toWorld(p), side)
      if (v) {
        const b = toBoat(v)
        const r = Math.hypot(b.x, b.y)
        // Flow angle off the sail, toward this telltale's side; it can't go through the sail.
        const along = b.x * tan.x + b.y * tan.y
        const off = Math.max(0.03 * r, (b.x * nrm.x + b.y * nrm.y) * side)
        const flowAng = (Math.atan2(off, along) * 180) / Math.PI
        // Slow, churning air: the yarn hangs and wanders. Only on the lee side: slow air on the
        // windward face is the steady high pressure there, and that yarn still streams aft.
        const slack = Math.max(0, Math.min(1, 1 - r / 0.55))
        ang = flowAng + (1.5 + (side > 0 ? 70 : 6) * slack) * wave * f
      }
      // Under-sheeted: the windward yarn lifts off the sail toward the luff and twitches, more the
      // further the sheet is eased.
      if (side < 0 && push > 0) {
        const target = push * 120 + (10 + 50 * push) * wave * f
        ang += (target - ang) * push
      }
      // Ease toward the new angle so read-back steps don't make it twitch.
      const last = prev[i]
      if (last !== undefined) {
        let dA = ang - last
        dA -= 360 * Math.round(dA / 360)
        ang = last + dA * 0.35
      }
      angles.push(ang)
      const ar = (ang * Math.PI) / 180
      const dir = { x: tan.x * Math.cos(ar) + nrm.x * side * Math.sin(ar), y: tan.y * Math.cos(ar) + nrm.y * side * Math.sin(ar) }
      p = { x: p.x + (dir.x * len) / SEGMENTS, y: p.y + (dir.y * len) / SEGMENTS }
      out += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    }
    smooth[index] = angles
    return out
  }

  // Fallback rules: windward lifts away and spins when under-sheeted; leeward drops and wanders
  // when over-sheeted.
  // Each yarn keeps its own face of the sail (and its colour): index 0 port, 1 starboard.
  const leeIsStarboard = boomSide >= 0
  const windward = tail(leeIsStarboard ? 0 : 1, -1, lift * 75, 1 + lift * 45, 9 + Math.max(lift, push) * 10, LENGTH, 0)
  const lee = tail(leeIsStarboard ? 1 : 0, 1, stall * 120, 1 + stall * 40, 7 - stall * 3, LENGTH, 1.7)

  // Which face of the sail is leeward: the starboard face when the boom is out to starboard.
  return { windward, leeward: lee, at, leeIsStarboard }
}

/**
 * A pair of telltales on the sail, one each side, in boat units (draw inside the boat's
 * rotation). Each one is traced along the air that is actually flowing past it (`sample`, in
 * world units, as a share of the free stream): streaming straight aft in attached flow, blowing
 * forward toward the mast where the air runs that way, and drooping and wandering where the air
 * is slow and churning. Where no flow is known it falls back to the angle-of-attack rules.
 */
export function Telltales(props: Props) {
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })
  const [paths, setPaths] = useState<{ windward: string; leeward: string; at: Point; leeIsStarboard: boolean } | null>(null)
  useEffect(() => {
    let frame = 0
    const smooth: number[][] = [[], []]
    const tick = (now: number) => {
      setPaths(trace(latest.current, now / 1000, smooth))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  if (!paths) return null
  const { windward, leeward: leeward2, at, leeIsStarboard } = paths
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={windward} stroke={leeIsStarboard ? TELLTALE.port : TELLTALE.starboard} strokeWidth={2.2} />
      <path d={leeward2} stroke={leeIsStarboard ? TELLTALE.starboard : TELLTALE.port} strokeWidth={2.2} />
      <circle cx={at.x} cy={at.y} r={1.8} fill={COLORS.hull} stroke={COLORS.layline} strokeWidth={0.6} />
    </g>
  )
}
