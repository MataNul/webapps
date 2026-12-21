import type { ReactNode } from 'react'
import { useCourse } from '../store'

/** Side buttons to show or hide the estimated beat and the laylines. */
export function GuideToggles() {
  const showBeat = useCourse((s) => s.showBeat)
  const showLaylines = useCourse((s) => s.showLaylines)
  const { toggleBeat, toggleLaylines } = useCourse.getState()
  return (
    <div className="pointer-events-auto flex flex-col gap-2">
      <Toggle label="Estimated beat" on={showBeat} onClick={toggleBeat}>
        {/* Zig-zag up to a mark */}
        <path d="M8 21 L16 16 L8 11 L14.5 6.5" strokeDasharray="3 2.2" />
        <circle cx="15.5" cy="4.5" r="1.8" fill="currentColor" stroke="none" />
      </Toggle>
      <Toggle label="Laylines" on={showLaylines} onClick={toggleLaylines}>
        {/* Two lines opening downwind from a mark */}
        <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
        <path d="M12 6.5 L4 20 M12 6.5 L20 20" strokeDasharray="3 2.5" />
      </Toggle>
    </div>
  )
}

function Toggle({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      aria-label={label}
      aria-pressed={on}
      title={`${on ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
      onClick={onClick}
      className={`flex h-10 w-10 items-center justify-center rounded-md border shadow-sm ${
        on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white/90 text-neutral-500'
      }`}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  )
}
