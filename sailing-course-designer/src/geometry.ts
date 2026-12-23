import { finishOf, gateEnds, type Course, type Line, type Point, type Rounding } from './model'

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

/**
 * Where the course crosses a start or finish line: the middle of the line, or, when the line
 * runs from the beach pavilion, the rounding distance in from the pin (as if rounding it).
 */
export function lineCrossingPoint(line: { boat: Point; pin: Point; pavilion?: boolean }): Point {
  if (!line.pavilion) return midpoint(line.boat, line.pin)
  const v = sub(line.boat, line.pin)
  const l = len(v) || 1
  return add(line.pin, mul(v, Math.min(LEG_OFFSET, l / 2) / l))
}

export type Arrow = Point & { angle: number }
/** A mark with its side already decided (see resolveRoundings). */
/** One gate mark the route can round: where it is, which way, and how tightly. */
export type GateSide = Point & { rounding: Rounding; radius: number }

/**
 * `radius`: turning circle (default the usual offset). A gate also has `via`, its middle: the
 * route sails in through it, then curves off (radius `viaRadius`) towards the gate mark. A gate
 * left to the sailor's choice has `fork`: both gate marks, rounded either way. The route then
 * shows both roundings and carries on from between them.
 */
export type RouteMark = Point & {
  id: string
  rounding: Rounding
  radius?: number
  via?: Point
  viaRadius?: number
  fork?: [GateSide, GateSide]
}

/**
 * Route items. A gate is two: its middle (`via`), then its mark; or, for a fork, its middle
 * (`in`, a point) and the point it carries on from (`out`), between the two roundings.
 */
type Item = { m: RouteMark; i: number; kind: 'mark' | 'via' | 'in' | 'out' }
const itemsOf = (marks: RouteMark[]): Item[] =>
  marks.flatMap((m, i): Item[] =>
    m.fork
      ? [{ m, i, kind: 'in' }, { m, i, kind: 'out' }]
      : [...(m.via ? [{ m, i, kind: 'via' as const }] : []), { m, i, kind: 'mark' }],
  )

/** The turning circle a gate's route curves off on: through the gate's middle, heading dIn. */
const viaStop = (m: { via?: Point; viaRadius?: number; rounding: Rounding }, dIn: Point): { c: Point; k: number } => {
  const r = m.viaRadius ?? LEG_OFFSET
  const port = m.rounding === 'port'
  return { c: add(m.via!, mul(port ? leftOf(dIn) : rightOf(dIn), r)), k: port ? r : -r }
}

/** Direction of the tangent leg from turning circle a to b (k: signed radius, 0 for a point). */
const tangentDir = (a: { c: Point; k: number }, b: { c: Point; k: number }): Point => {
  const diff = sub(b.c, a.c)
  const dist = len(diff)
  const ratio = dist < 1e-6 ? 0 : Math.max(-1, Math.min(1, (b.k - a.k) / dist))
  const angle = Math.atan2(diff.y, diff.x) + Math.asin(ratio)
  return { x: Math.cos(angle), y: Math.sin(angle) }
}
const circlePoint = (stop: { c: Point; k: number }, dir: Point) => add(stop.c, mul(rightOf(dir), stop.k))
/** SVG arc round a stop from p to q, in its turning direction. */
const arcCmd = (stop: { c: Point; k: number }, p: Point, q: Point) => {
  const a1 = Math.atan2(p.y - stop.c.y, p.x - stop.c.x)
  const a2 = Math.atan2(q.y - stop.c.y, q.x - stop.c.x)
  const anticlockwise = stop.k > 0
  const swept = mod(anticlockwise ? a1 - a2 : a2 - a1, 2 * Math.PI)
  const r = Math.abs(stop.k)
  return swept > 1e-3 ? ` A ${r} ${r} 0 ${swept > Math.PI ? 1 : 0} ${anticlockwise ? 0 : 1} ${f(q.x)} ${f(q.y)}` : ''
}

/**
 * 45° mode: how a leg from turning circle A to B is sailed. Straight legs run only at 0°, 45°
 * or 90° on screen (any multiple of 45°): when the direct tangent is not one of those, the leg
 * becomes two such pieces (the two directions either side of it) joined by a rounded bend
 * (`elbow`, a turning circle no wider than `r`). `out` leaves A, `in` arrives at B.
 */
type Join = { out: Point; in: Point; elbow: { c: Point; k: number } | null }
const EIGHTH = Math.PI / 4
const straightJoin = (dir: Point): Join => ({ out: dir, in: dir, elbow: null })
function octJoin(a: { c: Point; k: number }, b: { c: Point; k: number }, r: number): Join {
  const dir = tangentDir(a, b)
  const phi = Math.atan2(dir.y, dir.x)
  const steps = phi / EIGHTH
  if (Math.abs(steps - Math.round(steps)) < 1e-4) return straightJoin(dir)
  const lo = Math.floor(steps) * EIGHTH
  const dirs = [lo, lo + EIGHTH].map((t) => ({ x: Math.cos(t), y: Math.sin(t) }))
  let best: { d1: Point; d2: Point; t: number; p1: Point; m: number } | null = null
  for (const [d1, d2] of [
    [dirs[0], dirs[1]],
    [dirs[1], dirs[0]],
  ]) {
    // Leave A along d1 and arrive at B along d2: the two lines meet at the corner.
    const p1 = circlePoint(a, d1)
    const w = sub(circlePoint(b, d2), p1)
    const det = d1.x * d2.y - d1.y * d2.x
    const t = (w.x * d2.y - w.y * d2.x) / det
    const u = (d1.x * w.y - d1.y * w.x) / det
    if (t <= 0 || u <= 0) continue
    // Prefer the split whose shorter piece is longest (the most even bend).
    if (!best || Math.min(t, u) > best.m) best = { d1, d2, t, p1, m: Math.min(t, u) }
  }
  if (!best) return straightJoin(dir)
  const { d1, d2 } = best
  const corner = add(best.p1, mul(d1, best.t))
  const tanHalf = Math.tan(EIGHTH / 2)
  const re = Math.min(r, best.m / tanHalf)
  if (re < 1) return { out: d1, in: d2, elbow: { c: corner, k: 0 } }
  const back = re * tanHalf
  // Screen y points down: a negative cross product turns left (anticlockwise, k > 0).
  const k = d1.x * d2.y - d1.y * d2.x < 0 ? re : -re
  return { out: d1, in: d2, elbow: { c: sub(sub(corner, mul(d1, back)), mul(rightOf(d1), k)), k } }
}

/** How far each rounding of a forked gate runs on, and the gap before the route carries on. */
const FORK_TAIL = 14
const FORK_GAP = 14

/** Where a forked gate's route carries on from: between the two roundings, a little beyond. */
const forkOut = (m: RouteMark, next: { c: Point; k: number }): Point => {
  const exits = m.fork!.map((g) => {
    const ms = { c: g, k: g.rounding === 'port' ? g.radius : -g.radius }
    const dOut = tangentDir(ms, next)
    return { at: circlePoint(ms, dOut), dOut }
  })
  const dir = add(exits[0].dOut, exits[1].dOut)
  const l = len(dir) || 1
  return add(midpoint(exits[0].at, exits[1].at), mul(dir, (FORK_TAIL + FORK_GAP) / l))
}

/** A forked gate's two roundings: from its middle, round each gate mark, a short way out towards `next`. */
const forkPaths = (m: RouteMark, dIn: Point, next: { c: Point; k: number }): { d: string; arrow: Arrow }[] =>
  m.fork!.map((g) => {
    const vs = viaStop({ via: m.via, viaRadius: m.viaRadius, rounding: g.rounding }, dIn)
    const ms = { c: g, k: g.rounding === 'port' ? g.radius : -g.radius }
    const d1 = tangentDir(vs, ms)
    const dOut = tangentDir(ms, next)
    const a = circlePoint(vs, d1)
    const b = circlePoint(ms, d1)
    const e = circlePoint(ms, dOut)
    const tail = add(e, mul(dOut, FORK_TAIL))
    const v = m.via!
    return {
      d: `M ${f(v.x)} ${f(v.y)}${arcCmd(vs, v, a)} L ${f(b.x)} ${f(b.y)}${arcCmd(ms, b, e)} L ${f(tail.x)} ${f(tail.y)}`,
      arrow: { ...tail, angle: angleOf(dOut) },
    }
  })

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
  const auto: Rounding = r.x * outside.x + r.y * outside.y > 0 ? 'port' : 'starboard'
  return { ...line.pin, id: PIN_ID, rounding: course.pinRounding && course.pinRounding !== 'auto' ? course.pinRounding : auto }
}

/**
 * The side each mark is actually rounded on. 'auto' marks follow the turn the course makes
 * there (turning left → port, right → starboard), so the route never loops around them.
 * Straight on, or with nothing before/after, auto defaults to port.
 */
export function resolveRoundings(course: Course): Record<string, Rounding> {
  const center = (l: { boat: Point; pin: Point; pavilion?: boolean } | null) => (l ? lineCrossingPoint(l) : null)
  const start = center(course.startLine)
  const pin = lapPin(course)
  // Heading for the finish: its line, or the line end it goes round.
  const finish = pin ?? finishCrossing(course)?.around ?? center(finishOf(course))
  const { marks } = course
  const out: Record<string, Rounding> = {}
  marks.forEach((m, i) => {
    if (m.rounding !== 'auto') {
      out[m.id] = m.rounding
      return
    }
    const loop = closedLoop(course)
    const n = marks.length
    const before = i > 0 ? marks[i - 1] : loop ? marks[n - 1] : start
    const after = i < n - 1 ? marks[i + 1] : loop ? marks[0] : finish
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
  /** Straight legs as drawn; `index` is where a mark placed on that leg goes in the mark order. */
  legs: Leg[]
  /** Turns onto the start and the finish crossings: circle centre `c`, signed radius `k`
   * (k > 0 anticlockwise on screen, like a port rounding), heading `from` → `to`. */
  lineTurns?: LineTurn[]
  /** Gates left to the sailor's choice: each gate mark's rounding, drawn beside the route. */
  forks?: { d: string; arrow: Arrow }[]
}

export type LineTurn = { kind: 'start' | 'finish'; c: Point; k: number; from: Point; to: Point }

/**
 * `gap`: not drawn (a gate's two roundings, before the route carries on from between them).
 * `inner`: the short way from a gate's middle to its mark, part of the gate rather than a leg.
 */
export type Leg = { a: Point; b: Point; index: number; gap?: boolean; inner?: boolean }

/** The leg nearest to p within `reach`, if any. */
export function legAt(legs: Leg[], p: Point, reach: number): Leg | null {
  let best: Leg | null = null
  let bestDist = reach
  for (const leg of legs) {
    const ab = sub(leg.b, leg.a)
    const l2 = ab.x * ab.x + ab.y * ab.y
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - leg.a.x) * ab.x + (p.y - leg.a.y) * ab.y) / l2)) : 0
    const dist = len(sub(p, add(leg.a, mul(ab, t))))
    if (dist <= bestDist) {
      best = leg
      bestDist = dist
    }
  }
  return best
}

/** Share of the first leg's length that is still fading in after the start curve. */
const LEAD_SHARE = 0.12

/** Where and which way the route crosses a start or finish line (dir is a unit vector). */
/** `around`: the route turns round this point (a line end) onto the crossing, outside the line. */
export type Crossing = { at: Point; dir: Point; around?: Point }

/** Length of the straight run-in before the start line and run-out after the finish line. */
export const LINE_RUN = 24

/**
 * The crossing at the middle of a line, square to it. `side` picks the direction:
 * 'towards' points at `ref` (start: towards the first mark), 'away' points away from
 * it (finish: away from the last mark).
 */
export function crossing(
  line: { boat: Point; pin: Point; pavilion?: boolean },
  ref: Point,
  side: 'towards' | 'away',
): Crossing {
  const at = lineCrossingPoint(line)
  const along = sub(line.boat, line.pin)
  const l = len(along) || 1
  let dir = { x: -along.y / l, y: along.x / l }
  const toRef = sub(ref, at)
  const dot = dir.x * toRef.x + dir.y * toRef.y
  if ((side === 'towards' && dot < 0) || (side === 'away' && dot > 0)) dir = mul(dir, -1)
  return { at, dir }
}

/** First marks within this of lying along the start line (cos 75°) have no clear side to start towards. */
const ALONG_LINE = Math.cos((75 * Math.PI) / 180)

/**
 * Where and which way the start line is crossed. Auto: towards the first mark, so the start
 * flows straight onto the first leg (on a beat that is the upwind crossing); when the first
 * mark lies almost along the line, keeping the pin to port. Port / Stbd force the side the pin
 * is kept on. Courses that lap round the pin keep crossing towards their mark.
 */
export function startCrossing(course: Course): Crossing | null {
  const line = course.startLine
  if (!line || course.marks.length === 0) return null
  const c = crossing(line, course.marks[0], 'towards')
  if (lapPin(course)) return c
  const flip = { at: c.at, dir: mul(c.dir, -1) }
  let side = course.startSide ?? 'auto'
  if (side === 'auto') {
    const toMark = sub(course.marks[0], c.at)
    const towards = (c.dir.x * toMark.x + c.dir.y * toMark.y) / (len(toMark) || 1)
    if (towards >= ALONG_LINE) return c
    side = 'port'
  }
  const pinRel = sub(line.pin, c.at)
  const left = { x: c.dir.y, y: -c.dir.x }
  const pinToPort = left.x * pinRel.x + left.y * pinRel.y > 0
  return pinToPort === (side === 'port') ? c : flip
}

/**
 * Where and which way the finish is crossed. A combined start/finish line is finished in the
 * same direction it was started: if the last mark lies beyond the line, the course goes
 * round outside the pin end and crosses the line next to it.
 */
export function finishCrossing(course: Course): Crossing | null {
  const line = finishOf(course)
  const { marks } = course
  if (!line || !marks.length || lapPin(course)) return null
  const last = marks[marks.length - 1]
  const start = course.separateFinish ? null : startCrossing(course)
  if (!start) return crossing(line, last, 'away')
  const rel = sub(last, start.at)
  if (rel.x * start.dir.x + rel.y * start.dir.y <= 0) return start
  const along = sub(line.boat, line.pin)
  const at = add(line.pin, mul(along, LEG_OFFSET / (len(along) || 1)))
  return { at, dir: start.dir, around: line.pin }
}

/**
 * The start and finish crossings as sailed. With straight legs, each slides along its line
 * (keeping clear of the ends) to where the boat can sail square-on straight to the first mark,
 * or straight from the last, with no curve at the line.
 */
export function courseCrossings(course: Course): { start: Crossing | null; finish: Crossing | null } {
  const start = startCrossing(course)
  const finish = finishCrossing(course)
  if (!course.straightLegs || lapPin(course)) return { start, finish }
  const marks = routeMarksOf(course)
  const slide = (cr: Crossing | null, line: Line | null, m: RouteMark | undefined, ahead: 1 | -1): Crossing | null => {
    if (!cr || !line || !m || cr.around) return cr
    const r = m.radius ?? LEG_OFFSET
    // Where the path passes the mark heading cr.dir (a gate: through its middle).
    const p0 = m.via ?? add(m, mul(rightOf(cr.dir), m.rounding === 'port' ? r : -r))
    const u = sub(line.boat, line.pin)
    const l2 = u.x * u.x + u.y * u.y
    if (l2 < 1) return cr
    const margin = Math.min(0.45, LINE_END_CLEAR / Math.sqrt(l2))
    const t = Math.max(margin, Math.min(1 - margin, ((p0.x - line.pin.x) * u.x + (p0.y - line.pin.y) * u.y) / l2))
    const at = add(line.pin, mul(u, t))
    // Only when the mark is still on the right side of the line (ahead of the start, behind the finish).
    const rel = sub(m, at)
    return (rel.x * cr.dir.x + rel.y * cr.dir.y) * ahead > 0 ? { ...cr, at } : cr
  }
  return {
    start: slide(start, course.startLine, marks[0], 1),
    finish: slide(finish, finishOf(course), marks[marks.length - 1], -1),
  }
}

/** Straight legs keep the crossing at least this far from either end of a line. */
const LINE_END_CLEAR = 14

/** The pin end can be selected: to set its rounding when lapping, else the start side. */
/** No start and no finish line: the course is a closed loop round all the marks. */
export const closedLoop = (course: Course) => !course.startLine && !finishOf(course) && course.marks.length >= 2

export const pinSelectable = (course: Course) => !!course.startLine && course.marks.length > 0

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
  /** 45° mode: legs only at multiples of 45° on screen (see octJoin). */
  octilinear = false,
): Route {
  if (marks.length === 0) return { d: '', arrows: [], labelDir: {}, lead: null, legs: [] }
  if (!start && !finish && marks.length < 2) return { d: '', arrows: [], labelDir: {}, lead: null, legs: [] }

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
  const markStop = (m: RouteMark): Stop => {
    const r = m.radius ?? offset
    return { c: m, k: m.rounding === 'port' ? r : -r }
  }
  const first = markStop(marks[0])
  const last = markStop(marks[marks.length - 1])
  // Curve the way that needs the least turning to join the first / last leg.
  const pick = (options: Stop[], swept: (s: Stop) => number) =>
    options.reduce((best, o) => (swept(o) < swept(best) ? o : best))
  const startStop = start
    ? pick(lineStops(start), (o) => sweptAround(o, start.at, onCircle(o, legDir(o, first))))
    : null
  const finishStop = finish?.around
    ? {
        c: finish.around,
        k: Math.sign(rightOf(finish.dir).x * (finish.at.x - finish.around.x) + rightOf(finish.dir).y * (finish.at.y - finish.around.y)) * offset,
      }
    : finish
    ? pick(lineStops(finish), (o) => sweptAround(o, onCircle(o, legDir(last, o)), finish.at))
    : null

  // A gate's middle needs the heading in, from the stop before it (none: sail straight to the mark).
  const items = itemsOf(marks).filter((it, n) => !(it.kind === 'via' || it.kind === 'in') || n > 0 || startStop)
  // Where each item heads next, roughly (a gate's middle, or the mark): to place a fork's way on.
  const roughNext = (n: number): Stop =>
    n + 1 < items.length
      ? items[n + 1].kind === 'mark'
        ? markStop(items[n + 1].m)
        : { c: items[n + 1].m.via ?? items[n + 1].m, k: 0 }
      : (finishStop ?? { c: lapTo ?? items[n].m, k: 0 })
  const stops: Stop[] = startStop ? [startStop] : []
  items.forEach((it, n) => {
    const prev = stops[stops.length - 1]
    if (it.kind === 'via') stops.push(viaStop(it.m, legDir(prev, { c: it.m.via!, k: 0 })))
    else if (it.kind === 'in') stops.push({ c: it.m.via!, k: 0 })
    else if (it.kind === 'out') stops.push({ c: forkOut(it.m, roughNext(n)), k: 0 })
    else stops.push(markStop(it.m))
  })
  if (finishStop) stops.push(finishStop)
  const legDirs: Point[] = stops.slice(1).map((b, j) => legDir(stops[j], b))
  // Gate middles keep their exact way in and out (their curve is set by the heading in).
  const isVia = [...(startStop ? [false] : []), ...items.map((it) => it.kind === 'via'), ...(finishStop ? [false] : [])]
  const joins: Join[] = legDirs.map((dir, j) =>
    octilinear && !isVia[j] && !isVia[j + 1] ? octJoin(stops[j], stops[j + 1], offset) : straightJoin(dir),
  )

  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}
  let d = ''
  let pos: Point
  let lead: Route['lead'] = null
  const legs: Leg[] = []

  /** Arc around a stop from `pos` to `to`: anticlockwise for k > 0, clockwise for k < 0. */
  const arcTo = (stop: Stop, to: Point) => {
    if (stop.k === 0) return 0
    const aFrom = Math.atan2(pos.y - stop.c.y, pos.x - stop.c.x)
    const aTo = Math.atan2(to.y - stop.c.y, to.x - stop.c.x)
    const anticlockwise = stop.k > 0
    const swept = mod(anticlockwise ? aFrom - aTo : aTo - aFrom, 2 * Math.PI)
    if (swept > 1e-3) {
      d += ` A ${Math.abs(stop.k)} ${Math.abs(stop.k)} 0 ${swept > Math.PI ? 1 : 0} ${anticlockwise ? 0 : 1} ${f(to.x)} ${f(to.y)}`
    }
    pos = to
    return anticlockwise ? aFrom - swept / 2 : aFrom + swept / 2
  }

  if (start && startStop) {
    const from = add(start.at, mul(start.dir, -LINE_RUN))
    d = `M ${f(from.x)} ${f(from.y)} L ${f(start.at.x)} ${f(start.at.y)}`
    pos = start.at
    arcTo(startStop, onCircle(startStop, joins[0].out))
    // Fade in up to a little way along the first leg (or its first piece); the rest is solid.
    const firstEnd = joins[0].elbow ? onCircle(joins[0].elbow, joins[0].out) : onCircle(stops[1], joins[0].in)
    const legLength = len(sub(firstEnd, pos))
    const to = add(pos, mul(joins[0].out, legLength * LEAD_SHARE))
    lead = { d: `${d} L ${f(to.x)} ${f(to.y)}`, from, to }
    d = `M ${f(to.x)} ${f(to.y)}`
    pos = to
  } else {
    pos = onCircle(stops[0], joins[0].out)
    d = `M ${f(pos.x)} ${f(pos.y)}`
  }

  /** The leg `j` from where we are to `entry`, with its bend in 45° mode. */
  const drawLeg = (j: number, entry: Point, index: number, arrow: boolean) => {
    const { out, in: dIn, elbow } = joins[j]
    const pieces: { a: Point; b: Point; dir: Point }[] = []
    if (elbow) {
      const bendStart = onCircle(elbow, out)
      d += ` L ${f(bendStart.x)} ${f(bendStart.y)}`
      pieces.push({ a: pos, b: bendStart, dir: out })
      pos = bendStart
      arcTo(elbow, onCircle(elbow, dIn))
    }
    d += ` L ${f(entry.x)} ${f(entry.y)}`
    pieces.push({ a: pos, b: entry, dir: dIn })
    pos = entry
    for (const p of pieces) legs.push({ a: p.a, b: p.b, index, ...(arrow ? {} : { inner: true }) })
    // One arrow per leg, on its longest piece.
    if (arrow) {
      const longest = pieces.reduce((x, y) => (len(sub(y.b, y.a)) > len(sub(x.b, x.a)) ? y : x))
      arrows.push({ ...midpoint(longest.a, longest.b), angle: angleOf(longest.dir) })
    }
  }

  const forks: NonNullable<Route['forks']> = []
  const markOffset = startStop ? 1 : 0
  items.forEach(({ m: mark, i, kind }, n) => {
    const s = n + markOffset
    const stop = stops[s]
    const port = mark.rounding === 'port'
    const via = kind !== 'mark'
    const afterVia = n > 0 && items[n - 1].kind === 'via'
    if (kind === 'out') {
      // A gap between the two roundings and the way on from between them.
      if (n > 0 && items[n - 1].kind === 'in' && s > 0) forks.push(...forkPaths(mark, (joins[s - 2] ?? joins[s - 1]).in, roughNext(n)))
      legs.push({ a: pos, b: stop.c, index: i, gap: true })
      d += ` M ${f(stop.c.x)} ${f(stop.c.y)}`
      pos = stop.c
      return
    }
    const dIn: Point | null = s > 0 ? joins[s - 1].in : null
    // Last mark without a finish: towards the next lap, or a quarter turn in the rounding direction.
    const dOut: Point | null =
      s < legDirs.length
        ? joins[s].out
        : lapTo
          ? legDir(stop, { c: lapTo, k: 0 })
          : dIn && (port ? leftOf(dIn) : rightOf(dIn))

    if (dIn) {
      // No arrow on the short way from a gate's middle to its mark.
      drawLeg(s - 1, onCircle(stop, dIn), i, !afterVia)
    }

    if (dIn && dOut && via) {
      arcTo(stop, onCircle(stop, dOut))
    } else if (dIn && dOut) {
      // Label goes opposite the middle of the rounding arc.
      const mid = arcTo(stop, onCircle(stop, dOut))
      labelDir[mark.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
      if (s >= legDirs.length) {
        if (lapTo) {
          // A short way up the next lap's leg, ending in an arrow.
          const tail = add(pos, mul(dOut, Math.min(70, len(sub(lapTo, pos)) / 3)))
          d += ` L ${f(tail.x)} ${f(tail.y)}`
          pos = tail
        }
        arrows.push({ ...pos, angle: angleOf(dOut) })
      }
    } else if (dOut && !via) {
      // First mark with no start line: label on the side away from the path.
      labelDir[mark.id] = mul(rightOf(dOut), port ? -1 : 1)
    }
  })

  if (finish && finishStop) {
    const last = legDirs.length - 1
    drawLeg(last, onCircle(finishStop, joins[last].in), marks.length, true)
    arcTo(finishStop, finish.at)
    const out = add(finish.at, mul(finish.dir, LINE_RUN))
    d += ` L ${f(out.x)} ${f(out.y)}`
    arrows.push({ ...out, angle: angleOf(finish.dir) })
  }

  const lineTurns: LineTurn[] = []
  if (start && startStop && legDirs.length) lineTurns.push({ kind: 'start', c: startStop.c, k: startStop.k, from: start.dir, to: joins[0].out })
  if (finish && finishStop && legDirs.length)
    lineTurns.push({ kind: 'finish', c: finishStop.c, k: finishStop.k, from: joins[legDirs.length - 1].in, to: finish.dir })
  return { d, arrows, labelDir, lead, legs, lineTurns, forks }
}

/**
 * A closed loop round every mark in order and back to the first, each rounded its own way,
 * with tangent legs between the turning circles (no start or finish). The closing leg
 * (last mark back to the first) has `index` marks.length, so a mark placed on it goes last.
 */
export function buildLoopRoute(marks: RouteMark[], offset = LEG_OFFSET, octilinear = false): Route {
  if (marks.length < 2) return { d: '', arrows: [], labelDir: {}, lead: null, legs: [] }
  const markStop = (m: RouteMark): Stop => {
    const r = m.radius ?? offset
    return { c: m, k: m.rounding === 'port' ? r : -r }
  }
  const items = itemsOf(marks)
  const n = items.length
  // Fixed stops first (marks, gate middles, the points forks carry on from)...
  const roughNext = (j: number): Stop => {
    const it = items[(j + 1) % n]
    return it.kind === 'mark' ? markStop(it.m) : { c: it.m.via ?? it.m, k: 0 }
  }
  const stops: (Stop | null)[] = items.map((it, j) =>
    it.kind === 'mark' ? markStop(it.m) : it.kind === 'in' ? { c: it.m.via!, k: 0 } : it.kind === 'out' ? { c: forkOut(it.m, roughNext(j)), k: 0 } : null,
  )
  // ...then the curves off gate middles, which need the heading in from the stop before.
  items.forEach((it, j) => {
    if (it.kind === 'via') stops[j] = viaStop(it.m, tangentDir(stops[(j - 1 + n) % n]!, { c: it.m.via!, k: 0 }))
  })
  const all = stops as Stop[]
  const onCircle = (stop: Stop, dir: Point) => add(stop.c, mul(rightOf(dir), stop.k))
  // legDirs[j]: from stop j to stop j + 1 (the last one closes the loop).
  const legDirs = all.map((a, j) => tangentDir(a, all[(j + 1) % n]))
  const joins: Join[] = legDirs.map((dir, j) =>
    octilinear && items[j].kind !== 'via' && items[(j + 1) % n].kind !== 'via' ? octJoin(all[j], all[(j + 1) % n], offset) : straightJoin(dir),
  )
  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}
  const legs: Leg[] = []
  const forks: NonNullable<Route['forks']> = []
  let pos = onCircle(all[0], joins[0].out)
  let d = `M ${f(pos.x)} ${f(pos.y)}`
  // The closing leg (into the first mark) goes last in the order.
  const legIndex = (k: number, i: number) => (k === 0 || (k === 1 && items[0].kind !== 'mark') ? marks.length : i)
  for (let j = 1; j <= n; j++) {
    const k = j % n
    const { m, i, kind } = items[k]
    const prevKind = items[j - 1].kind
    const { in: dIn, out: dBend, elbow } = joins[j - 1]
    if (kind === 'out') {
      forks.push(...forkPaths(m, joins[(j - 2 + n) % n].in, roughNext(k)))
      legs.push({ a: pos, b: all[k].c, index: legIndex(k, i), gap: true })
      d += ` M ${f(all[k].c.x)} ${f(all[k].c.y)}`
      pos = all[k].c
      continue
    }
    const entry = onCircle(all[k], dIn)
    // 45° mode: the first piece and the bend, then the last piece into the stop.
    const pieces: { a: Point; b: Point; dir: Point }[] = []
    if (elbow) {
      const bendStart = onCircle(elbow, dBend)
      d += ` L ${f(bendStart.x)} ${f(bendStart.y)}`
      pieces.push({ a: pos, b: bendStart, dir: dBend })
      const bendEnd = onCircle(elbow, dIn)
      d += arcCmd(elbow, bendStart, bendEnd)
      pos = bendEnd
    }
    d += ` L ${f(entry.x)} ${f(entry.y)}`
    pieces.push({ a: pos, b: entry, dir: dIn })
    for (const p of pieces) legs.push({ a: p.a, b: p.b, index: legIndex(k, i), ...(prevKind === 'via' ? { inner: true } : {}) })
    if (prevKind !== 'via') {
      const longest = pieces.reduce((x, y) => (len(sub(y.b, y.a)) > len(sub(x.b, x.a)) ? y : x))
      arrows.push({ ...midpoint(longest.a, longest.b), angle: angleOf(longest.dir) })
    }
    pos = entry
    const exit = onCircle(all[k], joins[k].out)
    const a1 = Math.atan2(pos.y - all[k].c.y, pos.x - all[k].c.x)
    d += arcCmd(all[k], pos, exit)
    pos = exit
    if (kind !== 'mark') continue
    const a2 = Math.atan2(exit.y - all[k].c.y, exit.x - all[k].c.x)
    const swept = mod(all[k].k > 0 ? a1 - a2 : a2 - a1, 2 * Math.PI)
    const mid = all[k].k > 0 ? a1 - swept / 2 : a1 + swept / 2
    labelDir[m.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
  }
  // A path that ends with a jump (a fork's gap) cannot close with Z.
  return { d: items[0].kind === 'out' ? d : d + ' Z', arrows, labelDir, lead: null, legs, forks }
}

/** How far the start runs straight on from the line before curving onto the lap leg. */
const LAP_START_RUN = 12

/**
 * Laps round the pin with a single mark: the loop (mark, down to the pin, round it, back
 * up to the mark) is the main line. The start crosses the line square-on, runs on a little
 * and curves onto the leg up from the pin with the same radius as the mark roundings.
 * Returns null when the start cannot join that leg this way (the caller falls back).
 */
export function buildLapRoute(
  line: { boat: Point; pin: Point },
  mark: RouteMark,
  pin: RouteMark,
  offset = LEG_OFFSET,
): Route | null {
  const stop = (m: RouteMark) => ({ c: m as Point, k: m.rounding === 'port' ? offset : -offset })
  const M = stop(mark)
  const P = stop(pin)
  const legDir = (a: { c: Point; k: number }, b: { c: Point; k: number }): Point => {
    const diff = sub(b.c, a.c)
    const dist = len(diff)
    const angle = Math.atan2(diff.y, diff.x) + Math.asin(Math.max(-1, Math.min(1, (b.k - a.k) / (dist || 1))))
    return { x: Math.cos(angle), y: Math.sin(angle) }
  }
  const on = (s: { c: Point; k: number }, dir: Point) => add(s.c, mul(rightOf(dir), s.k))
  const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
  const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y

  const up = legDir(P, M)
  const upStart = on(P, up)
  const upEnd = on(M, up)
  const down = legDir(M, P)
  const downStart = on(M, down)
  const downEnd = on(P, down)

  // Start: square across the line, towards the course side.
  const lineLen = len(sub(line.boat, line.pin))
  if (lineLen < 1) return null
  const along = mul(sub(line.boat, line.pin), 1 / lineLen)
  let s = { x: -along.y, y: along.x }
  if (dot(s, sub(mark, line.pin)) < 0) s = mul(s, -1)

  // Curve from heading s to heading up: centre on the inside of the turn.
  const right = cross(s, up) > 0 // clockwise on screen
  const side = (d: Point) => (right ? rightOf(d) : leftOf(d))
  const swept = Math.acos(Math.max(-1, Math.min(1, dot(s, up))))
  // The curve ends at E = C + s * run + arcShift, where C = pin + t * along is the crossing.
  // E must lie on the leg up from the pin: t * a + run * b = rhs.
  const arcShift = sub(mul(side(s), offset), mul(side(up), offset))
  const a = cross(up, along)
  const b = cross(up, s)
  const rhs = cross(up, sub(sub(upStart, line.pin), arcShift))
  const upLength = len(sub(upEnd, upStart))
  const fits = (t: number, run: number) => {
    if (!(t >= 0 && t <= lineLen && run >= 0)) return false
    const at = dot(sub(add(add(line.pin, mul(along, t)), add(mul(s, run), arcShift)), upStart), up)
    return at >= -1 && at <= upLength * 0.8
  }
  let t = NaN
  let run = NaN
  // Prefer a short fixed run-on and solve for the crossing point...
  for (const r of [LAP_START_RUN, 6, 0, 18, 24, 36, 48, 72]) {
    if (Math.abs(a) < 1e-6) break
    const tt = (rhs - r * b) / a
    if (fits(tt, r)) {
      ;[t, run] = [tt, r]
      break
    }
  }
  // ...else (the leg runs along the line) cross near the pin and solve for the run-on.
  if (Number.isNaN(t) && Math.abs(b) > 1e-6) {
    for (const k of [1, 0.5, 1.5, 2, 3, 0.25]) {
      const tt = Math.min(lineLen, offset * k)
      const r = (rhs - tt * a) / b
      if (fits(tt, r)) {
        ;[t, run] = [tt, r]
        break
      }
    }
  }
  if (Number.isNaN(t)) return null
  const C = add(line.pin, mul(along, t))
  const runOn = add(C, mul(s, run))
  const E = add(runOn, arcShift)

  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}
  let pos = upEnd
  let d = `M ${f(E.x)} ${f(E.y)} L ${f(upEnd.x)} ${f(upEnd.y)}`
  arrows.push({ ...midpoint(E, upEnd), angle: angleOf(up) })
  const arc = (s: { c: Point; k: number }, to: Point) => {
    const a1 = Math.atan2(pos.y - s.c.y, pos.x - s.c.x)
    const a2 = Math.atan2(to.y - s.c.y, to.x - s.c.x)
    const anticlockwise = s.k > 0
    const sw = mod(anticlockwise ? a1 - a2 : a2 - a1, 2 * Math.PI)
    if (sw > 1e-3) d += ` A ${offset} ${offset} 0 ${sw > Math.PI ? 1 : 0} ${anticlockwise ? 0 : 1} ${f(to.x)} ${f(to.y)}`
    pos = to
    return anticlockwise ? a1 - sw / 2 : a1 + sw / 2
  }
  const mid = arc(M, downStart)
  labelDir[mark.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
  d += ` L ${f(downEnd.x)} ${f(downEnd.y)}`
  arrows.push({ ...midpoint(downStart, downEnd), angle: angleOf(down) })
  pos = downEnd
  arc(P, upStart)
  d += ` L ${f(E.x)} ${f(E.y)}`

  const from = add(C, mul(s, -LINE_RUN))
  let leadD = `M ${f(from.x)} ${f(from.y)} L ${f(runOn.x)} ${f(runOn.y)}`
  if (swept > 1e-3) leadD += ` A ${offset} ${offset} 0 0 ${right ? 1 : 0} ${f(E.x)} ${f(E.y)}`
  const legs: Leg[] = [
    { a: upStart, b: upEnd, index: 0 },
    { a: downStart, b: downEnd, index: 1 },
  ]
  return { d, arrows, labelDir, lead: { d: leadD, from, to: E }, legs }
}

/**
 * The points the route turns round, in order, each with its resolved side. A gate turns
 * round one of its two marks: the left-hand one (seen arriving) for port, the right-hand
 * one for starboard, so the route passes between them. Laps add the pin at the end.
 */
export function routeMarksOf(course: Course): RouteMark[] {
  const sides = resolveRoundings(course)
  const { marks } = course
  const loop = closedLoop(course)
  const start = course.startLine ? lineCrossingPoint(course.startLine) : null
  const out: RouteMark[] = []
  marks.forEach((m, i) => {
    const rounding = sides[m.id]
    const ends = gateEnds(m)
    if (!ends) {
      out.push({ ...m, rounding })
      return
    }
    // Heading in: from the previous turning point (or the start); with none, towards the next mark.
    const prev = i > 0 ? out[i - 1] : loop ? marks[marks.length - 1] : start
    const next = i < marks.length - 1 ? marks[i + 1] : loop ? marks[0] : null
    const d = prev ? sub(m, prev) : next ? sub(next, m) : { x: 0, y: -1 }
    const left = (p: Point) => d.y * (p.x - m.x) - d.x * (p.y - m.y) > 0
    const [a, b] = ends
    const leftEnd = left(a) ? a : b
    const rightEnd = leftEnd === a ? b : a
    // In through the middle, then round the mark no wider than any other mark (nor than the
    // gate allows), turning off the middle on a smaller curve.
    const half = Math.hypot(m.gate!.x, m.gate!.y)
    const radius = Math.min(LEG_OFFSET, half * 0.8)
    out.push({
      ...m,
      ...(rounding === 'port' ? leftEnd : rightEnd),
      rounding,
      radius,
      via: { x: m.x, y: m.y },
      viaRadius: Math.min(LEG_OFFSET, half * 0.4),
      // Either gate mark: both roundings shown, the way on from between them.
      ...(m.rounding === 'auto'
        ? { fork: [{ ...leftEnd, rounding: 'port', radius }, { ...rightEnd, rounding: 'starboard', radius }] as [GateSide, GateSide] }
        : {}),
    })
  })
  const pin = lapPin(course)
  return pin ? [...out, pin] : out
}

/** The route as drawn for a course: laps round the pin with one mark, else start, marks, finish. */
export function courseRoute(course: Course): Route {
  const pin = lapPin(course)
  const { marks } = course
  const routeMarks = routeMarksOf(course)
  const { start, finish } = courseCrossings(course)
  if (closedLoop(course)) return buildLoopRoute(routeMarks, undefined, !!course.octilinear)
  return (
    (pin && course.startLine && buildLapRoute(course.startLine, routeMarks[0], pin)) ||
    buildRoute(
      start,
      routeMarks,
      finish,
      undefined,
      pin ? marks[0] : null,
      !!course.octilinear,
    )
  )
}
