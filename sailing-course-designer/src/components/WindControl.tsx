import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { COLORS } from '../constants'
import { screenNorthOffset } from '../beach'
import { useCourse } from '../store'

const STEP = 15
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

/** Compass dial: drag around it to point at where the wind comes from. */
export function WindControl() {
  const windFrom = useCourse((s) => s.course.windFrom)
  // windFrom is relative to the top of the screen; the label shows the true compass bearing.
  const north = useCourse((s) => screenNorthOffset(s.course))
  const bearing = (windFrom + north) % 360
  const { setWind, checkpoint } = useCourse.getState()
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef<{ id: number; changed: boolean } | null>(null)

  const angleAt = (e: ReactPointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI
    return Math.round(deg / STEP) * STEP
  }

  const update = (e: ReactPointerEvent) => {
    const g = dragging.current
    if (!g || g.id !== e.pointerId) return
    const next = ((angleAt(e) % 360) + 360) % 360
    if (next === useCourse.getState().course.windFrom) return
    if (!g.changed) {
      checkpoint()
      g.changed = true
    }
    setWind(next)
  }

  const label = POINTS[Math.round(bearing / 45) % 8]

  return (
    // Fixed width so the dial never shifts under the finger when the label text changes.
    <div className="pointer-events-auto flex w-24 flex-col items-center gap-1 select-none">
      <div
        ref={ref}
        role="slider"
        aria-label="Wind direction (from)"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={windFrom}
        aria-valuetext={`From ${label}, ${bearing} degrees`}
        tabIndex={0}
        className="h-16 w-16 cursor-grab touch-none rounded-full border border-neutral-300 bg-white/90"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = { id: e.pointerId, changed: false }
          update(e)
        }}
        onPointerMove={update}
        onPointerUp={() => (dragging.current = null)}
        onPointerCancel={() => (dragging.current = null)}
        onKeyDown={(e) => {
          const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? STEP : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -STEP : 0
          if (!delta) return
          e.preventDefault()
          checkpoint()
          setWind(windFrom + delta)
        }}
      >
        <svg viewBox="-32 -32 64 64" className="h-full w-full" aria-hidden>
          <text x={0} y={north ? 25 : -25} textAnchor="middle" dy="0.35em" fontSize={7} fill={COLORS.muted}>
            N
          </text>
          {/* Arrow flows downwind: tail at the wind's source */}
          <g transform={`rotate(${windFrom})`}>
            <line x1={0} y1={-14} x2={0} y2={14} stroke={COLORS.ink} strokeWidth={2} strokeLinecap="round" />
            <path d="M -6 7 L 0 15 L 6 7" fill="none" stroke={COLORS.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M -4 -14 L 0 -10 L 4 -14" fill="none" stroke={COLORS.ink} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <span className="rounded bg-white/90 px-1.5 text-[11px] font-medium whitespace-nowrap text-neutral-700 tabular-nums">
        Wind {label} {bearing}°
      </span>
    </div>
  )
}
