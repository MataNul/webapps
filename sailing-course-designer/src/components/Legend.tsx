import { COLORS } from '../constants'
import { closedLoop, finishCrossing, lineCrossingPoint } from '../geometry'
import { gybeMarks, lineTurnGybes } from '../roles'
import { useCourse } from '../store'
import { beats } from '../wind'

/** Key to the symbols on the map; only lists what the current course shows. */
export function Legend() {
  const course = useCourse((s) => s.course)
  const hasGybe = gybeMarks(course).size > 0 || lineTurnGybes(course).length > 0
  const start = course.startLine ? lineCrossingPoint(course.startLine) : null
  const showBeat = useCourse((s) => s.showBeat)
  const showLaylines = useCourse((s) => s.showLaylines)
  const finish = finishCrossing(course)?.at
  const hasBeat = beats([...(start ? [start] : []), ...course.marks, ...(closedLoop(course) ? course.marks.slice(0, 1) : []), ...(finish ? [finish] : [])], course.windFrom, course.startLine).length > 0
  const beatLine = hasBeat && showBeat
  const laylines = hasBeat && showLaylines
  if (!hasGybe && !beatLine && !laylines) return null

  return (
    <ul className="space-y-1 rounded-md bg-white/70 px-2 py-1.5 text-[11px] text-neutral-700">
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
      {laylines && (
        <li className="flex items-center gap-2">
          <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
            <line x1={1} y1={8} x2={21} y2={8} stroke={COLORS.layline} strokeWidth={2} strokeDasharray="0.01 4.5" strokeLinecap="round" />
          </svg>
          Laylines
        </li>
      )}
      {beatLine && (
        <li className="flex items-center gap-2">
          <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
            <line x1={1} y1={8} x2={21} y2={8} stroke={COLORS.guide} strokeWidth={1.5} strokeDasharray="8 4" strokeLinecap="round" />
          </svg>
          Est. beat
        </li>
      )}
    </ul>
  )
}
