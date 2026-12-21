import { WORLD_MIN } from './constants'
import type { BeachSide, Course, Line, Point } from './model'

/** Distance from the centre of the view to the waterline: on a phone, the beach takes ~15% of the view. */
export const SHORE = WORLD_MIN * 0.35
/** The pavilion sits this far up the beach from the waterline. */
export const PAVILION_INLAND = 16

/** Unit vector from the water towards the beach, and the direction along the shore. */
export function beachFrame(side: Exclude<BeachSide, 'off'>): { n: Point; t: Point } {
  const n = { north: { x: 0, y: -1 }, east: { x: 1, y: 0 }, south: { x: 0, y: 1 }, west: { x: -1, y: 0 } }[side]
  return { n, t: { x: -n.y, y: n.x } }
}

export function pavilionPoint(c: Course): Point | null {
  if (c.beach === 'off') return null
  const { n, t } = beachFrame(c.beach)
  const d = SHORE + PAVILION_INLAND
  return { x: n.x * d + t.x * c.pavilionAt, y: n.y * d + t.y * c.pavilionAt }
}

/** Keep pavilion-ended lines attached to the pavilion (or release them when the beach is off). */
export function syncPavilion(c: Course): Course {
  const at = pavilionPoint(c)
  const fix = (l: Line | null): Line | null => {
    if (!l?.pavilion) return l
    return at ? { ...l, boat: at } : { boat: l.boat, pin: l.pin }
  }
  return { ...c, startLine: fix(c.startLine), finishLine: fix(c.finishLine) }
}
