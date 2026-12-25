import { POINTS_OF_SAIL } from '../sailing'
import { COLORS } from '../theme'

/** A point at `deg` clockwise from up, `r` from the centre. */
const at = (deg: number, r: number) => {
  const t = (deg * Math.PI) / 180
  return { x: Math.sin(t) * r, y: -Math.cos(t) * r }
}

/** Ring sector from angle a to b (degrees clockwise from up), between radii r0 and r1. */
function sector(a: number, b: number, r0: number, r1: number) {
  const large = Math.abs(b - a) > 180 ? 1 : 0
  const p0 = at(a, r1)
  const p1 = at(b, r1)
  const p2 = at(b, r0)
  const p3 = at(a, r0)
  return `M ${p0.x} ${p0.y} A ${r1} ${r1} 0 ${large} 1 ${p1.x} ${p1.y} L ${p2.x} ${p2.y} A ${r0} ${r0} 0 ${large} 0 ${p3.x} ${p3.y} Z`
}

/**
 * The subtle points of sail diagram under the boat: a ring of sectors either side of the wind
 * (from the top), the no-go zone faintly red, the current point of sail a little darker, and
 * the names round the outside.
 */
export function PointsOfSailDiagram({ radius, current }: { radius: number; current: string }) {
  const inner = 1
  // Only the outer band (the zones' edges and their names) shows; the middle fades right out.
  return (
    <g pointerEvents="none" mask="url(#pos-fade)">
      <defs>
        <radialGradient id="pos-fade-grad" cx="0" cy="0" r={radius} gradientUnits="userSpaceOnUse">
          <stop offset="0.58" stopColor="#fff" stopOpacity={0} />
          <stop offset="0.82" stopColor="#fff" stopOpacity={1} />
        </radialGradient>
        <mask id="pos-fade" maskUnits="userSpaceOnUse" x={-radius - 40} y={-radius - 40} width={2 * radius + 80} height={2 * radius + 80}>
          <rect x={-radius - 40} y={-radius - 40} width={2 * radius + 80} height={2 * radius + 80} fill="url(#pos-fade-grad)" />
        </mask>
      </defs>
      {POINTS_OF_SAIL.flatMap((p, i) =>
        [1, -1].map((side) => {
          const a = side * p.from
          const b = side * p.to
          const on = p.name === current
          const fill = 'noGo' in p && p.noGo ? COLORS.course : COLORS.ink
          const opacity = 'noGo' in p && p.noGo ? (on ? 0.08 : 0.035) : on ? 0.06 : i % 2 ? 0.01 : 0.022
          return (
            <path
              key={`${p.name}-${side}`}
              d={side > 0 ? sector(a, b, inner, radius) : sector(b, a, inner, radius)}
              fill={fill}
              fillOpacity={opacity}
              stroke={COLORS.ink}
              strokeOpacity={0.12}
              strokeWidth={0.75}
            />
          )
        }),
      )}
      {/* Names inside the ring near its edge, on both sides (no-go once, at the top) */}
      {POINTS_OF_SAIL.flatMap((p) =>
        ('noGo' in p && p.noGo ? [0] : [1, -1]).map((side) => {
          const mid = side * (p.from + p.to) / 2
          const pos = at(mid, radius - 34)
          const on = p.name === current
          return (
            <text
              key={`label-${p.name}-${side}`}
              x={pos.x}
              y={pos.y}
              dy="0.35em"
              textAnchor="middle"
              fontSize={15}
              fontWeight={on ? 600 : 400}
              // A soft halo keeps the names readable over the flow.
              stroke={COLORS.water}
              strokeOpacity={0.85}
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
              fill={'noGo' in p && p.noGo ? COLORS.course : on ? COLORS.ink : COLORS.muted}
            >
              {'noGo' in p && p.noGo ? 'No-go zone' : p.name}
            </text>
          )
        }),
      )}
    </g>
  )
}
