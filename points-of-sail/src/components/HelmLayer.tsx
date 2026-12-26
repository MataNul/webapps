import { helmTendency, LEE_COLOR } from '../helm'
import { COLORS } from '../theme'
import { useUpright } from '../upright'

type Point = { x: number; y: number }

/**
 * The sail's yaw moment on the boat: the sail force at its centre of effort (an arrow), the lever
 * from the daggerboard (centre of lateral resistance), and a curved arrow round the boat for the
 * moment it makes: red weather helm (wants to round up), blue lee helm (wants to bear away).
 */
export function HelmLayer({ ce, clr, force, moment, heading }: { ce: Point; clr: Point; force: Point; moment: number; heading: number }) {
  const up = useUpright()
  const tendency = helmTendency(moment, heading)
  const color = tendency === 'weather' ? COLORS.course : tendency === 'lee' ? LEE_COLOR : COLORS.muted
  const f = Math.hypot(force.x, force.y)
  const fl = Math.min(120, f * 55)
  const tip = f > 1e-4 ? { x: ce.x + (force.x / f) * fl, y: ce.y + (force.y / f) * fl } : ce
  const head = (from: Point, to: Point, size: number) => {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const l = Math.hypot(dx, dy) || 1
    const ux = dx / l
    const uy = dy / l
    return `M ${to.x - ux * size - uy * size * 0.55} ${to.y - uy * size + ux * size * 0.55} L ${to.x} ${to.y} L ${to.x - ux * size + uy * size * 0.55} ${to.y - uy * size - ux * size * 0.55} Z`
  }
  // Curved arrow round the daggerboard: starts at the bow, sweeps the way the bow is pushed.
  const R = 132
  const sweep = Math.min(150, Math.abs(moment) * 1.4)
  const dir = moment >= 0 ? 1 : -1
  const start = heading - dir * 12
  const pt = (deg: number) => ({ x: clr.x + R * Math.sin((deg * Math.PI) / 180), y: clr.y - R * Math.cos((deg * Math.PI) / 180) })
  const a0 = pt(start)
  const a1 = pt(start + dir * sweep)
  const before = pt(start + dir * (sweep - 4))
  const label = pt(start + dir * (sweep + 14))
  return (
    <g pointerEvents="none">
      <line x1={clr.x} y1={clr.y} x2={ce.x} y2={ce.y} stroke={COLORS.ink} strokeOpacity={0.45} strokeDasharray="3 3" strokeWidth={1} />
      <circle cx={clr.x} cy={clr.y} r={3.5} fill={COLORS.hull} stroke={COLORS.ink} strokeWidth={1.2} />
      {fl > 3 && (
        <>
          <line x1={ce.x} y1={ce.y} x2={tip.x} y2={tip.y} stroke={COLORS.ink} strokeWidth={2.2} />
          <path d={head(ce, tip, 9)} fill={COLORS.ink} />
        </>
      )}
      <circle cx={ce.x} cy={ce.y} r={3.5} fill={COLORS.ink} />
      {tendency !== 'balanced' && (
        <>
          <path
            d={`M ${a0.x} ${a0.y} A ${R} ${R} 0 0 ${dir > 0 ? 1 : 0} ${a1.x} ${a1.y}`}
            fill="none"
            stroke={color}
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.85}
          />
          <path d={head(before, a1, 11)} fill={color} opacity={0.85} />
          <text
            x={label.x}
            y={label.y}
            transform={up(label.x, label.y)}
            dy="0.35em"
            textAnchor="middle"
            fontSize={13}
            fontWeight={600}
            fill={color}
            stroke={COLORS.water}
            strokeWidth={4}
            paintOrder="stroke"
          >
            {tendency === 'weather' ? 'Weather helm' : 'Lee helm'}
          </text>
        </>
      )}
    </g>
  )
}
