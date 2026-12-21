import { COLORS } from '../constants'
import { midpoint } from '../geometry'
import { gybeMarks } from '../roles'
import { useCourse } from '../store'
import { beats } from '../wind'

/** Key to the symbols on the map; only lists what the current course shows. */
export function Legend() {
  const course = useCourse((s) => s.course)
  const hasGybe = gybeMarks(course).size > 0
  const start = course.startLine ? midpoint(course.startLine.boat, course.startLine.pin) : null
  const hasBeat = beats([...(start ? [start] : []), ...course.marks], course.windFrom, course.startLine).length > 0
  if (!hasGybe && !hasBeat) return null

  return (
    <ul className="space-y-1 rounded-md bg-white/90 px-2 py-1.5 text-[11px] text-neutral-700">
      {hasGybe && (
        <li className="flex items-center gap-2">
          <svg width="22" height="16" viewBox="-11 -8 22 16" aria-hidden>
            <circle r={7} fill="#ffffff" stroke={COLORS.course} strokeWidth={1.5} />
            <text dy="0.35em" textAnchor="middle" fontSize={9} fontWeight={700} fill={COLORS.course}>
              G
            </text>
          </svg>
          Gybe while rounding
        </li>
      )}
      {hasBeat && (
        <>
          <li className="flex items-center gap-2">
            <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
              <line x1={1} y1={8} x2={21} y2={8} stroke={COLORS.guide} strokeWidth={1.5} strokeDasharray="2 4" strokeLinecap="round" />
            </svg>
            Laylines
          </li>
          <li className="flex items-center gap-2">
            <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
              <line x1={1} y1={8} x2={21} y2={8} stroke={COLORS.guide} strokeWidth={1.5} strokeDasharray="6 4" strokeLinecap="round" />
            </svg>
            Est. beat
          </li>
        </>
      )}
    </ul>
  )
}
