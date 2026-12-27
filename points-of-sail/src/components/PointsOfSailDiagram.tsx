import { POINTS_OF_SAIL } from '../sailing'
import { COLORS } from '../theme'
import { useContext } from 'react'
import { SceneTurn, useUpright } from '../upright'

/** A point at `deg` clockwise from up, `r` from the centre. */
const at = (deg: number, r: number) => {
  const t = (deg * Math.PI) / 180
  return { x: Math.sin(t) * r, y: -Math.cos(t) * r }
}

/** Arc of radius r from angle a to b (degrees clockwise from up, a < b). */
function arc(a: number, b: number, r: number) {
  const p0 = at(a, r)
  const p1 = at(b, r)
  return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p1.x} ${p1.y}`
}

/**
 * The points of sail round the boat, drawn as a clean ring: a hairline circle, short ticks where
 * one point of sail gives way to the next, rough angles off the wind (≈45°, ≈90°, ≈160°), the no-go zone as a red arc, the
 * current point of sail (on the boat's side) as a bold arc, and the names just inside.
 */
export function PointsOfSailDiagram({
  radius,
  current,
  side,
  learning = false,
  reveal = [],
}: {
  radius: number
  current: string
  side: number
  learning?: boolean
  /** In learning mode, names to show anyway (both sides): the ones already found. */
  reveal?: readonly string[]
}) {
  const up = useUpright()
  // The scene's turn (the wind direction): labels anchor by where they sit on screen.
  const turn = useContext(SceneTurn)
  const screenSin = (deg: number) => Math.sin(((deg + turn) * Math.PI) / 180)
  const boundaries = [...new Set(POINTS_OF_SAIL.slice(0, -1).map((p) => p.to))]
  const now = POINTS_OF_SAIL.find((p) => p.name === current)
  return (
    <g pointerEvents="none">
      <circle r={radius} fill="none" stroke={COLORS.ink} strokeOpacity={0.16} strokeWidth={1} />
      {/* No-go zone: the one soft fill, fading in toward the ring */}
      <path d={arc(-35, 35, radius)} fill="none" stroke={COLORS.course} strokeOpacity={0.6} strokeWidth={3} strokeLinecap="round" />
      {/* Where the boat is now */}
      {now && !('noGo' in now && now.noGo) && (
        <path
          d={side > 0 ? arc(now.from, now.to, radius) : arc(-now.to, -now.from, radius)}
          fill="none"
          stroke={COLORS.ink}
          strokeOpacity={0.85}
          strokeWidth={3.5}
          strokeLinecap="round"
        />
      )}
      {/* Ticks where one point of sail meets the next */}
      {boundaries.flatMap((b) =>
        [1, -1].map((s) => {
          const p0 = at(s * b, radius - 7)
          const p1 = at(s * b, radius + 7)
          return <line key={`tick-${b}-${s}`} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke={COLORS.ink} strokeOpacity={0.35} strokeWidth={1} />
        }),
      )}
      {/* Upwind (the top half, sailing toward the wind) and downwind (the bottom half, away from it) */}
      {(
        [
          [0, 'UPWIND'],
          [180, 'DOWNWIND'],
        ] as const
      ).map(([deg, label]) => {
        // Learning mode: the student works out which half they're in.
        if (learning) return null
        const t = at(deg, radius * 0.54)
        return (
          <text key={label} x={t.x} y={t.y} transform={up(t.x, t.y)} dy="0.35em" textAnchor="middle" fontSize={11} fontWeight={600} letterSpacing={2} fill={COLORS.muted} fillOpacity={0.7}>
            {label}
          </text>
        )
      })}
      {/* Rough angles off the wind, outside the ring */}
      {[45, 90, 160].flatMap((deg) =>
        [1, -1].map((s) => {
          // Out from the ring, anchored away from it at the sides so it never runs onto the ring.
          if (learning) return null
          const sx = screenSin(s * deg)
          const side = Math.abs(sx) > 0.8
          const t = at(s * deg, radius + (side ? 10 : 18))
          const anchor = side ? (sx > 0 ? 'start' : 'end') : 'middle'
          return (
            <text key={`deg-${deg}-${s}`} x={t.x} y={t.y} transform={up(t.x, t.y)} dy="0.35em" textAnchor={anchor} fontSize={10} fill={COLORS.muted} fillOpacity={0.85}>
              ≈{deg}°
            </text>
          )
        }),
      )}
      {/* Names just inside the ring (no-go once, at the top) */}
      {/* The no-sail zone's name runs along the inside of its arc, the right way up on screen. */}
      {(!learning || current === 'In irons') && (() => {
        const flip = Math.cos((turn * Math.PI) / 180) < 0
        const r = radius - (flip ? 14 : 26)
        const a = (d: number) => at(d, r)
        const [p0, p1] = flip ? [a(40), a(-40)] : [a(-40), a(40)]
        return (
          <g>
            <path id="no-sail-arc" d={`M ${p0.x} ${p0.y} A ${r} ${r} 0 0 ${flip ? 0 : 1} ${p1.x} ${p1.y}`} fill="none" />
            <text
              fontSize={13}
              fontWeight={500}
              letterSpacing={0.2}
              stroke={COLORS.water}
              strokeOpacity={0.9}
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
              fill={COLORS.course}
              textAnchor="middle"
            >
              <textPath href="#no-sail-arc" startOffset="50%">
                No-sail zone
              </textPath>
            </text>
          </g>
        )
      })()}
      {POINTS_OF_SAIL.filter((p) => !('noGo' in p && p.noGo)).flatMap((p) =>
        [1, -1].map((s) => {
          const mid = (s * (p.from + p.to)) / 2
          // Names at the sides (on screen) are anchored to the ring's inside edge, so long ones stay inside.
          const sx = screenSin(mid)
          const beside = Math.abs(sx) > 0.85
          const pos = at(mid, radius - (beside ? 12 : 24))
          const on = p.name === current && ('noGo' in p || s === side)
          // Learning mode: only the name of the point of sail the boat is on.
          if (learning && !on && !reveal.includes(p.name)) return null
          return (
            <text
              key={`label-${p.name}-${s}`}
              x={pos.x}
              y={pos.y}
              transform={up(pos.x, pos.y)}
              dy="0.35em"
              textAnchor={beside ? (sx > 0 ? 'end' : 'start') : 'middle'}
              fontSize={13}
              fontWeight={on ? 600 : 500}
              letterSpacing={0.2}
              // A soft halo keeps the names readable over the flow.
              stroke={COLORS.water}
              strokeOpacity={0.9}
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
              fill={'noGo' in p && p.noGo ? COLORS.course : on ? COLORS.ink : COLORS.muted}
            >
              {'noGo' in p && p.noGo ? 'No-sail zone' : p.name}
            </text>
          )
        }),
      )}
    </g>
  )
}

/**
 * A ghost of the diagram turned to the apparent wind (`from`, degrees clockwise from the true
 * wind): its no-sail zone and the boundaries dashed, just inside the ring, the point of sail the
 * boat is on to the apparent wind marked, and an arrow outside the ring where the apparent wind
 * comes from.
 */
export function GhostDiagram({ radius, from, awa, side }: { radius: number; from: number; awa: number; side: number }) {
  const up = useUpright()
  const r = radius - 6
  const boundaries = [...new Set(POINTS_OF_SAIL.slice(0, -1).map((p) => p.to))]
  const now = POINTS_OF_SAIL.find((p) => awa >= p.from && awa < p.to) ?? POINTS_OF_SAIL[POINTS_OF_SAIL.length - 1]
  const tip = at(0, radius + 6)
  const tail = at(0, radius + 40)
  const label = at(0, radius + 52)
  return (
    <g pointerEvents="none" transform={`rotate(${from})`}>
      <path d={arc(-35, 35, r)} fill="none" stroke={COLORS.apparent} strokeOpacity={0.55} strokeWidth={2} strokeDasharray="6 5" />
      {!('noGo' in now && now.noGo) && (
        <path
          d={side > 0 ? arc(now.from, now.to, r) : arc(-now.to, -now.from, r)}
          fill="none"
          stroke={COLORS.apparent}
          strokeOpacity={0.75}
          strokeWidth={3}
          strokeDasharray="6 4"
          strokeLinecap="round"
        />
      )}
      {boundaries.flatMap((b) =>
        [1, -1].map((s) => {
          const p0 = at(s * b, r - 6)
          const p1 = at(s * b, r + 2)
          return <line key={`g-${b}-${s}`} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke={COLORS.apparent} strokeOpacity={0.5} strokeWidth={1} />
        }),
      )}
      {/* Where the apparent wind comes from: an arrow onto the ring, from outside. */}
      <path d={`M ${tail.x} ${tail.y} L ${tip.x} ${tip.y}`} stroke={COLORS.apparent} strokeWidth={1.8} />
      <path d={`M -5 ${tip.y - 8} L 0 ${tip.y} L 5 ${tip.y - 8}`} fill="none" stroke={COLORS.apparent} strokeWidth={1.8} strokeLinejoin="round" />
      <text
        x={label.x}
        y={label.y}
        transform={up(label.x, label.y, from)}
        dy="0.35em"
        textAnchor="middle"
        fontSize={10}
        fontWeight={600}
        letterSpacing={1}
        fill={COLORS.apparent}
        stroke={COLORS.water}
        strokeWidth={3}
        strokeOpacity={0.9}
        paintOrder="stroke"
      >
        APPARENT
      </text>
    </g>
  )
}
