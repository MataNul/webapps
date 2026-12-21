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

/** Id used for the pin end when it acts as a mark. */
export const PIN_ID = 'pin'

/**
 * With a single mark and the start line also the finish, the course is sailed in laps
 * round the pin end: start, mark, round the pin, back to the mark... The final lap
 * finishes while rounding the pin. The pin is rounded with the leg down from the mark
 * passing outside the line's end, so the way back up crosses the line.
 */
export function lapPin(course: Course): RouteMark | null {
  const line = course.startLine
  if (!line || course.separateFinish || course.marks.length !== 1) return null
  const m = course.marks[0]
  const a = sub(line.pin, m)
  const outside = sub(line.pin, line.boat)
  const r = rightOf(a)
  return { ...line.pin, id: PIN_ID, rounding: r.x * outside.x + r.y * outside.y > 0 ? 'port' : 'starboard' }
}

/**
 * The side each mark is actually rounded on. 'auto' marks follow the turn the course makes
 * there (turning left → port, right → starboard), so the route never loops around them.
 * Straight on, or with nothing before/after, auto defaults to port.
 */
export function resolveRoundings(course: Course): Record<string, Rounding> {
  const center = (l: { boat: Point; pin: Point } | null) => (l ? midpoint(l.boat, l.pin) : null)
  const start = center(course.startLine)
  const pin = lapPin(course)
  const finish = pin ?? center(finishOf(course))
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
  if (pin) out[PIN_ID] = pin.rounding
  return out
}
/** Unit vector per mark id pointing to free space for its label (away from the route). */
export type Route = {
  d: string
  arrows: Arrow[]
  labelDir: Record<string, Point>
  /** The beginning of the route (run-in, start curve, start of the first leg), drawn fading in. */
  lead: { d: string; from: Point; to: Point } | null
}

/** Share of the first leg's length that is still fading in after the start curve. */
const LEAD_SHARE = 0.12

/** Where and which way the route crosses a start or finish line (dir is a unit vector). */
export type Crossing = { at: Point; dir: Point }

/** Length of the straight run-in before the start line and run-out after the finish line. */
export const LINE_RUN = 24

/**
 * The crossing at the middle of a line, square to it. `side` picks the direction:
 * 'towards' points at `ref` (start: towards the first mark), 'away' points away from
 * it (finish: away from the last mark).
 */
export function crossing(line: { boat: Point; pin: Point }, ref: Point, side: 'towards' | 'away'): Crossing {
  const at = midpoint(line.boat, line.pin)
  const along = sub(line.boat, line.pin)
  const l = len(along) || 1
  let dir = { x: -along.y / l, y: along.x / l }
  const toRef = sub(ref, at)
  const dot = dir.x * toRef.x + dir.y * toRef.y
  if ((side === 'towards' && dot < 0) || (side === 'away' && dot > 0)) dir = mul(dir, -1)
  return { at, dir }
}

/** A turning circle: the path point for direction `dir` is c + k * rightOf(dir). */
type Stop = { c: Point; k: number }

const angleOf = (v: Point) => (Math.atan2(v.y, v.x) * 180) / Math.PI

/**
 * Builds the sailed route: straight legs joined by arcs of radius `offset`. Each mark is
 * rounded in its direction (string rule). The start line is crossed square-on and the
 * route curves away towards the first mark; the finish is approached on a curve that
 * crosses the line square-on. Every leg is the exact tangent between neighbouring
 * turning circles, so legs flow smoothly into every curve. Without a finish the route
 * ends with a quarter turn around the last mark, or, given `lapTo`, rounds the last mark
 * and heads off a little way towards `lapTo` (the next lap).
 */
export function buildRoute(
  start: Crossing | null,
  marks: RouteMark[],
  finish: Crossing | null = null,
  offset = LEG_OFFSET,
  lapTo: Point | null = null,
): Route {
  if (marks.length === 0) return { d: '', arrows: [], labelDir: {}, lead: null }
  if (!start && !finish && marks.length < 2) return { d: '', arrows: [], labelDir: {}, lead: null }

  // Direction of the tangent leg from circle a to circle b.
  const legDir = (a: Stop, b: Stop): Point => {
    const diff = sub(b.c, a.c)
    const dist = len(diff)
    const ratio = dist < 1e-6 ? 0 : Math.max(-1, Math.min(1, (b.k - a.k) / dist))
    const angle = Math.atan2(diff.y, diff.x) + Math.asin(ratio)
    return { x: Math.cos(angle), y: Math.sin(angle) }
  }
  const onCircle = (stop: Stop, dir: Point) => add(stop.c, mul(rightOf(dir), stop.k))
  /** Angle travelled around a stop from p to q (anticlockwise for k > 0). */
  const sweptAround = (stop: Stop, p: Point, q: Point) => {
    const a1 = Math.atan2(p.y - stop.c.y, p.x - stop.c.x)
    const a2 = Math.atan2(q.y - stop.c.y, q.x - stop.c.x)
    return mod(stop.k > 0 ? a1 - a2 : a2 - a1, 2 * Math.PI)
  }
  // The two turning circles tangent to a line crossing (left turn: +k, right turn: -k).
  const lineStops = (cr: Crossing): Stop[] => [
    { c: add(cr.at, mul(leftOf(cr.dir), offset)), k: offset },
    { c: add(cr.at, mul(rightOf(cr.dir), offset)), k: -offset },
  ]
  const markStop = (m: RouteMark): Stop => ({ c: m, k: m.rounding === 'port' ? offset : -offset })
  const first = markStop(marks[0])
  const last = markStop(marks[marks.length - 1])
  // Curve the way that needs the least turning to join the first / last leg.
  const pick = (options: Stop[], swept: (s: Stop) => number) =>
    options.reduce((best, o) => (swept(o) < swept(best) ? o : best))
  const startStop = start
    ? pick(lineStops(start), (o) => sweptAround(o, start.at, onCircle(o, legDir(o, first))))
    : null
  const finishStop = finish
    ? pick(lineStops(finish), (o) => sweptAround(o, onCircle(o, legDir(last, o)), finish.at))
    : null

  const stops: Stop[] = [...(startStop ? [startStop] : []), ...marks.map(markStop), ...(finishStop ? [finishStop] : [])]
  const legDirs: Point[] = stops.slice(1).map((b, j) => legDir(stops[j], b))

  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}
  let d = ''
  let pos: Point
  let lead: Route['lead'] = null

  /** Arc around a stop from `pos` to `to`: anticlockwise for k > 0, clockwise for k < 0. */
  const arcTo = (stop: Stop, to: Point) => {
    if (stop.k === 0) return 0
    const aFrom = Math.atan2(pos.y - stop.c.y, pos.x - stop.c.x)
    const aTo = Math.atan2(to.y - stop.c.y, to.x - stop.c.x)
    const anticlockwise = stop.k > 0
    const swept = mod(anticlockwise ? aFrom - aTo : aTo - aFrom, 2 * Math.PI)
    if (swept > 1e-3) {
      d += ` A ${offset} ${offset} 0 ${swept > Math.PI ? 1 : 0} ${anticlockwise ? 0 : 1} ${f(to.x)} ${f(to.y)}`
    }
    pos = to
    return anticlockwise ? aFrom - swept / 2 : aFrom + swept / 2
  }

  if (start && startStop) {
    const from = add(start.at, mul(start.dir, -LINE_RUN))
    d = `M ${f(from.x)} ${f(from.y)} L ${f(start.at.x)} ${f(start.at.y)}`
    pos = start.at
    arcTo(startStop, onCircle(startStop, legDirs[0]))
    // Fade in up to a little way along the first leg; the rest is drawn solid from there.
    const legLength = len(sub(onCircle(stops[1], legDirs[0]), pos))
    const to = add(pos, mul(legDirs[0], legLength * LEAD_SHARE))
    lead = { d: `${d} L ${f(to.x)} ${f(to.y)}`, from, to }
    d = `M ${f(to.x)} ${f(to.y)}`
    pos = to
  } else {
    pos = onCircle(stops[0], legDirs[0])
    d = `M ${f(pos.x)} ${f(pos.y)}`
  }

  // Laps: after the last mark the route curves back into the first leg at this point.
  const LAP_JOIN = 0.4
  const lapJoin =
    lapTo && startStop && !finish
      ? add(onCircle(stops[0], legDirs[0]), mul(sub(onCircle(stops[1], legDirs[0]), onCircle(stops[0], legDirs[0])), LAP_JOIN))
      : null

  const markOffset = startStop ? 1 : 0
  marks.forEach((mark, i) => {
    const s = i + markOffset
    const stop = stops[s]
    const port = mark.rounding === 'port'
    const dIn: Point | null = s > 0 ? legDirs[s - 1] : null
    // Last mark without a finish: towards the next lap, or a quarter turn in the rounding direction.
    const dOut: Point | null =
      s < legDirs.length
        ? legDirs[s]
        : lapTo
          ? legDir(stop, { c: lapJoin ?? lapTo, k: 0 })
          : dIn && (port ? leftOf(dIn) : rightOf(dIn))

    if (dIn) {
      const entry = onCircle(stop, dIn)
      d += ` L ${f(entry.x)} ${f(entry.y)}`
      arrows.push({ ...midpoint(pos, entry), angle: angleOf(dIn) })
      pos = entry
    }

    if (dIn && dOut) {
      // Label goes opposite the middle of the rounding arc.
      const mid = arcTo(stop, onCircle(stop, dOut))
      labelDir[mark.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
      if (s >= legDirs.length) {
        if (lapJoin) {
          // The next lap curves smoothly into the first leg: one line on up to the mark.
          const k = len(sub(lapJoin, pos)) / 2.5
          const c1 = add(pos, mul(dOut, k))
          const c2 = sub(lapJoin, mul(legDirs[0], k))
          d += ` C ${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(lapJoin.x)} ${f(lapJoin.y)}`
          pos = lapJoin
        } else {
          if (lapTo) {
            // A short way up the next lap's leg, ending in an arrow.
            const tail = add(pos, mul(dOut, Math.min(70, len(sub(lapTo, pos)) / 3)))
            d += ` L ${f(tail.x)} ${f(tail.y)}`
            pos = tail
          }
          arrows.push({ ...pos, angle: angleOf(dOut) })
        }
      }
    } else if (dOut) {
      // First mark with no start line: label on the side away from the path.
      labelDir[mark.id] = mul(rightOf(dOut), port ? -1 : 1)
    }
  })

  if (finish && finishStop) {
    const dIn = legDirs[legDirs.length - 1]
    const entry = onCircle(finishStop, dIn)
    d += ` L ${f(entry.x)} ${f(entry.y)}`
    arrows.push({ ...midpoint(pos, entry), angle: angleOf(dIn) })
    pos = entry
    arcTo(finishStop, finish.at)
    const out = add(finish.at, mul(finish.dir, LINE_RUN))
    d += ` L ${f(out.x)} ${f(out.y)}`
    arrows.push({ ...out, angle: angleOf(finish.dir) })
  }

  return { d, arrows, labelDir, lead }
}
