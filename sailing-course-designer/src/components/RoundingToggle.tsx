import type { Mark, Rounding } from '../model'
import { useCourse } from '../store'

const OPTIONS: { value: Rounding; short: string; long: string }[] = [
  { value: 'port', short: 'P', long: 'Port' },
  { value: 'starboard', short: 'S', long: 'Starboard' },
]

export function RoundingToggle({ mark, compact = false }: { mark: Mark; compact?: boolean }) {
  const setRounding = useCourse((s) => s.setRounding)
  return (
    <div role="radiogroup" aria-label={`Rounding for mark ${mark.name}`} className="flex shrink-0 overflow-hidden rounded-md border border-neutral-300">
      {OPTIONS.map((o) => {
        const on = mark.rounding === o.value
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={on}
            aria-label={o.long}
            onClick={(e) => {
              e.stopPropagation()
              if (!on) setRounding(mark.id, o.value)
            }}
            className={`${compact ? 'h-9 w-9' : 'h-10 px-3'} text-sm font-medium ${on ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500'}`}
          >
            {compact ? o.short : o.long}
          </button>
        )
      })}
    </div>
  )
}
