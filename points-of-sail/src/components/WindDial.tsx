import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { COLORS } from '../theme'

const STEP = 5
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

/** Compass dial: shows where the wind comes from; drag round it (or use the arrow keys) to turn it. */
export function WindDial({ wind, onWind, highlight = false }: { wind: number; onWind: (deg: number) => void; highlight?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const dragging = useRef<number | null>(null)
  const bearing = Math.round(((wind % 360) + 360) % 360) % 360
  const label = POINTS[Math.round(bearing / 45) % 8]

  const update = (e: ReactPointerEvent) => {
    if (dragging.current !== e.pointerId) return
    const r = ref.current!.getBoundingClientRect()
    const deg = (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI
    onWind(Math.round(deg / STEP) * STEP)
  }

  return (
    <div className="pointer-events-auto flex w-20 flex-col items-center gap-1 select-none">
      <div
        ref={ref}
        role="slider"
        aria-label="Wind direction (from)"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={bearing}
        aria-valuetext={`From ${label}, ${bearing} degrees`}
        tabIndex={0}
        title="Wind direction: drag round to turn it"
        className={`size-14 cursor-grab touch-none rounded-full border border-neutral-300 bg-white/90 shadow-sm ${highlight ? 'tut-focus' : ''}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          dragging.current = e.pointerId
          update(e)
        }}
        onPointerMove={update}
        onPointerUp={() => (dragging.current = null)}
        onPointerCancel={() => (dragging.current = null)}
        onKeyDown={(e) => {
          const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? STEP : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -STEP : 0
          if (!delta) return
          e.preventDefault()
          e.stopPropagation()
          onWind(bearing + delta)
        }}
      >
        <svg viewBox="-32 -32 64 64" className="h-full w-full" aria-hidden>
          <text x={0} y={-25} textAnchor="middle" dy="0.35em" fontSize={7} fontWeight={700} fill={COLORS.course}>
            N
          </text>
          {/* The arrow flows downwind: its tail at where the wind comes from */}
          <g transform={`rotate(${bearing})`}>
            <line x1={0} y1={-14} x2={0} y2={14} stroke={COLORS.ink} strokeWidth={2} strokeLinecap="round" />
            <path d="M -6 7 L 0 15 L 6 7" fill="none" stroke={COLORS.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M -4 -14 L 0 -10 L 4 -14" fill="none" stroke={COLORS.ink} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      </div>
      <span className="rounded bg-white/90 px-1.5 text-[11px] font-medium whitespace-nowrap text-neutral-700 tabular-nums">
        Wind {label} {String(bearing).padStart(3, '0')}°
      </span>
    </div>
  )
}
