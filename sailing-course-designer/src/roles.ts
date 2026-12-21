import { lapPin, lineCrossingPoint, resolveRoundings } from './geometry'
import { finishOf, type Course, type Mark, type Point } from './model'
import { upwindVector } from './wind'

/** Within this angle of straight upwind a leg counts as a beat (cos 60°). */
const BEAT = 0.5
/** A leg after a windward mark shorter than this share of the beat makes a spreader. */
const SPREADER_SHARE = 0.35
/** A gybe only counts when both legs are at least this far from dead downwind (radians). */
const GYBE_MARGIN = (15 * Math.PI) / 180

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
  const sides = resolveRoundings(course)
  const start = center(course.startLine)
  const finish = lapPin(course) ?? center(finishOf(course))
  const dir = (a: Point | null, b: Point | null) => {
    if (!a || !b) return null
    const v = { x: b.x - a.x, y: b.y - a.y }
    const l = Math.hypot(v.x, v.y)
    return l < 1 ? null : { x: v.x / l, y: v.y / l, l }
  }
  const upness = (v: Point) => v.x * up.x + v.y * up.y
  const angle = (v: Point) => Math.atan2(v.y, v.x)
  const downwind = angle({ x: -up.x, y: -up.y })
  const TAU = 2 * Math.PI
  const mod = (a: number) => ((a % TAU) + TAU) % TAU
  /** Does turning from heading a to heading b (port rounding: anticlockwise on screen) pass dead downwind? */
  const gybes = (a: Point, b: Point, port: boolean) => {
    const turn = port ? mod(angle(a) - angle(b)) : mod(angle(b) - angle(a))
    const toDownwind = port ? mod(angle(a) - downwind) : mod(downwind - angle(a))
    // Legs within 15° of dead downwind can be sailed on either gybe: they need a clear crossing.
    return toDownwind > GYBE_MARGIN && toDownwind < turn - GYBE_MARGIN
  }

  // The mark furthest downwind.
  const lowest = marks.reduce<Mark | null>((lo, m) => (!lo || upness(m) < upness(lo) ? m : lo), null)

  const roles: (string | null)[] = []
  const gybe: boolean[] = []
  marks.forEach((m, i) => {
    const before = i > 0 ? marks[i - 1] : start
    const after = i < marks.length - 1 ? marks[i + 1] : finish
    const into = dir(before, m)
    const out = dir(m, after)
    const prevLeg = i > 0 ? dir(i > 1 ? marks[i - 2] : start, marks[i - 1]) : null
    let role: string | null = null
    if (into && upness(into) > BEAT) role = 'Windward'
    else if (into && roles[i - 1] === 'Windward' && prevLeg && into.l < prevLeg.l * SPREADER_SHARE) role = 'Spreader'
    else if (out && upness(out) > BEAT) role = 'Leeward'
    else if (m === lowest && into && upness(into) < 0 && marks.length > 1) role = 'Leeward'
    else if (into && out) role = 'Reach mark'
    roles.push(role)
    gybe.push(!!(into && out && gybes(into, out, sides[m.id] === 'port')))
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
  return { roles: out, gybes: new Set(marks.filter((_, i) => gybe[i]).map((m) => m.id)) }
}

export const markRoles = (course: Course) => analyse(course).roles
/** Ids of the marks rounded with a gybe. */
export const gybeMarks = (course: Course) => analyse(course).gybes

/** Name to show for each mark: its role when naming by role (unless renamed), else its name. */
export function displayNames(course: Course): Record<string, string> {
  const roles = course.nameByRole ? markRoles(course) : {}
  return Object.fromEntries(course.marks.map((m) => [m.id, (hasDefaultName(m) && roles[m.id]) || m.name]))
}
