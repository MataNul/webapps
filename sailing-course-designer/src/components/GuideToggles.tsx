import type { ReactNode } from 'react'
import { useCourse } from '../store'

/** Side buttons to show or hide the guides: beat, laylines, gybe angles and the hover boat. */
export function GuideToggles() {
  const showBeat = useCourse((s) => s.showBeat)
  const showLaylines = useCourse((s) => s.showLaylines)
  const showAngles = useCourse((s) => s.showAngles)
  const showBoat = useCourse((s) => s.showBoat)
  const { toggleBeat, toggleLaylines, toggleAngles, toggleBoat } = useCourse.getState()
  return (
    <div className="pointer-events-auto flex flex-col gap-2">
      <Toggle label="Estimated beat" on={showBeat} onClick={toggleBeat}>
        {/* Zig-zag up to a mark */}
        <path d="M8 21 L16 16 L8 11 L14.5 6.5" strokeDasharray="4.5 2.2" />
        <circle cx="15.5" cy="4.5" r="1.8" fill="currentColor" stroke="none" />
      </Toggle>
      <Toggle label="Laylines" on={showLaylines} onClick={toggleLaylines}>
        {/* Two lines opening downwind from a mark */}
        <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
        <path d="M12 6.5 L4 20 M12 6.5 L20 20" strokeDasharray="0.01 3.2" strokeLinecap="round" strokeWidth={2.2} />
      </Toggle>
      <Toggle label="Gybe angles" on={showAngles} onClick={toggleAngles}>
        {/* Dashed wind line through a mark */}
        <path d="M12 3 L12 21" strokeDasharray="2.5 2.5" />
        <circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" />
      </Toggle>
      {/* Only where there is a mouse to hover with */}
      <div className="hidden [@media(hover:hover)]:block">
        <Toggle label="Boat under the mouse" on={showBoat} onClick={toggleBoat}>
          {/* Dinghy from above with its sail */}
          <path d="M12 3 C15 7 15.5 12 15 21 L9 21 C8.5 12 9 7 12 3 Z" />
          <path d="M12 8 Q16 12 17.5 16" strokeLinecap="round" />
        </Toggle>
      </div>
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
