import type { Point } from './model'

export type Tack = 'Port tack' | 'Starboard tack' | 'Head to wind' | 'Dead run'

/** Heading within this of dead upwind or downwind has no clear tack (radians). */
export const DEAD_ZONE = (2 * Math.PI) / 180

/**
 * Tack for a boat heading along `heading` with the wind blowing from `up`.
 * Wind over the starboard (right) side is starboard tack. Screen y points down, so the
 * right of heading d is (-d.y, d.x).
 */
export function tackFor(heading: Point, up: Point): Tack {
  const l = Math.hypot(heading.x, heading.y) || 1
  const h = { x: heading.x / l, y: heading.y / l }
  const side = up.x * -h.y + up.y * h.x
  const along = up.x * h.x + up.y * h.y
  if (Math.abs(side) < Math.sin(DEAD_ZONE)) return along > 0 ? 'Head to wind' : 'Dead run'
  return side > 0 ? 'Starboard tack' : 'Port tack'
}

/** A piece of the sailed course, in sailing direction. */
export type Segment = { a: Point; b: Point }

/** The tack on the sailed segment nearest `p`, if one is within `maxDist`. */
export function tackNear(p: Point, segments: Segment[], up: Point, maxDist: number): { tack: Tack; on: Point } | null {
  let best: { d: number; seg: Segment; on: Point } | null = null
  for (const seg of segments) {
    const dx = seg.b.x - seg.a.x
    const dy = seg.b.y - seg.a.y
    const len2 = dx * dx + dy * dy
    if (len2 < 1) continue
    const t = Math.max(0, Math.min(1, ((p.x - seg.a.x) * dx + (p.y - seg.a.y) * dy) / len2))
    const on = { x: seg.a.x + dx * t, y: seg.a.y + dy * t }
    const d = Math.hypot(p.x - on.x, p.y - on.y)
    if (d <= maxDist && (!best || d < best.d)) best = { d, seg, on }
  }
  if (!best) return null
  return { tack: tackFor({ x: best.seg.b.x - best.seg.a.x, y: best.seg.b.y - best.seg.a.y }, up), on: best.on }
}
