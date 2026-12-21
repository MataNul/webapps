import type { Line, Point } from './model'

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
 * When the beat starts at the start line (`startLine`, with stops[0] its middle), the
 * first tack is the one heading into the course side, so the course never crosses
 * back over the line; otherwise (or when both tacks are equal) it starts on starboard.
 */
export function firstBeat(stops: Point[], windFrom: number, startLine: Line | null = null): Beat | null {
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
    let [first, second] = [stbd, port]
    if (startLine && i === 1) {
      // Normal of the start line pointing to the course side (towards this mark).
      const lx = startLine.boat.x - startLine.pin.x
      const ly = startLine.boat.y - startLine.pin.y
      let n = { x: -ly, y: lx }
      if (n.x * d.x + n.y * d.y < 0) n = { x: ly, y: -lx }
      const into = (v: Point) => v.x * n.x + v.y * n.y
      if (into(port) - into(stbd) > 1e-3 * Math.hypot(lx, ly)) [first, second] = [port, stbd]
    }
    // Solve from + s*first + t*second = mark (s, t >= 0 inside the beat cone). Every
    // second board ends back on the straight line from→mark, so with a first tack into
    // the course side the zig-zag stays between the start line and the mark.
    const det = first.x * second.y - first.y * second.x
    const s = (d.x * second.y - d.y * second.x) / det
    const t = (first.x * d.y - first.y * d.x) / det
    const boards = Math.max(1, Math.min(3, Math.round(dist / 160)))
    const path: Point[] = [from]
    let p = from
    for (let b = 0; b < boards; b++) {
      p = { x: p.x + (first.x * s) / boards, y: p.y + (first.y * s) / boards }
      path.push(p)
      p = { x: p.x + (second.x * t) / boards, y: p.y + (second.y * t) / boards }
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
