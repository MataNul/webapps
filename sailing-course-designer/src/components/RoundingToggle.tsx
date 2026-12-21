import { resolveRoundings } from '../geometry'
import type { Mark, RoundingSetting } from '../model'
import { useCourse } from '../store'

const OPTIONS: { value: RoundingSetting; short: string; mid: string; long: string }[] = [
  { value: 'auto', short: 'A', mid: 'Auto', long: 'Auto' },
  { value: 'port', short: 'P', mid: 'Port', long: 'Port' },
  { value: 'starboard', short: 'S', mid: 'Stbd', long: 'Starboard' },
]

export function RoundingToggle({ mark, compact = false, small = false }: { mark: Mark; compact?: boolean; small?: boolean }) {
  const setRounding = useCourse((s) => s.setRounding)
  // Side actually used; for Auto it is shown as a light highlight on Port or Starboard.
  const resolved = useCourse((s) => resolveRoundings(s.course)[mark.id])
  const auto = mark.rounding === 'auto'
  return (
    <div
      role="radiogroup"
      aria-label={`Rounding for mark ${mark.name}`}
      className="flex shrink-0 overflow-hidden rounded-md border border-neutral-300"
    >
      {OPTIONS.map((o) => {
        const on = mark.rounding === o.value
        const autoPick = auto && o.value === resolved
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            aria-label={o.value === 'auto' ? `Auto (currently ${resolved})` : o.long}
            title={o.value === 'auto' ? 'Follow the turn, so there is no loop around the mark' : undefined}
            onClick={(e) => {
              e.stopPropagation()
              if (!on) setRounding(mark.id, o.value)
            }}
            className={`${compact ? 'h-9 w-8' : small ? 'h-8 px-1.5' : 'h-10 px-2.5'} text-sm font-medium ${
              on ? 'bg-neutral-900 text-white' : autoPick ? 'bg-neutral-200 text-neutral-900' : 'bg-white text-neutral-500'
            }`}
          >
            {compact ? o.short : small ? o.mid : o.long}
          </button>
        )
      })}
    </div>
  )
}
