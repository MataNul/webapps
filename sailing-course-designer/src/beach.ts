import type { Course, Line, Point } from './model'

/**
 * The beach runs along the bottom of the screen; we look out to sea from it, so the top of
 * the screen faces south (like Brighton). y of the waterline in world units.
 */
export const SHORE_Y = 315
/** Share of the view's height taken by the beach. */
export const BEACH_SHARE = 0.15
/** With the beach on, at least this much height is always in view (world units). */
export const BEACH_VIEW_HEIGHT = 900
/** The pavilion sits this far up the beach from the waterline. */
export const PAVILION_INLAND = 16
/** Compass bearing of the top of the screen: south when looking out to sea from the beach. */
export const screenNorthOffset = (c: Pick<Course, 'beach'>) => (c.beach ? 180 : 0)

export function pavilionPoint(c: Course): Point | null {
  return c.beach ? { x: c.pavilionAt, y: SHORE_Y + PAVILION_INLAND } : null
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
