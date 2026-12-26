import { useMemo } from 'react'
import { polar } from '../potential'
import { WIND_KNOTS } from '../sailing'
import { COLORS } from '../theme'

const VMG = '#2b8a3e'

/**
 * Polar diagram: the best speed the boat can hold at each angle off the true wind (wind from
 * the top, both tacks), with rings every 2 knots. Marks the best upwind and downwind VMG angles
 * (the speed made good straight into or away from the wind, `speed × cos(angle)`) with the
 * tangent lines that find them, and the boat's own heading and speed.
 */
export function PolarDiagram({ apparent, heading, speed }: { apparent: number; heading: number; speed: number }) {
  const pts = useMemo(() => polar(apparent, 2.5).map((p) => ({ ...p, kn: p.v * WIND_KNOTS })), [apparent])
  const R = 92
  const top = Math.max(8, Math.ceil(Math.max(...pts.map((p) => p.kn)) / 2) * 2)
  const k = R / top
  const at = (twa: number, kn: number, side = 1) => {
    const a = (twa * Math.PI) / 180
    return { x: side * Math.sin(a) * kn * k, y: -Math.cos(a) * kn * k }
  }
  const curve = (side: number) => pts.map((p, i) => `${i ? 'L' : 'M'} ${at(p.twa, p.kn, side).x.toFixed(1)} ${at(p.twa, p.kn, side).y.toFixed(1)}`).join(' ')
  // VMG: speed × cos(angle); best upwind (most positive) and downwind (most negative).
  const vmg = pts.map((p) => ({ ...p, vmg: p.kn * Math.cos((p.twa * Math.PI) / 180) }))
  const up = vmg.reduce((b, p) => (p.vmg > b.vmg ? p : b), vmg[0])
  const down = vmg.reduce((b, p) => (p.vmg < b.vmg ? p : b), vmg[0])
  const off = Math.abs(((((heading + 180) % 360) + 360) % 360) - 180)
  const side = ((((heading % 360) + 360) % 360) < 180 ? 1 : -1)
  const boat = at(off, speed, side)
  const myVmg = speed * Math.cos((off * Math.PI) / 180)
  const upP = at(up.twa, up.kn, side)
  const downP = at(down.twa, down.kn, side)
  return (
    <div className="rounded-md bg-white/90 p-2 text-[11px] text-neutral-600 shadow-sm">
      <div className="mb-0.5 font-medium text-neutral-800">Polar · best speed (kn)</div>
      <svg width={2 * R + 30} height={2 * R + 24} viewBox={`${-R - 15} ${-R - 14} ${2 * R + 30} ${2 * R + 24}`}>
        {Array.from({ length: top / 2 }, (_, i) => (i + 1) * 2).map((r) => (
          <g key={r}>
            <circle r={r * k} fill="none" stroke={COLORS.muted} strokeOpacity={0.3} strokeWidth={0.6} />
            <text x={2} y={-r * k - 1} fontSize={8} fill={COLORS.muted}>
              {r}
            </text>
          </g>
        ))}
        {[45, 90, 135].map((d) => (
          <g key={d}>
            <line x1={0} y1={0} x2={at(d, top, 1).x} y2={at(d, top, 1).y} stroke={COLORS.muted} strokeOpacity={0.25} strokeWidth={0.6} />
            <line x1={0} y1={0} x2={at(d, top, -1).x} y2={at(d, top, -1).y} stroke={COLORS.muted} strokeOpacity={0.25} strokeWidth={0.6} />
          </g>
        ))}
        <line x1={0} y1={-R} x2={0} y2={R} stroke={COLORS.muted} strokeOpacity={0.4} strokeWidth={0.6} />
        <text x={0} y={-R - 4} textAnchor="middle" fontSize={8.5} fill={COLORS.muted}>
          wind ↓
        </text>
        {/* VMG: horizontal tangents to the curve at the best upwind and downwind angles */}
        <line x1={-R} y1={upP.y} x2={R} y2={upP.y} stroke={VMG} strokeOpacity={0.5} strokeDasharray="3 2" strokeWidth={0.8} />
        <line x1={-R} y1={downP.y} x2={R} y2={downP.y} stroke={VMG} strokeOpacity={0.5} strokeDasharray="3 2" strokeWidth={0.8} />
        <path d={curve(1)} fill="none" stroke={COLORS.ink} strokeWidth={1.4} />
        <path d={curve(-1)} fill="none" stroke={COLORS.ink} strokeWidth={1.4} />
        <circle cx={upP.x} cy={upP.y} r={2.6} fill={VMG} />
        <circle cx={downP.x} cy={downP.y} r={2.6} fill={VMG} />
        {/* The boat: its angle off the wind and speed now */}
        <line x1={0} y1={0} x2={boat.x} y2={boat.y} stroke={COLORS.course} strokeWidth={1} />
        <circle cx={boat.x} cy={boat.y} r={3.2} fill={COLORS.course} />
      </svg>
      <div className="leading-snug">
        <div>
          <span style={{ color: VMG }}>Best VMG</span> upwind {up.twa.toFixed(0)}° ({up.vmg.toFixed(1)} kn), downwind{' '}
          {down.twa.toFixed(0)}° ({(-down.vmg).toFixed(1)} kn)
        </div>
        <div>
          <span style={{ color: COLORS.course }}>You</span>: VMG {myVmg >= 0 ? '' : '−'}
          {Math.abs(myVmg).toFixed(1)} kn {myVmg >= 0 ? 'upwind' : 'downwind'}
        </div>
      </div>
    </div>
  )
}
