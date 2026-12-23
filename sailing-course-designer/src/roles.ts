import { closedLoop, courseRoute, lapPin, lineCrossingPoint, PIN_ID, resolveRoundings, type Leg } from './geometry'
import { finishOf, type Course, type Mark, type Point } from './model'
import { upwindVector } from './wind'
import { DEAD_ZONE } from './tack'

/** Within this angle of straight upwind a leg counts as a beat (cos 60°). */
const BEAT = 0.5
/** A leg after a windward mark shorter than this share of the beat makes a spreader. */
const SPREADER_SHARE = 0.35
/** Hard rule: any turn that passes dead downwind is a gybe (no either-gybe run zone). */
const GYBE_MARGIN = 0
/** A leg this close to dead downwind is a dead run, sailable on either tack. */
const DEAD_RUN = DEAD_ZONE
/** Roundings further than this (20°) from a gybe get no gybe-angle indicator. */
export const GYBE_NEAR = Math.PI / 9
/** Whether a rounding is a gybe or close enough to one to show its angles. */
export const nearGybe = (a: { gybe: boolean; toGybe: number | null; inMargin: number | null }) =>
  a.gybe || (a.toGybe !== null && a.toGybe <= GYBE_NEAR) || (a.inMargin !== null && a.inMargin <= GYBE_NEAR)
/** Smallest swing of either leg that would make the rounding a gybe (null for a gybe). */
export const gybeMargin = (a: { gybe: boolean; toGybe: number | null; inMargin: number | null }) =>
  a.gybe ? null : Math.min(a.toGybe ?? Infinity, a.inMargin ?? Infinity)

/** A mark keeps an automatic name until the user renames it to something other than a number. */
export const hasDefaultName = (m: Mark) => /^\d+$/.test(m.name.trim())

/**
 * The role of each mark from the shape of the course and the wind:
 * - Windward: reached on a beat.
 * - Spreader: a short leg on from a windward mark.
 * - Leeward: the next leg is a beat, or it is the course's last (most downwind) mark reached offwind.
 * - Reach mark: any other mark between two legs.
 * Marks with no clear role get no entry. `gybes` lists marks rounded with a gybe: the turn
 * round them, in their rounding direction, swings the bow through dead downwind.
 */
function analyse(course: Course): { roles: Record<string, string>; gybes: Set<string> } {
  const up = upwindVector(course.windFrom)
  const center = (l: { boat: Point; pin: Point; pavilion?: boolean } | null) => (l ? lineCrossingPoint(l) : null)
  const { marks } = course
  const start = center(course.startLine)
  const finish = lapPin(course) ?? center(finishOf(course))
  const dir = (a: Point | null, b: Point | null) => {
    if (!a || !b) return null
    const v = { x: b.x - a.x, y: b.y - a.y }
    const l = Math.hypot(v.x, v.y)
    return l < 1 ? null : { x: v.x / l, y: v.y / l, l }
  }
  const upness = (v: Point) => v.x * up.x + v.y * up.y
  const angles = roundingAngles(course)
  const loop = closedLoop(course)

  // The mark furthest downwind.
  const lowest = marks.reduce<Mark | null>((lo, m) => (!lo || upness(m) < upness(lo) ? m : lo), null)

  const roles: (string | null)[] = []
  const gybe: boolean[] = []
  marks.forEach((m, i) => {
    // A closed loop (no lines) wraps round: the first mark follows the last.
    const n = marks.length
    const at = (k: number) => marks[(k + n) % n]
    const before = i > 0 ? marks[i - 1] : loop ? at(i - 1) : start
    const after = i < n - 1 ? marks[i + 1] : loop ? at(i + 1) : finish
    const into = dir(before, m)
    const out = dir(m, after)
    const prevLeg = i > 1 ? dir(marks[i - 2], marks[i - 1]) : loop ? dir(at(i - 2), at(i - 1)) : i > 0 ? dir(start, marks[i - 1]) : null
    let role: string | null = null
    if (into && upness(into) > BEAT) role = 'Windward'
    else if (into && roles[i - 1] === 'Windward' && prevLeg && into.l < prevLeg.l * SPREADER_SHARE) role = 'Spreader'
    else if (out && upness(out) > BEAT) role = 'Leeward'
    else if (m === lowest && into && upness(into) < 0 && marks.length > 1) role = 'Leeward'
    else if (into && out) role = 'Reach mark'
    roles.push(role)
    gybe.push(!!angles[m.id]?.gybe)
  })

  // Number roles that appear more than once: Windward 1, Windward 2...
  const total: Record<string, number> = {}
  roles.forEach((r) => r && (total[r] = (total[r] ?? 0) + 1))
  const seen: Record<string, number> = {}
  const out: Record<string, string> = {}
  marks.forEach((m, i) => {
    const r = roles[i]
    if (!r) return
    seen[r] = (seen[r] ?? 0) + 1
    out[m.id] = total[r] > 1 ? `${r} ${seen[r]}` : r
  })
  const gybes = new Set(marks.filter((_, i) => gybe[i]).map((m) => m.id))
  if (angles[PIN_ID]?.gybe) gybes.add(PIN_ID)
  return { roles: out, gybes }
}

export const markRoles = (course: Course) => analyse(course).roles
/** Ids of the marks rounded with a gybe. */
export const gybeMarks = (course: Course) => analyse(course).gybes

/** Name to show for each mark: its role when naming by role (unless renamed), else its name. */
export function displayNames(course: Course): Record<string, string> {
  const roles = course.nameByRole ? markRoles(course) : {}
  return Object.fromEntries(course.marks.map((m) => [m.id, (hasDefaultName(m) && roles[m.id]) || m.name]))
}

/** How a mark is rounded relative to the wind (angles in radians, screen coordinates). */
export type RoundingAngles = {
  /** Unit headings arriving at and leaving the mark (between stop centres). */
  into: Point
  out: Point
  port: boolean
  /** Heading of dead downwind. */
  downwind: number
  /** Turn from `into` to `out` in the rounding direction (0..2π). */
  turn: number
  /** Turn from `into` until the bow points dead downwind, in the rounding direction (0..2π). */
  toDownwind: number
  /** The run zone either side of dead downwind that does not count as a gybe. */
  margin: number
  gybe: boolean
  /** When not a gybe: extra turn (radians) before it would become one, or null if it cannot. */
  toGybe: number | null
  /** When not a gybe: how far the incoming leg could swing back across dead downwind before
   * the rounding became a gybe (radians). Small when arriving on a run. */
  inMargin: number | null
}

/** Rounding geometry per mark id, for marks with a leg both in and out. */
export function roundingAngles(course: Course): Record<string, RoundingAngles> {
  const up = upwindVector(course.windFrom)
  const { marks } = course
  const sides = resolveRoundings(course)
  const unit = (a: Point | null, b: Point | null) => {
    if (!a || !b) return null
    const v = { x: b.x - a.x, y: b.y - a.y }
    const l = Math.hypot(v.x, v.y)
    return l < 1 ? null : { x: v.x / l, y: v.y / l }
  }
  const TAU = 2 * Math.PI
  const mod = (a: number) => ((a % TAU) + TAU) % TAU
  const angle = (v: Point) => Math.atan2(v.y, v.x)
  const downwind = angle({ x: -up.x, y: -up.y })
  const out: Record<string, RoundingAngles> = {}
  // Headings come from the legs as drawn (tangents round each mark), so the verdict always
  // matches the curve on the map. legs[index i] runs into mark i, index i + 1 out of it.
  const route = courseRoute(course)
  // Into a mark: the last piece of its leg (a 45° leg can have two); out: the first piece.
  const leg = (index: number) => route.legs.find((l) => l.index === index && !l.gap) ?? null
  const legIn = (index: number) => route.legs.filter((l) => l.index === index && !l.gap && !l.inner).pop() ?? null
  const along = (l: Leg | null) => (l ? unit(l.a, l.b) : null)
  // Laps round the pin: the pin (stop 1) is rounded too, from the mark and back up to it.
  const pin = lapPin(course)
  const stops = pin ? [...marks, pin] : marks
  const offRun = (v: Point) => Math.abs(Math.atan2(Math.sin(angle(v) - downwind), Math.cos(angle(v) - downwind)))
  // A dead run can be sailed on either tack: the boat keeps the tack it had as it bore away
  // onto the run at the previous mark, so it only gybes when the next leg needs the other one.
  // In a closed loop the first mark is reached by the closing leg (index marks.length).
  const loop = closedLoop(course)
  const intos = stops.map((_, i) => along(legIn(i) ?? (loop && i === 0 ? legIn(marks.length) : null)))
  stops.forEach((m, i) => {
    let into = intos[i]
    const leave = pin && m === pin ? along(leg(0)) : along(leg(i + 1))
    if (!into || !leave) return
    const port = sides[m.id] === 'port'
    // Arriving on a dead run: treat the heading as just on the tack carried down the run.
    const prev = i > 0 ? stops[i - 1] : loop ? stops[stops.length - 1] : null
    if (offRun(into) < DEAD_RUN && prev) {
      // Rounding the previous mark the bow swung onto the run from one side: port roundings
      // turn anticlockwise (heading angle falling), so the boat came from just above it.
      const prevPort = sides[prev.id] === 'port'
      const s = prevPort ? 1 : -1
      into = { x: Math.cos(downwind + s * 1e-3), y: Math.sin(downwind + s * 1e-3) }
    }
    const turn = port ? mod(angle(into) - angle(leave)) : mod(angle(leave) - angle(into))
    const toDownwind = port ? mod(angle(into) - downwind) : mod(downwind - angle(into))
    // A gybe when the bow passes dead downwind during the rounding.
    const gybe = toDownwind > GYBE_MARGIN && toDownwind < turn - GYBE_MARGIN
    const toGybe = !gybe && toDownwind > GYBE_MARGIN ? toDownwind + GYBE_MARGIN - turn : null
    out[m.id] = { into, out: leave, port, downwind, turn, toDownwind, margin: GYBE_MARGIN, gybe, toGybe, inMargin: gybe ? null : 2 * Math.PI - toDownwind }
  })
  return out
}

/**
 * Gybes in the turns onto the start and finish crossings (for example rounding the pin end to
 * finish): where the heading swings through dead downwind on the turning circle.
 */
export function lineTurnGybes(course: Course): Point[] {
  const up = upwindVector(course.windFrom)
  const downwind = Math.atan2(-up.y, -up.x)
  const TAU = 2 * Math.PI
  const mod = (a: number) => ((a % TAU) + TAU) % TAU
  const angle = (v: Point) => Math.atan2(v.y, v.x)
  const found: Point[] = []
  for (const t of courseRoute(course).lineTurns ?? []) {
    // k > 0 turns anticlockwise on screen: the heading angle falls.
    const ccw = t.k > 0
    const turn = ccw ? mod(angle(t.from) - angle(t.to)) : mod(angle(t.to) - angle(t.from))
    const toDownwind = ccw ? mod(angle(t.from) - downwind) : mod(downwind - angle(t.from))
    if (toDownwind > 0 && toDownwind < turn) {
      const down = { x: Math.cos(downwind), y: Math.sin(downwind) }
      found.push({ x: t.c.x - down.y * t.k, y: t.c.y + down.x * t.k })
    }
  }
  return found
}
