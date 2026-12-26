import type { Vortex } from './flow'
import type { Point } from './sail'

/**
 * Exact 2D potential flow round the sail, by conformal mapping (the Joukowski transform). A
 * circle in the ζ-plane maps onto a thin circular arc in the z-plane (z = ζ + c²/ζ), so the flow
 * round a cambered sail is the textbook flow round a cylinder, with the circulation set by the
 * Kutta condition at the leech (the air leaves the leech smoothly). Streamlines are lines of
 * constant stream function ψ: perfectly smooth, never crossing the sail (which is itself one of
 * them), and closer together where the air is faster. Shed eddies of a stalled sail are added as
 * point vortices with their image inside the circle, so the sail stays a streamline.
 */

type C = { re: number; im: number }
const cx = (re: number, im = 0): C => ({ re, im })
const add = (a: C, b: C): C => cx(a.re + b.re, a.im + b.im)
const sub = (a: C, b: C): C => cx(a.re - b.re, a.im - b.im)
const mul = (a: C, b: C): C => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)
const div = (a: C, b: C): C => {
  const d = b.re * b.re + b.im * b.im || 1e-12
  return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d)
}
const abs2 = (a: C) => a.re * a.re + a.im * a.im
const sqrtC = (a: C): C => {
  const r = Math.sqrt(Math.hypot(a.re, a.im))
  const t = Math.atan2(a.im, a.re) / 2
  return cx(r * Math.cos(t), r * Math.sin(t))
}
const expi = (t: number): C => cx(Math.cos(t), Math.sin(t))

export type Field = {
  /** Stream function at a world point. */
  psi: (p: Point) => number
  /** Air velocity at a world point (free stream speed as given). */
  vel: (p: Point) => Point
  /** ψ on the sail: the dividing streamline. */
  psiSail: number
  speed: number
}

/**
 * The flow field for the sail (world points luff to leech), the oncoming air `stream`, a scale
 * on the circulation (1: Kutta condition; less for a stalled sail), and any shed eddies.
 */
export function sailField(sail: Point[], stream: Point, circulation: number, eddies: Vortex[]): Field {
  const luff = sail[0]
  const leech = sail[sail.length - 1]
  const mid = { x: (luff.x + leech.x) / 2, y: (luff.y + leech.y) / 2 }
  const L = Math.hypot(leech.x - luff.x, leech.y - luff.y) || 1
  const u = { x: (leech.x - luff.x) / L, y: (leech.y - luff.y) / L }
  const perp = { x: -u.y, y: u.x }
  const belly = sail[Math.floor(sail.length / 2)]
  const side = (belly.x - mid.x) * perp.x + (belly.y - mid.y) * perp.y >= 0 ? 1 : -1
  const n = { x: perp.x * side, y: perp.y * side }
  const depth = Math.abs((belly.x - mid.x) * n.x + (belly.y - mid.y) * n.y)
  // Arc from -2c to 2c, rising 2m: c from the chord, m from the depth of the sail.
  const c = L / 4
  const m = Math.min(depth / 2, c * 0.6)
  const z0 = cx(0, m)
  const R = Math.sqrt(c * c + m * m)
  const U = Math.hypot(stream.x, stream.y) || 1e-6
  const alpha = Math.atan2(stream.x * n.x + stream.y * n.y, stream.x * u.x + stream.y * u.y)
  const beta = Math.atan2(-m, c)
  const gamma = 4 * Math.PI * U * R * Math.sin(beta - alpha) * circulation
  const eA = expi(-alpha)
  const eB = expi(alpha)
  const c2 = cx(c * c)

  const toLocal = (p: Point): C => cx((p.x - mid.x) * u.x + (p.y - mid.y) * u.y, (p.x - mid.x) * n.x + (p.y - mid.y) * n.y)
  /** z (local) to ζ outside the circle. */
  const toZeta = (z: C): C => {
    const s = sqrtC(sub(mul(z, z), cx(4 * c * c)))
    const a = cx((z.re + s.re) / 2, (z.im + s.im) / 2)
    const b = cx((z.re - s.re) / 2, (z.im - s.im) / 2)
    return abs2(sub(a, z0)) >= abs2(sub(b, z0)) ? a : b
  }
  const eddy = eddies.map((e) => {
    const ze = toZeta(toLocal(e))
    const d = sub(ze, z0)
    // Image point inside the circle keeps the circle (the sail) a streamline.
    const img = add(z0, div(cx(R * R), cx(d.re, -d.im)))
    return { ze, img, g: e.g * side, core: e.core }
  })

  const psiZeta = (z: C): number => {
    const d = sub(z, z0)
    let psi = U * mul(d, eA).im + U * R * R * div(eB, d).im - (gamma / (2 * Math.PI)) * 0.5 * Math.log(abs2(d) + 1e-9)
    for (const e of eddy) {
      const a = abs2(sub(z, e.ze)) + e.core * e.core
      const b = abs2(sub(z, e.img)) + e.core * e.core
      psi -= (e.g / (4 * Math.PI)) * (Math.log(a) - Math.log(b))
    }
    return psi
  }

  const psi = (p: Point) => psiZeta(toZeta(toLocal(p)))
  const vel = (p: Point): Point => {
    const z = toZeta(toLocal(p))
    const d = sub(z, z0)
    // dW/dζ, then divided by dz/dζ = 1 - c²/ζ².
    let w = sub(mul(cx(U), sub(eA, div(mul(cx(R * R), eB), mul(d, d)))), div(cx(0, gamma / (2 * Math.PI)), d))
    for (const e of eddy) {
      const a = sub(z, e.ze)
      const b = sub(z, e.img)
      const ka = 1 / (abs2(a) + e.core * e.core)
      const kb = 1 / (abs2(b) + e.core * e.core)
      // -i g/2π (1/(ζ-ζe) - 1/(ζ-ζi)), softened by the core.
      const t = cx(a.re * ka - b.re * kb, -(a.im * ka - b.im * kb))
      w = add(w, mul(cx(0, -e.g / (2 * Math.PI)), t))
    }
    const dz = sub(cx(1), div(c2, mul(z, z)))
    const v = div(w, abs2(dz) < 1e-4 ? cx(1e-2) : dz)
    // u - iv = dW/dz; back to world.
    const lx = v.re
    const ly = -v.im
    return { x: lx * u.x + ly * n.x, y: lx * u.y + ly * n.y }
  }
  return { psi, vel, psiSail: psiZeta(add(z0, cx(R))), speed: U }
}

/**
 * Streamlines as contours of ψ (marching squares on a grid over `box`), one every `spacing`
 * screen units of oncoming air, starting from the sail's own streamline. Smoothed SVG paths.
 */
export function contourStreamlines(field: Field, box: { x: number; y: number; w: number; h: number }, spacing: number, step = 5): string[] {
  const nx = Math.ceil(box.w / step) + 1
  const ny = Math.ceil(box.h / step) + 1
  const val = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) val[j * nx + i] = field.psi({ x: box.x + i * step, y: box.y + j * step })
  const dpsi = field.speed * spacing
  const lvl = (v: number) => (v - field.psiSail) / dpsi
  // Segments per level, keyed by the grid edges they join.
  const byLevel = new Map<number, Map<number, number[][]>>()
  const pts = new Map<number, Point>()
  const edgePoint = (k: number, key: number, a: number, b: number, pa: Point, pb: Point) => {
    const id = key * 4096 + (k + 2048)
    if (!pts.has(id)) {
      const t = (k - a) / (b - a)
      pts.set(id, { x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t })
    }
    return id
  }
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const i0 = j * nx + i
      const v = [lvl(val[i0]), lvl(val[i0 + 1]), lvl(val[i0 + nx + 1]), lvl(val[i0 + nx])]
      const lo = Math.ceil(Math.min(...v))
      const hi = Math.floor(Math.max(...v))
      if (hi < lo) continue
      const p = [
        { x: box.x + i * step, y: box.y + j * step },
        { x: box.x + (i + 1) * step, y: box.y + j * step },
        { x: box.x + (i + 1) * step, y: box.y + (j + 1) * step },
        { x: box.x + i * step, y: box.y + (j + 1) * step },
      ]
      // Edge keys: top, right, bottom, left.
      const ek = [i0 * 2, (i0 + 1) * 2 + 1, (i0 + nx) * 2, i0 * 2 + 1]
      for (let k = lo; k <= hi; k++) {
        const cross: number[] = []
        for (let e = 0; e < 4; e++) {
          const a = v[e]
          const b = v[(e + 1) % 4]
          if ((a < k) !== (b < k)) cross.push(edgePoint(k, ek[e], a, b, p[e], p[(e + 1) % 4]))
        }
        let segs: number[][] = []
        if (cross.length === 2) segs = [[cross[0], cross[1]]]
        else if (cross.length === 4) {
          const centre = (v[0] + v[1] + v[2] + v[3]) / 4 < k
          segs = centre === v[0] < k ? [[cross[0], cross[3]], [cross[1], cross[2]]] : [[cross[0], cross[1]], [cross[2], cross[3]]]
        }
        if (!segs.length) continue
        let m = byLevel.get(k)
        if (!m) byLevel.set(k, (m = new Map()))
        for (const s of segs) {
          for (const id of s) {
            const l = m.get(id)
            if (l) l.push(s)
            else m.set(id, [s])
          }
        }
      }
    }
  // Chain segments into polylines.
  const out: string[] = []
  for (const m of byLevel.values()) {
    const used = new Set<number[]>()
    for (const segs of m.values())
      for (const s0 of segs) {
        if (used.has(s0)) continue
        used.add(s0)
        const line = [s0[0], s0[1]]
        for (const dir of [1, 0]) {
          for (;;) {
            const end = dir ? line[line.length - 1] : line[0]
            const next = (m.get(end) ?? []).find((s) => !used.has(s))
            if (!next) break
            used.add(next)
            const other = next[0] === end ? next[1] : next[0]
            if (dir) line.push(other)
            else line.unshift(other)
          }
        }
        if (line.length < 4) continue
        const P = line.map((id) => pts.get(id)!)
        // Smooth: quadratic curves through the midpoints.
        let d = `M ${P[0].x.toFixed(1)} ${P[0].y.toFixed(1)}`
        for (let q = 1; q < P.length - 1; q++) {
          const mx = (P[q].x + P[q + 1].x) / 2
          const my = (P[q].y + P[q + 1].y) / 2
          d += ` Q ${P[q].x.toFixed(1)} ${P[q].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`
        }
        const last = P[P.length - 1]
        out.push(`${d} L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`)
      }
  }
  return out
}

/**
 * The wind shadow behind a stalled sail: luff, leech, the flow direction and how far it runs.
 * `from` (0 luff .. 1 leech, default 0) is where the flow separates: just before a stall it
 * breaks away near the leech first and creeps forward as the sail is sheeted harder.
 */
export type WakeShape = { luff: Point; leech: Point; dir: Point; reach: number; from?: number }

/**
 * A stalled sail's wind shadow, laid over the exact flow: behind the sail the air slows right
 * down and churns (a turbulent wake) instead of flowing smoothly round it. Inside the shadow the
 * velocity blends to a slow drift downwind plus swirling (curl-noise) eddies that move with
 * time. `vel` takes the time in seconds; ψ is left as the exact flow (for the Lines view).
 */
export function withWake(field: Field, wake: WakeShape | null): Field & { velAt: (p: Point, t: number) => Point } {
  if (!wake) return { ...field, velAt: (p) => field.vel(p) }
  const { luff, leech, dir, reach, from = 0 } = wake
  const ex = leech.x - luff.x
  const ey = leech.y - luff.y
  const det = ex * dir.y - ey * dir.x
  const U = field.speed
  /** How far downstream of the sail a point is, along `dir`. */
  const along = (p: Point): number => (Math.abs(det) < 1e-6 ? 0 : (ex * (p.y - luff.y) - ey * (p.x - luff.x)) / det)
  /** 0 outside the shadow, 1 deep inside: where the air coming down `dir` would hit the sail. */
  const mask = (p: Point): number => {
    if (Math.abs(det) < 1e-6) return 0
    // p - t·dir = luff + s·(leech - luff)
    const rx = p.x - luff.x
    const ry = p.y - luff.y
    const s = (rx * dir.y - ry * dir.x) / det
    const t = (ex * ry - ey * rx) / det
    if (t <= 0 || t > reach) return 0
    const spread = 0.25 * (t / reach)
    const edge = Math.min(s - from + spread, 1 + spread - s) / 0.18
    // Right up against the sail's lee side: the separated air churns there too (the leeward telltale).
    const along = Math.min(t / 4, (reach - t) / (reach * 0.35))
    return Math.max(0, Math.min(1, edge, along))
  }
  const velAt = (p: Point, time: number): Point => {
    const m = mask(p)
    const v = field.vel(p)
    if (m <= 0) return v
    // Curl noise from a few drifting waves: swirls that turn over and drift downwind.
    const k1 = 0.07
    const k2 = 0.045
    const w = time * 1.6
    const dpdx = k1 * Math.cos(k1 * p.x + w) * Math.sin(k1 * p.y - 0.7 * w) + k2 * Math.cos(k2 * p.x - w * 0.6 + 1.3) * Math.cos(k2 * p.y + w * 0.9)
    const dpdy = k1 * Math.sin(k1 * p.x + w) * Math.cos(k1 * p.y - 0.7 * w) - k2 * Math.sin(k2 * p.x - w * 0.6 + 1.3) * Math.sin(k2 * p.y + w * 0.9)
    const amp = 0.45 * U / Math.max(k1, k2)
    // Separated air: right against the sail's lee side it recirculates, creeping back toward the
    // luff (so a stalled leeward telltale lifts and flicks forward, unsteadily); further back, a
    // slow drift with bigger swirls.
    const t = along(p)
    const near = Math.min(1, t / 30)
    const swirl = amp * (0.5 + 0.5 * near)
    const turb = { x: dpdy * swirl, y: -dpdx * swirl }
    const drift = (-0.5 + 0.7 * near) * U
    const slow = { x: dir.x * drift + turb.x, y: dir.y * drift + turb.y }
    return { x: v.x * (1 - m) + slow.x * m, y: v.y * (1 - m) + slow.y * m }
  }
  return { ...field, velAt }
}
