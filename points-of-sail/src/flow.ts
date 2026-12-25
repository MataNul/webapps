import type { Point } from './sail'

/**
 * A quick wind-tunnel model of the air round the sail (2D potential flow, not full CFD).
 * The sail is a chain of small vortices whose strengths are chosen so the air flows along it,
 * not through it: that bends the streamlines round the sail (the lift). A stalled sail also
 * sheds swirling eddies (free vortices) off its luff and leech, which drift downwind and make
 * the wake turbulent.
 */

export type Vortex = { x: number; y: number; g: number; core: number; age?: number }

const TWO_PI = 2 * Math.PI

function induced(v: Vortex, p: Point, out: Point) {
  const dx = p.x - v.x
  const dy = p.y - v.y
  const k = v.g / (TWO_PI * (dx * dx + dy * dy + v.core * v.core))
  out.x += -dy * k
  out.y += dx * k
}

/** Air velocity at p: the oncoming flow plus every vortex. */
export function velocity(p: Point, stream: Point, vortices: Vortex[]): Point {
  const out = { x: stream.x, y: stream.y }
  for (const v of vortices) induced(v, p, out)
  return out
}

/**
 * Vortex strengths along the sail (one per panel, at its quarter point) so the flow at each
 * panel's three-quarter point runs along the panel, with the shed eddies taken into account.
 */
export function solveSail(points: Point[], stream: Point, shed: Vortex[], core: number): Vortex[] {
  const n = points.length - 1
  const bound: Vortex[] = []
  const ctrl: Point[] = []
  const normal: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    bound.push({ x: a.x + dx * 0.25, y: a.y + dy * 0.25, g: 0, core })
    ctrl.push({ x: a.x + dx * 0.75, y: a.y + dy * 0.75 })
    normal.push({ x: -dy / l, y: dx / l })
  }
  // M g = rhs, solved by Gaussian elimination (n is small).
  const m: number[][] = []
  for (let i = 0; i < n; i++) {
    const row: number[] = []
    for (let j = 0; j < n; j++) {
      const u = { x: 0, y: 0 }
      induced({ ...bound[j], g: 1 }, ctrl[i], u)
      row.push(u.x * normal[i].x + u.y * normal[i].y)
    }
    const free = velocity(ctrl[i], stream, shed)
    row.push(-(free.x * normal[i].x + free.y * normal[i].y))
    m.push(row)
  }
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    ;[m[c], m[p]] = [m[p], m[c]]
    const d = m[c][c] || 1e-9
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / d
      if (f) for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    let s = m[c][n]
    for (let k = c + 1; k < n; k++) s -= m[c][k] * bound[k].g
    bound[c].g = s / (m[c][c] || 1e-9)
  }
  return bound
}

/**
 * Streamlines: lines of "smoke" released in a row upwind and followed through the flow until
 * they leave the box. Returned as SVG path data.
 */
export function streamlines(
  stream: Point,
  vortices: Vortex[],
  box: { x: number; y: number; w: number; h: number },
  spacing: number,
): string[] {
  const speed = Math.hypot(stream.x, stream.y) || 1
  const a = { x: stream.x / speed, y: stream.y / speed }
  const across = { x: -a.y, y: a.x }
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const reach = Math.hypot(box.w, box.h) / 2 + 20
  const count = Math.ceil(reach / spacing)
  const ds = 7
  const steps = Math.ceil((2 * reach) / ds) + 40
  const inside = (p: Point) => p.x > box.x - 30 && p.x < box.x + box.w + 30 && p.y > box.y - 30 && p.y < box.y + box.h + 30
  const step = (p: Point, h: number): Point => {
    const v = velocity(p, stream, vortices)
    const l = Math.hypot(v.x, v.y) || 1
    return { x: (v.x / l) * h, y: (v.y / l) * h }
  }
  const lines: string[] = []
  for (let i = -count; i <= count; i++) {
    let p = { x: cx - a.x * reach + across.x * i * spacing, y: cy - a.y * reach + across.y * i * spacing }
    let d = `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    let entered = false
    for (let s = 0; s < steps; s++) {
      // Midpoint (RK2) step of fixed length along the flow.
      const k1 = step(p, ds / 2)
      const k2 = step({ x: p.x + k1.x, y: p.y + k1.y }, ds)
      p = { x: p.x + k2.x, y: p.y + k2.y }
      if (s % 2 === 1) d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
      if (inside(p)) entered = true
      else if (entered) break
    }
    if (entered) lines.push(d)
  }
  return lines
}
