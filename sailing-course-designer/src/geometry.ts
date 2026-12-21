import type { Mark, Point } from './model'

/** Distance between a leg line and the mark it rounds (world units). */
export const LEG_OFFSET = 36

const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k })
const len = (a: Point) => Math.hypot(a.x, a.y)
const unit = (a: Point): Point => {
  const l = len(a)
  return l < 1e-6 ? { x: 0, y: -1 } : mul(a, 1 / l)
}
// Screen coordinates (y points down), viewed from above with north up.
const rightOf = (d: Point): Point => ({ x: -d.y, y: d.x })
const leftOf = (d: Point): Point => ({ x: d.y, y: -d.x })
const mod = (a: number, n: number) => ((a % n) + n) % n
const f = (n: number) => n.toFixed(1)

export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

export type Arrow = Point & { angle: number }
/** Unit vector per mark id pointing to free space for its label (away from the route). */
export type Route = { d: string; arrows: Arrow[]; labelDir: Record<string, Point> }

/**
 * Builds the sailed route: straight legs between marks, offset to the side the
 * boat passes each mark, joined by an arc around the mark in the rounding direction.
 */
export function buildRoute(start: Point | null, marks: Mark[], offset = LEG_OFFSET): Route {
  const stops: Point[] = start ? [start, ...marks] : [...marks]
  if (stops.length < 2) return { d: '', arrows: [], labelDir: {} }

  const markOffset = start ? 1 : 0
  let d = ''
  let prev: Point | null = start
  const arrows: Arrow[] = []
  const labelDir: Record<string, Point> = {}

  const legTo = (from: Point, to: Point) => {
    d += d ? ` L ${f(to.x)} ${f(to.y)}` : `M ${f(from.x)} ${f(from.y)} L ${f(to.x)} ${f(to.y)}`
    const m = midpoint(from, to)
    arrows.push({ ...m, angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI })
  }

  marks.forEach((mark, i) => {
    const before: Point | undefined = stops[i + markOffset - 1]
    const after: Point | undefined = stops[i + markOffset + 1]
    const port = mark.rounding === 'port'
    // Port rounding: mark on our left, so we sail on its right side.
    const side = port ? rightOf : leftOf

    const dIn = before ? unit(sub(mark, before)) : null
    // Last mark: show a quarter turn in the rounding direction.
    const dOut = after ? unit(sub(after, mark)) : dIn ? (port ? leftOf(dIn) : rightOf(dIn)) : null

    const entry = dIn ? add(mark, mul(side(dIn), offset)) : null
    const exit = dOut ? add(mark, mul(side(dOut), offset)) : null

    if (entry) legTo(prev!, entry)
    else if (exit) d = `M ${f(exit.x)} ${f(exit.y)}`

    if (entry && exit && dOut) {
      // String rule: port rounding = anticlockwise around the mark, starboard = clockwise.
      // On screen (y down) atan2 angles grow clockwise.
      const aIn = Math.atan2(entry.y - mark.y, entry.x - mark.x)
      const aOut = Math.atan2(exit.y - mark.y, exit.x - mark.x)
      const swept = mod(port ? aIn - aOut : aOut - aIn, 2 * Math.PI)
      // Label goes opposite the middle of the rounding arc.
      const mid = port ? aIn - swept / 2 : aIn + swept / 2
      labelDir[mark.id] = { x: -Math.cos(mid), y: -Math.sin(mid) }
      if (swept > 1e-3) {
        const large = swept > Math.PI ? 1 : 0
        const sweep = port ? 0 : 1
        d += ` A ${offset} ${offset} 0 ${large} ${sweep} ${f(exit.x)} ${f(exit.y)}`
      }
      if (!after) {
        const tangent = port ? leftOf(dOut) : rightOf(dOut)
        arrows.push({ ...exit, angle: (Math.atan2(tangent.y, tangent.x) * 180) / Math.PI })
      }
    }
    if (!labelDir[mark.id]) {
      const dir = dOut ?? dIn
      if (dir) labelDir[mark.id] = mul(side(dir), -1)
    }
    prev = exit ?? mark
  })

  return { d, arrows, labelDir }
}
