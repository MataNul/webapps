import { forceBalance } from '../forces'
import { COLORS } from '../theme'

const SAIL = '#c2410c'
const WATER = '#1d6fb8'
const NET = '#2b8a3e'

/**
 * The forces added tip to tail, bow up (a force polygon): sail force, then the board's lift,
 * then the drag; the arrow from the start to the end is the net force, along the track. Below,
 * their forward parts: the sail's drive, the board lift's small forward lean (from the leeway)
 * and the drag, adding up to the net thrust.
 */
export function ForceSum({ force, heading, boatV }: { force: { x: number; y: number }; heading: number; boatV: number }) {
  const fb = forceBalance(force, heading, boatV)
  const S = 34
  // Boat frame (x starboard, y forward) to the inset (y down), starting from the origin.
  const P = (v: { x: number; y: number }) => ({ x: v.x * S, y: -v.y * S })
  const o = { x: 0, y: 0 }
  const a = P(fb.sail)
  const b = { x: a.x + P(fb.lift).x, y: a.y + P(fb.lift).y }
  const c = { x: b.x + P(fb.drag).x, y: b.y + P(fb.drag).y }
  const pts = [o, a, b, c]
  const minX = Math.min(...pts.map((p) => p.x)) - 10
  const maxX = Math.max(...pts.map((p) => p.x)) + 10
  const minY = Math.min(...pts.map((p) => p.y)) - 10
  const maxY = Math.max(...pts.map((p) => p.y)) + 10
  const seg = (p: { x: number; y: number }, q: { x: number; y: number }, color: string, w: number, key: string) => {
    const l = Math.hypot(q.x - p.x, q.y - p.y)
    if (l < 2) return null
    const u = { x: (q.x - p.x) / l, y: (q.y - p.y) / l }
    const s = 4.5
    return (
      <g key={key}>
        <line x1={p.x} y1={p.y} x2={q.x - u.x * s * 0.6} y2={q.y - u.y * s * 0.6} stroke={color} strokeWidth={w} />
        <path d={`M ${q.x} ${q.y} L ${q.x - u.x * s - u.y * s * 0.5} ${q.y - u.y * s + u.x * s * 0.5} L ${q.x - u.x * s + u.y * s * 0.5} ${q.y - u.y * s - u.x * s * 0.5} Z`} fill={color} />
      </g>
    )
  }
  const liftFwd = fb.lift.y
  const fmt = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`
  return (
    <div className="mt-1 text-[11px] text-neutral-600">
      <div className="flex items-start gap-2">
        <svg width={Math.min(110, maxX - minX)} height={Math.min(120, maxY - minY)} viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}>
          <line x1={0} y1={maxY} x2={0} y2={minY} stroke={COLORS.muted} strokeDasharray="2 2" strokeWidth={0.8} />
          {seg(o, a, SAIL, 2, 's')}
          {seg(a, b, WATER, 2, 'l')}
          {seg(b, c, WATER, 1.2, 'd')}
          {seg(o, c, NET, 2.4, 'n')}
        </svg>
        <div className="leading-snug">
          <div className="font-medium text-neutral-800">Forward forces</div>
          <div>
            <span style={{ color: SAIL }}>sail drive</span> {fmt(fb.drive)}
          </div>
          <div>
            <span style={{ color: WATER }}>board lift</span> {fmt(liftFwd)}
          </div>
          <div>
            <span style={{ color: WATER }}>drag</span> {fmt(fb.drag.y)}
          </div>
          <div className="font-medium" style={{ color: NET }}>
            net {fmt(fb.drive + liftFwd + fb.drag.y)}
          </div>
          <div className="mt-0.5" style={{ color: NET }}>
            thrust {fb.thrust.toFixed(2)} · drag {fb.dragMag.toFixed(2)} (hull {fb.hullDrag.toFixed(2)} + induced {fb.induced.toFixed(2)})
          </div>
        </div>
      </div>
      <div className="mt-0.5 md:max-w-52">
        Tip to tail, bow up: the sail's force, the board's lift, the drag. The board cancels the
        sideways push. Thrust (the sail's force along the track) drives the boat; drag grows with
        speed until it matches.
      </div>
    </div>
  )
}
