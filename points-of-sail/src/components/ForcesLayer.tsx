import { forceBalance, toWorld } from '../forces'
import { COLORS } from '../theme'
import { useUpright } from '../upright'

type Point = { x: number; y: number }

/** Screen units per unit of force (as the Helm layer draws the sail force). */
const SCALE = 55
const SAIL = '#c2410c'
const WATER = '#1d6fb8'
const NET = '#2b8a3e'

/**
 * The forces on the boat, in world units: the sail's total force at its centre of effort (CE),
 * split into drive (along the boat) and side force (across it); the water's answer on the
 * daggerboard at the centre of lateral resistance (CLR), split into lift and drag; and the
 * rudder's force. The boat here doesn't really slide through the water, so its leeway is
 * worked out from the side force and the speed (a theoretical leeway): the water meets the
 * board at that small angle, and the board's lift, square to the water, leans forward with it.
 * Thrust, the sail's force along the track, is drawn ahead of the bow, against the drag behind
 * the stern: equal at a steady speed, thrust bigger while the boat speeds up.
 */
export function ForcesLayer({
  ce,
  clr,
  force,
  hold,
  heading,
  boatV,
}: {
  ce: Point
  clr: Point
  force: Point
  /** The rudder's turning moment (same units as the sail's moment about the CLR). */
  hold: number
  heading: number
  boatV: number
}) {
  const up = useUpright()
  const h = (heading * Math.PI) / 180
  const fwd = { x: Math.sin(h), y: -Math.cos(h) }
  const stbd = { x: Math.cos(h), y: Math.sin(h) }
  const fb = forceBalance(force, heading, boatV)
  const { leeway } = fb
  const lee = fb.side >= 0 ? 1 : -1
  const W = (v: { x: number; y: number }) => toWorld(v, heading)
  const track = W(fb.track)
  const flow = { x: -track.x, y: -track.y }
  const lift = W(fb.lift)
  const drag = W(fb.drag)
  const water = { x: lift.x + drag.x, y: lift.y + drag.y }
  // Thrust ahead of the bow along the track; the drag opposing it behind the stern.
  const thrustV = W({ x: fb.track.x * fb.thrust, y: fb.track.y * fb.thrust })
  const dragV = W({ x: -fb.track.x * fb.dragMag, y: -fb.track.y * fb.dragMag })
  const thrustFrom = { x: clr.x + fwd.x * 92, y: clr.y + fwd.y * 92 }
  const dragFrom = { x: clr.x - fwd.x * 115, y: clr.y - fwd.y * 115 }
  const drive = fb.drive
  const side = fb.side
  // Rudder: a sideways force at the blade making the moment `hold` about the CLR.
  const rudder = { x: -fwd.x * 110, y: -fwd.y * 110 }
  const arm = { x: rudder.x - clr.x, y: rudder.y - clr.y }
  const cross = arm.x * stbd.y - arm.y * stbd.x
  const r = Math.abs(cross) > 1e-6 ? hold / cross : 0
  const rudderF = { x: stbd.x * r, y: stbd.y * r }

  const arrow = (from: Point, f: Point, color: string, width: number, key: string, dash?: string) => {
    const l = Math.hypot(f.x, f.y) * SCALE
    if (l < 4) return null
    const len = Math.min(150, l)
    const u = { x: f.x / Math.hypot(f.x, f.y), y: f.y / Math.hypot(f.x, f.y) }
    const tip = { x: from.x + u.x * len, y: from.y + u.y * len }
    const s = 5 + width * 1.5
    return (
      <g key={key}>
        <line x1={from.x} y1={from.y} x2={tip.x - u.x * s * 0.6} y2={tip.y - u.y * s * 0.6} stroke={color} strokeWidth={width} strokeDasharray={dash} />
        <path
          d={`M ${tip.x} ${tip.y} L ${tip.x - u.x * s - u.y * s * 0.5} ${tip.y - u.y * s + u.x * s * 0.5} L ${tip.x - u.x * s + u.y * s * 0.5} ${tip.y - u.y * s - u.x * s * 0.5} Z`}
          fill={color}
        />
      </g>
    )
  }
  const label = (p: Point, f: Point, text: string, color: string, key: string) => {
    const l = Math.min(150, Math.hypot(f.x, f.y) * SCALE)
    if (l < 4) return null
    const u = { x: f.x / Math.hypot(f.x, f.y), y: f.y / Math.hypot(f.x, f.y) }
    return (
      <text key={key} x={p.x + u.x * (l + 12)} y={p.y + u.y * (l + 12)} transform={up(p.x + u.x * (l + 12), p.y + u.y * (l + 12))} dy="0.35em" textAnchor="middle" fontSize={10.5} fontWeight={600} fill={color} stroke={COLORS.water} strokeWidth={3} paintOrder="stroke">
        {text}
      </text>
    )
  }
  const driveV = { x: fwd.x * drive, y: fwd.y * drive }
  const sideV = { x: stbd.x * side, y: stbd.y * side }

  // Leeway: the heading and the track drawn ahead of the bow, with the angle between them.
  const bow = { x: clr.x + fwd.x * 90, y: clr.y + fwd.y * 90 }
  const far = 75
  const hEnd = { x: bow.x + fwd.x * far, y: bow.y + fwd.y * far }
  const tEnd = { x: bow.x + track.x * far, y: bow.y + track.y * far }
  const R = 55
  const a0 = { x: bow.x + fwd.x * R, y: bow.y + fwd.y * R }
  const a1 = { x: bow.x + track.x * R, y: bow.y + track.y * R }
  const crossFT = fwd.x * track.y - fwd.y * track.x

  return (
    <g pointerEvents="none">
      {/* Water flowing past the board, from ahead and a little to leeward (the leeway) */}
      {leeway > 0.3 &&
        [-26, 0, 26].map((o) => {
          const base = { x: clr.x + stbd.x * o + track.x * 70, y: clr.y + stbd.y * o + track.y * 70 }
          const end = { x: base.x + flow.x * 140, y: base.y + flow.y * 140 }
          return (
            <g key={`w${o}`}>
              <line x1={base.x} y1={base.y} x2={end.x} y2={end.y} stroke={WATER} strokeOpacity={0.35} strokeWidth={1} strokeDasharray="6 4" />
              {o === 26 * -lee && (
                // Labelled at its far (aft) end, on the windward side, clear of the force arrows.
                <text
                  x={end.x - stbd.x * lee * 8}
                  y={end.y - stbd.y * lee * 8}
                  transform={up(end.x - stbd.x * lee * 8, end.y - stbd.y * lee * 8)}
                  dy="0.35em"
                  textAnchor={stbd.x * lee >= 0 ? 'end' : 'start'}
                  fontSize={10}
                  fontStyle="italic"
                  fill={WATER}
                  fillOpacity={0.8}
                  stroke={COLORS.water}
                  strokeWidth={3}
                  paintOrder="stroke"
                >
                  water flow
                </text>
              )}
            </g>
          )
        })}
      {leeway > 0.3 && (
        <g>
          <line x1={bow.x} y1={bow.y} x2={hEnd.x} y2={hEnd.y} stroke={COLORS.ink} strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 3" />
          <line x1={bow.x} y1={bow.y} x2={tEnd.x} y2={tEnd.y} stroke={WATER} strokeWidth={1.4} />
          <path d={`M ${a0.x} ${a0.y} A ${R} ${R} 0 0 ${crossFT > 0 ? 1 : 0} ${a1.x} ${a1.y}`} fill="none" stroke={WATER} strokeWidth={1.4} />
          <text
            x={hEnd.x - stbd.x * lee * 10}
            y={hEnd.y - stbd.y * lee * 10}
            transform={up(hEnd.x - stbd.x * lee * 10, hEnd.y - stbd.y * lee * 10)}
            dy="0.35em"
            textAnchor={stbd.x * lee >= 0 ? 'end' : 'start'}
            fontSize={10.5}
            fontWeight={600}
            fill={WATER}
            stroke={COLORS.water}
            strokeWidth={3}
            paintOrder="stroke"
          >
            leeway ≈{leeway.toFixed(0)}°
          </text>
        </g>
      )}
      {/* Sail: total force at the CE, and its drive and side-force parts */}
      {arrow(ce, driveV, SAIL, 1.2, 'drive', '4 3')}
      {arrow(ce, sideV, SAIL, 1.2, 'side', '4 3')}
      {arrow(ce, force, SAIL, 2.6, 'sail')}
      {label(ce, driveV, 'drive', SAIL, 'ld')}
      {label(ce, sideV, 'side force', SAIL, 'ls')}
      {label(ce, force, 'sail force', SAIL, 'lf')}
      {/* Water on the daggerboard: lift (square to the flow) and drag (along it) */}
      {arrow(clr, drag, WATER, 1.2, 'drag', '4 3')}
      {arrow(clr, lift, WATER, 1.2, 'lift', '4 3')}
      {arrow(clr, water, WATER, 2.6, 'board')}
      {label(clr, lift, 'board lift', WATER, 'll')}
      {label(clr, water, 'resistance force', WATER, 'lw')}
      {label(clr, drag, 'drag', WATER, 'lg')}
      {/* Thrust: the sail's force along the track, from the bow; against it the drag, from the stern */}
      {arrow(thrustFrom, thrustV, NET, 3, 'thrust')}
      {label(thrustFrom, thrustV, 'thrust', NET, 'lt')}
      {arrow(dragFrom, dragV, NET, 1.6, 'tdrag', '5 3')}
      {label(dragFrom, dragV, 'drag', NET, 'ltd')}
      {/* Rudder */}
      {arrow(rudder, rudderF, COLORS.ink, 2, 'rudder')}
      {label(rudder, rudderF, 'rudder', COLORS.ink, 'lr')}
      {/* CE and CLR */}
      <circle cx={ce.x} cy={ce.y} r={4} fill={SAIL} stroke={COLORS.hull} strokeWidth={1.2} />
      <circle cx={clr.x} cy={clr.y} r={4} fill={WATER} stroke={COLORS.hull} strokeWidth={1.2} />
      <text x={ce.x - 9} y={ce.y - 9} transform={up(ce.x - 9, ce.y - 9)} textAnchor="end" fontSize={10.5} fontWeight={700} fill={SAIL} stroke={COLORS.water} strokeWidth={3} paintOrder="stroke">
        CE
      </text>
      <text x={clr.x - 9} y={clr.y + 14} transform={up(clr.x - 9, clr.y + 14)} textAnchor="end" fontSize={10.5} fontWeight={700} fill={WATER} stroke={COLORS.water} strokeWidth={3} paintOrder="stroke">
        CLR
      </text>
    </g>
  )
}
