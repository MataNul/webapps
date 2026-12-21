import { finishOf, type Course, type Point, type Rounding } from './model'

/** Distance between a leg line and the mark it rounds (world units). */
export const LEG_OFFSET = 36

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k })
const len = (a: Point) => Math.hypot(a.x, a.y)
// Screen coordinates (y points down), viewed from above with north up.
const rightOf = (d: Point): Point => ({ x: -d.y, y: d.x })
const leftOf = (d: Point): Point => ({ x: d.y, y: -d.x })
const mod = (a: number, n: number) => ((a % n) + n) % n
const f = (n: number) => n.toFixed(1)

export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export type Arrow = Point & { angle: number }
/** A mark with its side already decided (see resolveRoundings). */
export type RouteMark = Point & { id: string; rounding: Rounding }

/**
 * The side each mark is actually rounded on. 'auto' marks follow the turn the course makes
 * there (turning left → port, right → starboard), so the route never loops around them.
 * Straight on, or with nothing before/after, auto defaults to port.
 */
export function resolveRoundings(course: Course): Record<string, Rounding> {
  const center = (l: { boat: Point; pin: Point } | null) => (l ? midpoint(l.boat, l.pin) : null)
  const start = center(course.startLine)
  const finish = center(finishOf(course))
  const { marks } = course
  const out: Record<string, Rounding> = {}
  marks.forEach((m, i) => {
    if (m.rounding !== 'auto') {
      out[m.id] = m.rounding
      return
    }
    const before = i > 0 ? marks[i - 1] : start
    const after = i < marks.length - 1 ? marks[i + 1] : finish
    if (!before || !after) {
      out[m.id] = 'port'
      return
    }
    const a = sub(m, before)
    const b = sub(after, m)
    // Screen y points down: positive cross = turning right (clockwise).
    const turn = a.x * b.y - a.y * b.x
    out[m.id] = turn > 0 ? 'starboard' : 'port'
  })
  return out
}
/** Unit vector per mark id pointing to free space for its label (away from the route). */
export type Route = { d: string; arrows: Arrow[]; labelDir: Record<string, Point> }

/**
 * Builds the sailed route: straight legs joined by arcs of radius `offset` around each
 * mark, turning in the mark's rounding direction (string rule). Each leg is the exact
 * tangent between the circles around its two marks (crossing between them when the
 * roundings differ), so legs always flow smoothly into the arcs. With a finish point the
 * route ends there; otherwise it ends with a quarter turn around the last mark.
 */
export function buildRoute(
  start: Point | null,
  marks: RouteMark[],
  finish: Point | null = null,
  offset = LEG_OFFSET,
): Route {
  const stops: Point[] = [...(start ? [start] : []), ...marks, ...(finish ? [finish] : [])]
  if (marks.length === 0 || stops.length < 2) return { d: '', arrows: [], labelDir: {} }

  // Signed offset: the path point is stop + k * rightOf(direction).
  // Port: we sail on the mark's right side (+offset); starboard: its left (-offset); start: on it.
  const k = (stop: Point) =>
    'rounding' in stop ? ((stop as RouteMark).rounding === 'port' ? offset : -offset) : 0

  // Direction of each leg's tangent line.
  const legDirs: Point[] = []
  for (let j = 0; j < stops.length - 1; j++) {
    const a = stops[j]
    const b = stops[j + 1]
    const diff = sub(b, a)
    const dist = len(diff)
    const ratio = dist < 1e-6 ? 0 : Math.max(-1, Math.min(1, (k(b) - k(a)) / dist))
    const angle = Math.atan2(diff.y, diff.x) + Math.asin(ratio)
    legDirs.push({ x: Math.cos(angle), y: Math.sin(angle) })
  }
  const onCircle = (stop: Point, dir: Point) => add(stop, mul(rightOf(dir), k(stop)))

  const markOffset = start ? 1 : 0
  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}
  let pos = start ?? onCircle(stops[0], legDirs[0])
  let d = `M ${f(pos.x)} ${f(pos.y)}`

  marks.forEach((mark, i) => {
    const s = i + markOffset
    const port = mark.rounding === 'port'
    const dIn: Point | null = s > 0 ? legDirs[s - 1] : null
    // Last mark: show a quarter turn in the rounding direction.
    const dOut: Point | null = s < legDirs.length ? legDirs[s] : dIn && (port ? leftOf(dIn) : rightOf(dIn))

    if (dIn) {
      const entry = onCircle(mark, dIn)
      d += ` L ${f(entry.x)} ${f(entry.y)}`
      arrows.push({ ...midpoint(pos, entry), angle: (Math.atan2(dIn.y, dIn.x) * 180) / Math.PI })
      pos = entry
    }

    if (dIn && dOut) {
      const exit = onCircle(mark, dOut)
      // Port rounding = anticlockwise around the mark, starboard = clockwise.
      // On screen (y down) atan2 angles grow clockwise.
      const aIn = Math.atan2(pos.y - mark.y, pos.x - mark.x)
      const aOut = Math.atan2(exit.y - mark.y, exit.x - mark.x)
      const swept = mod(port ? aIn - aOut : aOut - aIn, 2 * Math.PI)
      // Label goes opposite the middle of the rounding arc.
      const mid = port ? aIn - swept / 2 : aIn + swept / 2
      labelDir[mark.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
      if (swept > 1e-3) {
        d += ` A ${offset} ${offset} 0 ${swept > Math.PI ? 1 : 0} ${port ? 0 : 1} ${f(exit.x)} ${f(exit.y)}`
      }
      if (s >= legDirs.length) {
        arrows.push({ ...exit, angle: (Math.atan2(dOut.y, dOut.x) * 180) / Math.PI })
      }
      pos = exit
    } else if (dOut) {
      // First mark with no start line: label on the side away from the path.
      labelDir[mark.id] = mul(rightOf(dOut), port ? -1 : 1)
    }
  })

  if (finish) {
    const dir = legDirs[legDirs.length - 1]
    d += ` L ${f(finish.x)} ${f(finish.y)}`
    arrows.push({ ...midpoint(pos, finish), angle: (Math.atan2(dir.y, dir.x) * 180) / Math.PI })
  }

  return { d, arrows, labelDir }
}
