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
