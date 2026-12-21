import type { Mark, Rounding } from '../model'
import { useCourse } from '../store'

const OPTIONS: { value: Rounding; short: string; long: string; active: string }[] = [
  { value: 'port', short: 'P', long: 'Port', active: 'bg-red-600 text-white' },
  { value: 'starboard', short: 'S', long: 'Starboard', active: 'bg-green-600 text-white' },
]

export function RoundingToggle({ mark, compact = false }: { mark: Mark; compact?: boolean }) {
  const setRounding = useCourse((s) => s.setRounding)
  return (
    <div role="radiogroup" aria-label={`Rounding for mark ${mark.name}`} className="flex shrink-0 overflow-hidden rounded-md border border-slate-300">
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
            className={`${compact ? 'h-10 w-9' : 'h-10 px-3'} text-sm font-semibold ${on ? o.active : 'bg-white text-slate-600'}`}
          >
            {compact ? o.short : o.long}
          </button>
        )
      })}
    </div>
  )
}
