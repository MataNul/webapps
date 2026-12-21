import type { Point } from './model'

/** Close-hauled angle to the true wind (degrees). */
export const TACK_ANGLE = 45

const rad = (deg: number) => (deg * Math.PI) / 180

/** Unit vector pointing into the wind (towards where it comes from). 0° = from north (up). */
export const upwindVector = (windFrom: number): Point => ({ x: Math.sin(rad(windFrom)), y: -Math.cos(rad(windFrom)) })

/** Rotate on screen; positive degrees turn clockwise (y points down). */
export const rotate = (v: Point, deg: number): Point => {
  const c = Math.cos(rad(deg))
  const s = Math.sin(rad(deg))
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

export type Beat = {
  /** Laylines running downwind from the mark on both tacks. */
  laylines: [Point, Point][]
  /** Estimated zig-zag from the previous stop up to the mark. */
  path: Point[]
}

/**
 * Finds the first leg too close to the wind to sail directly (a beat) and returns
 * faint guides for it: laylines from its mark and an estimated tacking course.
 */
export function firstBeat(stops: Point[], windFrom: number): Beat | null {
  const up = upwindVector(windFrom)
  const cosTack = Math.cos(rad(TACK_ANGLE))
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1]
    const mark = stops[i]
    const d = { x: mark.x - from.x, y: mark.y - from.y }
    const dist = Math.hypot(d.x, d.y)
    if (dist < 1 || (d.x * up.x + d.y * up.y) / dist <= cosTack) continue

    // Starboard tack heads to the left of the wind, port tack to the right.
    const stbd = rotate(up, -TACK_ANGLE)
    const port = rotate(up, TACK_ANGLE)
    // Solve from + s*stbd + t*port = mark (s, t >= 0 inside the beat cone).
    const det = stbd.x * port.y - stbd.y * port.x
    const s = (d.x * port.y - d.y * port.x) / det
    const t = (stbd.x * d.y - stbd.y * d.x) / det
    const boards = Math.max(1, Math.min(3, Math.round(dist / 160)))
    const path: Point[] = [from]
    let p = from
    for (let b = 0; b < boards; b++) {
      p = { x: p.x + (stbd.x * s) / boards, y: p.y + (stbd.y * s) / boards }
      path.push(p)
      p = { x: p.x + (port.x * t) / boards, y: p.y + (port.y * t) / boards }
      path.push(p)
    }

    const down = { x: -up.x, y: -up.y }
    const length = Math.max(150, dist * 1.15)
    const laylines = [-TACK_ANGLE, TACK_ANGLE].map((a): [Point, Point] => {
      const v = rotate(down, a)
      return [mark, { x: mark.x + v.x * length, y: mark.y + v.y * length }]
    })
    return { laylines, path }
  }
  return null
}
