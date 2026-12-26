import { MAST, BOOM } from '../sail'
import { COLORS } from '../theme'
import { useUpright } from '../upright'

/**
 * The sail's chord line (mast to boom end, extended forward of the mast) and the apparent wind
 * arriving at the mast, with the angle between them: the angle of attack. Boat units, bow up
 * (draw inside the boat's rotation). `boom` is the signed boom angle (+ starboard), `awa` the
 * apparent wind angle off the bow (0..180), `side` the boom's side (+1 starboard) and `heading`
 * the boat's, so the label can be drawn upright.
 */
export function ChordLayer({ boom, awa, side, heading = 0 }: { boom: number; awa: number; side: number; heading?: number }) {
  const upright = useUpright()
  const b = (boom * Math.PI) / 180
  // Aft along the chord, and forward (the chord line's extension ahead of the mast).
  const aft = { x: Math.sin(b), y: Math.cos(b) }
  const fwd = { x: -aft.x, y: -aft.y }
  // Toward where the apparent wind comes from: off the bow, on the side away from the boom.
  const w = (awa * Math.PI) / 180
  const up = { x: -side * Math.sin(w), y: -Math.cos(w) }
  const attack = Math.round(awa - Math.abs(boom))
  const at = (d: { x: number; y: number }, r: number) => ({ x: MAST.x + d.x * r, y: MAST.y + d.y * r })
  // Well past both ends, out beyond the hull.
  const end = at(aft, BOOM + 90)
  const ahead = at(fwd, 170)
  const windFar = at(up, 120)
  // Arc from the chord to the wind at radius R; the label sits on the bisector.
  const R = 46
  const a0 = Math.atan2(fwd.y, fwd.x)
  let a1 = Math.atan2(up.y, up.x)
  let da = a1 - a0
  da -= 2 * Math.PI * Math.round(da / (2 * Math.PI))
  a1 = a0 + da
  const p0 = at(fwd, R)
  const p1 = at(up, R)
  const mid = (a0 + a1) / 2
  const label = { x: MAST.x + Math.cos(mid) * (R + 14), y: MAST.y + Math.sin(mid) * (R + 14) }
  const sweep = da > 0 ? 1 : 0
  const arrow = at(up, 14)
  const arrowBase = at(up, 24)
  const n = { x: -up.y, y: up.x }
  return (
    <g pointerEvents="none">
      {/* Chord: through the boom end and the mast, extended out beyond the boat both ways */}
      <line x1={end.x} y1={end.y} x2={ahead.x} y2={ahead.y} stroke={COLORS.ink} strokeOpacity={0.55} strokeWidth={1} strokeDasharray="5 3" />
      {/* Apparent wind, arriving at the mast */}
      <line x1={windFar.x} y1={windFar.y} x2={arrowBase.x} y2={arrowBase.y} stroke={COLORS.muted} strokeWidth={1.2} />
      <path
        d={`M ${arrow.x} ${arrow.y} L ${arrowBase.x + n.x * 4} ${arrowBase.y + n.y * 4} L ${arrowBase.x - n.x * 4} ${arrowBase.y - n.y * 4} Z`}
        fill={COLORS.muted}
      />
      {Math.abs(da) > 0.02 && (
        <path d={`M ${p0.x} ${p0.y} A ${R} ${R} 0 0 ${sweep} ${p1.x} ${p1.y}`} fill="none" stroke={COLORS.course} strokeWidth={1.5} />
      )}
      <text x={label.x} y={label.y} dy="0.35em" transform={upright(label.x, label.y, heading)} textAnchor="middle" fontSize={12} fontWeight={600} fill={COLORS.course}>
        {attack}°
      </text>
    </g>
  )
}
