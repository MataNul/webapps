import type { Line, Point, Rounding } from './model'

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

/** Share of the final-tack distance sailed as the last stretch up the layline. */
const LAYLINE_SHARE = 0.4
/** Rough length of one tacking board in the central part of the beat (world units). */
const BOARD = 90
const MAX_BOARDS = 6

/**
 * Finds every leg too close to the wind to sail directly (a beat) and returns faint
 * guides for each: laylines from its mark and an estimated tacking course.
 *
 * The course zig-zags in short boards around the middle of the beat, then tacks onto the
 * layline for the last stretch, on the tack that suits the rounding: starboard tack for a
 * mark rounded to port (the usual windward approach), port tack for a starboard rounding.
 * From the start it begins on starboard tack, unless the start line is angled: then on the
 * tack heading into the course side, so it never crosses back over the line. After a mark
 * it begins on the tack the boat reaches first while turning round that mark.
 *
 * `roundings[i]` is the side stops[i] is rounded on (undefined for the start).
 */
export function beats(
  stops: Point[],
  windFrom: number,
  startLine: Line | null = null,
  roundings: (Rounding | undefined)[] = [],
  /** Heading as the start line is crossed: a beat from the start begins on that tack. */
  startDir: Point | null = null,
): Beat[] {
  const found: Beat[] = []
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
    const final = roundings[i] === 'starboard' ? port : stbd
    const other = final === stbd ? port : stbd

    let startTack = stbd
    const prev = stops[i - 2]
    const turn = roundings[i - 1]
    if (prev && turn) {
      // Leaving a mark: the first tack reached while turning round it (port rounding turns
      // anticlockwise on screen, starboard clockwise).
      const heading = Math.atan2(from.y - prev.y, from.x - prev.x)
      const swept = (v: Point) => {
        const delta = Math.atan2(v.y, v.x) - heading
        const s = turn === 'port' ? -delta : delta
        return ((s % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      }
      startTack = swept(port) < swept(stbd) ? port : stbd
    }
    // Signed distance onto the course side of the start line (when the beat starts there).
    let courseSide: ((q: Point) => number) | null = null
    if (startLine && i === 1) {
      // Normal of the start line pointing to the course side (towards this mark).
      const lx = startLine.boat.x - startLine.pin.x
      const ly = startLine.boat.y - startLine.pin.y
      let n = { x: -ly, y: lx }
      if (n.x * d.x + n.y * d.y < 0) n = { x: ly, y: -lx }
      const into = (v: Point) => v.x * n.x + v.y * n.y
      if (into(port) - into(stbd) > 1e-3 * Math.hypot(lx, ly)) startTack = port
      // Crossing the line heading off one side of the wind: carry on on that tack.
      if (startDir) {
        const along = (v: Point) => v.x * startDir.x + v.y * startDir.y
        if (Math.abs(along(port) - along(stbd)) > 1e-6) startTack = along(port) > along(stbd) ? port : stbd
      }
      courseSide = (q) => into({ x: q.x - from.x, y: q.y - from.y })
    }
    const solve = (a: Point, b: Point, v: Point) => {
      const det = a.x * b.y - a.y * b.x
      return [Math.max(0, (v.x * b.y - v.y * b.x) / det), Math.max(0, (a.x * v.y - a.y * v.x) / det)]
    }

    // Central boards, then the last stretch up the layline on the final tack.
    const centralThenLayline = (share: number): Point[] => {
      // Split from→mark into distance on the final tack (sF) and the other tack (sO).
      const [sF, sO] = solve(final, other, d)
      const onLayline = sF * share
      const toJ = { x: d.x - final.x * onLayline, y: d.y - final.y * onLayline }
      const restF = sF - onLayline
      // Boards before J (where we tack onto the layline) alternate, starting on
      // startTack and ending on the other tack.
      const startsOther = startTack === other
      let m = Math.round(Math.hypot(toJ.x, toJ.y) / BOARD)
      const minBoards = startsOther ? (restF > 1e-6 ? 3 : 1) : 2
      m = Math.max(minBoards, Math.min(MAX_BOARDS, m))
      if (startsOther !== (m % 2 === 1)) m += m < MAX_BOARDS ? 1 : -1
      const nOther = startsOther ? (m + 1) / 2 : m / 2
      const nFinal = m - nOther
      const pts: Point[] = [from]
      let p = from
      let tack = startTack
      for (let b = 0; b < m; b++) {
        const length = tack === final ? restF / nFinal : sO / nOther
        p = { x: p.x + tack.x * length, y: p.y + tack.y * length }
        pts.push(p)
        tack = tack === final ? other : final
      }
      pts.push(mark)
      return pts
    }

    // Simple zig-zag in pairs from the start tack; every pair ends back on the straight
    // line to the mark, so it always stays on the course side of the start line.
    const pairs = (): Point[] => {
      const second = startTack === stbd ? port : stbd
      const [s, t] = solve(startTack, second, d)
      const boards = Math.max(1, Math.min(3, Math.round(dist / 160)))
      const pts: Point[] = [from]
      let p = from
      for (let b = 0; b < boards; b++) {
        p = { x: p.x + (startTack.x * s) / boards, y: p.y + (startTack.y * s) / boards }
        pts.push(p)
        p = { x: p.x + (second.x * t) / boards, y: p.y + (second.y * t) / boards }
        pts.push(p)
      }
      return pts
    }

    const inFront = (pts: Point[]) => !courseSide || pts.every((q) => courseSide!(q) >= -1e-6)
    const path =
      [LAYLINE_SHARE, 0.3, 0.2, 0.1].map(centralThenLayline).find(inFront) ?? pairs()

    const down = { x: -up.x, y: -up.y }
    const length = Math.max(75, dist * 0.575)
    const laylines = [-TACK_ANGLE, TACK_ANGLE].map((a): [Point, Point] => {
      const v = rotate(down, a)
      return [mark, { x: mark.x + v.x * length, y: mark.y + v.y * length }]
    })
    found.push({ laylines, path })
  }
  return found
}
