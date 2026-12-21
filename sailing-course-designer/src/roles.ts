import { lapPin, midpoint } from './geometry'
import { finishOf, type Course, type Mark, type Point } from './model'
import { upwindVector } from './wind'

/** Within this angle of straight upwind a leg counts as a beat (cos 60°). */
const BEAT = 0.5
/** A leg after a windward mark shorter than this share of the beat makes a spreader. */
const SPREADER_SHARE = 0.35
/** Legs sailed closer than this to dead downwind have no clear gybe side. */
const SIDE_MIN = 0.1

/** A mark keeps an automatic name until the user renames it to something other than a number. */
export const hasDefaultName = (m: Mark) => /^\d+$/.test(m.name.trim())

/**
 * The role of each mark from the shape of the course and the wind:
 * - Windward: reached on a beat.
 * - Spreader: a short leg on from a windward mark.
 * - Leeward: the next leg is a beat.
 * - Gybe mark: offwind in and out, with the wind on the other side after it.
 * - Leeward also: otherwise, the course's most downwind mark, reached offwind.
 * - Reach mark: any other mark between two offwind legs, no gybe.
 * Marks with no clear role get no entry.
 */
export function markRoles(course: Course): Record<string, string> {
  const up = upwindVector(course.windFrom)
  const center = (l: { boat: Point; pin: Point } | null) => (l ? midpoint(l.boat, l.pin) : null)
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
  // Which side the wind comes over: sign of the cross product with upwind.
  const side = (v: Point) => {
    const c = v.x * up.y - v.y * up.x
    return Math.abs(c) < SIDE_MIN ? 0 : Math.sign(c)
  }

  // The mark furthest downwind.
  const lowest = marks.reduce<Mark | null>((lo, m) => (!lo || upness(m) < upness(lo) ? m : lo), null)

  const roles: (string | null)[] = []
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
    else if (into && out && side(into) !== 0 && side(out) !== 0 && side(into) !== side(out)) role = 'Gybe mark'
    else if (m === lowest && into && upness(into) < 0 && marks.length > 1) role = 'Leeward'
    else if (into && out) role = 'Reach mark'
    roles.push(role)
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
  return out
}

/** Name to show for each mark: its role when naming by role (unless renamed), else its name. */
export function displayNames(course: Course): Record<string, string> {
  const roles = course.nameByRole ? markRoles(course) : {}
  return Object.fromEntries(course.marks.map((m) => [m.id, (hasDefaultName(m) && roles[m.id]) || m.name]))
}
