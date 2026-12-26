import type { ReactNode } from 'react'
import { TUTORIAL, type TutorialStep } from '../tutorial'

type Props = {
  step: TutorialStep
  index: number
  ticked: boolean
  /** How far through holding the goal (0..1). */
  progress?: number
  visited: string[]
  onNext: () => void
  onBack: () => void
  onSkip: () => void
  onFinish: () => void
  onPushOut: () => void
  className?: string
  /** Debugging tools, shown under the card. */
  debug?: ReactNode
}

/** The tutorial's card: where it's up to, what to do, and a tick when it's done. */
export function TutorialCard({ step, index, ticked, progress = 0, visited, onNext, onBack, onSkip, onFinish, onPushOut, className = '', debug }: Props) {
  const total = TUTORIAL.length
  const act = step.button?.action
  return (
    <div className={`pointer-events-auto rounded-lg border border-neutral-200 bg-white/95 p-3 text-sm text-neutral-700 shadow-lg ${className}`} role="dialog" aria-label="Tutorial">
      <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
        <span>
          Tutorial · part {step.part} · {index + 1} / {total}
        </span>
        <button type="button" onClick={onSkip} className="ml-auto rounded px-1.5 py-0.5 font-medium tracking-normal normal-case hover:bg-neutral-100">
          Skip tutorial
        </button>
      </div>
      {/* Progress: a bar per step */}
      <div className="mb-2 flex gap-0.5" aria-hidden>
        {TUTORIAL.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < index || (i === index && ticked) ? 'bg-neutral-900' : i === index ? 'bg-neutral-400' : 'bg-neutral-200'}`} />
        ))}
      </div>
      <div className="flex items-center gap-2 text-base font-semibold text-neutral-900">
        {step.title}
        {ticked && (
          <span className="inline-flex size-5 items-center justify-center rounded-full bg-green-700 text-xs text-white" aria-label="Done">
            ✓
          </span>
        )}
      </div>
      <p className="mt-1 leading-snug">
        {/* **bold** in the text */}
        {step.text.split('**').map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-neutral-900">{part}</strong> : part))}
      </p>
      {/* Holding the goal: a bar fills, so it's clear it has registered. */}
      {!ticked && progress > 0 && (step.hold ?? 0) > 0 && (
        <div className="mt-2 flex items-center gap-2 text-xs font-medium text-green-800">
          Hold it…
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200">
            <span className="block h-full rounded-full bg-green-700" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
        </div>
      )}
      {step.checklist && (
        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5">
          {step.checklist.map((name) => {
            const on = visited.includes(name)
            return (
              <li key={name} className={`flex items-center gap-1.5 ${on ? 'font-medium text-neutral-900' : 'text-neutral-500'}`}>
                <span className={`inline-flex size-4 items-center justify-center rounded-full border text-[10px] ${on ? 'border-green-700 bg-green-700 text-white' : 'border-neutral-300'}`}>{on ? '✓' : ''}</span>
                {name}
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-2 flex items-center gap-2">
        {index > 0 && (
          <button type="button" onClick={onBack} className="rounded-md px-2 py-1 text-neutral-600 hover:bg-neutral-100">
            ← Back
          </button>
        )}
        {step.button && (
          <button
            type="button"
            onClick={act === 'next' ? onNext : act === 'finish' ? onFinish : onPushOut}
            className="ml-auto rounded-md border border-neutral-900 bg-neutral-900 px-3 py-1 font-medium text-white"
          >
            {step.button.label}
          </button>
        )}
      </div>
      {debug}
    </div>
  )
}
