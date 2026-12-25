/** Sail geometry in boat units (bow up, starboard +x), shared by the drawing and the flow. */
export type Point = { x: number; y: number }

export const MAST: Point = { x: 0, y: -48 }
export const BOOM = 120

/**
 * Mast, belly control point and boom end of the sail for a boom angle and draft. `side` is the
 * side the sail fills to (+1 starboard): the boom's side, which matters with the boom on the
 * centreline; it defaults to the side the boom is angled to.
 */
export function sailShape(boom: number, draft: number, side = boom >= 0 ? 1 : -1) {
  const a = (boom * Math.PI) / 180
  const u = { x: Math.sin(a), y: Math.cos(a) }
  const end = { x: MAST.x + u.x * BOOM, y: MAST.y + u.y * BOOM }
  // Leeward normal of the boom: the sail bellies out on the side the boom is on.
  const n = { x: side * u.y, y: -side * u.x }
  const mid = { x: (MAST.x + end.x) / 2, y: (MAST.y + end.y) / 2 }
  const ctrl = { x: mid.x + n.x * 2 * draft, y: mid.y + n.y * 2 * draft }
  return { mast: MAST, ctrl, end, leeward: n }
}

/** `count + 1` points along the sail from luff (mast) to leech, in world coordinates. */
export function sailPoints(boom: number, draft: number, heading: number, count: number, side?: number): Point[] {
  const { mast, ctrl, end } = sailShape(boom, draft, side)
  const t = (heading * Math.PI) / 180
  const c = Math.cos(t)
  const s = Math.sin(t)
  return Array.from({ length: count + 1 }, (_, i) => {
    const k = i / count
    const x = (1 - k) ** 2 * mast.x + 2 * (1 - k) * k * ctrl.x + k * k * end.x
    const y = (1 - k) ** 2 * mast.y + 2 * (1 - k) * k * ctrl.y + k * k * end.y
    return { x: x * c - y * s, y: x * s + y * c }
  })
}

/**
 * The drawn sail (boat units, `count + 1` points luff to leech): the steady curve, plus, when it
 * luffs, a wave running from luff to leech. `flutter` 0..1 is how much it luffs, `phase` the
 * time (seconds). The wave is strongest mid-sail and dies away at the mast and the boom end.
 */
export function sailCurve(boom: number, draft: number, side: number, flutter = 0, phase = 0, count = 28): Point[] {
  const { mast, ctrl, end } = sailShape(boom, draft, side)
  const a = (boom * Math.PI) / 180
  // Normal to the boom (either way: the wave crosses from side to side).
  const n = { x: Math.cos(a), y: -Math.sin(a) }
  return Array.from({ length: count + 1 }, (_, i) => {
    const k = i / count
    const x = (1 - k) ** 2 * mast.x + 2 * (1 - k) * k * ctrl.x + k * k * end.x
    const y = (1 - k) ** 2 * mast.y + 2 * (1 - k) * k * ctrl.y + k * k * end.y
    if (flutter <= 0) return { x, y }
    const envelope = Math.sin(Math.PI * k) ** 0.8
    // Two waves travelling aft, a long one and a quicker ripple, for a cloth-like flap.
    const wave = Math.sin(2 * Math.PI * (1.3 * k - 2.6 * phase)) + 0.35 * Math.sin(2 * Math.PI * (3.1 * k - 5.3 * phase) + 1.1)
    const off = flutter * 5.5 * envelope * wave
    return { x: x + n.x * off, y: y + n.y * off }
  })
}
