import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Mark } from '../model'
import { displayNames, gybeMarks } from '../roles'
import { useCourse } from '../store'
import { RoundingToggle } from './RoundingToggle'
import { BuoyIcon, ButtonHint } from './ToolbarIcons'

export function MarkPanel({ onClose }: { onClose: () => void }) {
  const marks = useCourse((s) => s.course.marks)
  const hasStart = useCourse((s) => s.course.startLine !== null)
  const separateFinish = useCourse((s) => s.course.separateFinish)
  const beach = useCourse((s) => s.course.beach)
  const nameByRole = useCourse((s) => s.course.nameByRole)
  const course = useCourse((s) => s.course)
  const names = displayNames(course)
  const gybes = gybeMarks(course)
  const legStyle = useCourse((s) => (s.course.octilinear ? 'octilinear' : s.course.straightLegs ? 'straight' : 'curved'))
  const { reorderMarks, clearCourse, setSeparateFinish, setBeach, setNameByRole, setLegStyle } = useCourse.getState()

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = marks.findIndex((m) => m.id === active.id)
    const to = marks.findIndex((m) => m.id === over.id)
    reorderMarks(from, to)
  }

  return (
    <div className="flex h-full flex-col bg-white text-neutral-900">
      <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
        <h2 className="text-sm font-semibold">Course order</h2>
        <button className="rounded-md px-3 py-2 text-sm font-medium md:hidden" onClick={onClose}>
          Done
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {hasStart && <div className="mb-2 px-3 py-1 text-xs tracking-widest text-neutral-500">START</div>}
        {marks.length === 0 ? (
          <p className="px-1 py-4 text-sm text-neutral-500">No marks yet. Tap <ButtonHint icon={<BuoyIcon done={false} />} label="+ Mark" />, then tap the water to place marks.</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={marks.map((m) => m.id)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {marks.map((m, i) => (
                  <MarkRow key={m.id} mark={m} index={i} name={names[m.id]} gybe={gybes.has(m.id)} />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}

        <div className="mt-4 space-y-2 px-1">
          <div className="px-2 text-xs tracking-widest text-neutral-500">FINISH</div>
          <div role="radiogroup" aria-label="Finish line" className="flex overflow-hidden rounded-md border border-neutral-300">
            {[
              { on: false, label: 'Same as start' },
              { on: true, label: 'Separate' },
            ].map((o) => {
              const active = separateFinish === o.on
              return (
                <button
                  key={o.label}
                  role="radio"
                  aria-checked={active}
                  onClick={() => !active && setSeparateFinish(o.on)}
                  className={`h-10 flex-1 px-2 text-sm font-medium whitespace-nowrap ${active ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500'}`}
                >
                  {o.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-6 space-y-2 px-1">
          <div className="px-2 text-xs tracking-widest text-neutral-500">MARK NAMES</div>
          <Segmented
            label="Mark names"
            value={nameByRole ? 'role' : 'number'}
            onChange={(v) => setNameByRole(v === 'role')}
            options={[
              { value: 'number', label: 'Numbers' },
              { value: 'role', label: 'By role' },
            ]}
          />
        </div>

        <div className="mt-6 space-y-2 px-1">
          <div className="px-2 text-xs tracking-widest text-neutral-500">LEGS</div>
          <Segmented
            label="Legs"
            value={legStyle}
            onChange={(v) => setLegStyle(v as 'curved' | 'straight' | 'octilinear')}
            options={[
              { value: 'curved', label: 'Curved' },
              { value: 'straight', label: 'Straight' },
              { value: 'octilinear', label: '45°' },
            ]}
          />
        </div>

        <div className="mt-6 space-y-2 px-1">
          <div className="px-2 text-xs tracking-widest text-neutral-500">BEACH</div>
          <Segmented
            label="Beach"
            value={beach ? 'on' : 'off'}
            onChange={(v) => setBeach(v === 'on')}
            options={[
              { value: 'on', label: 'Beach' },
              { value: 'off', label: 'Open water' },
            ]}
          />
        </div>
      </div>

      {(marks.length > 0 || hasStart) && (
        <div className="border-t border-neutral-200 p-3">
          <button
            className="w-full rounded-md px-3 py-2 text-sm text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            onClick={() => window.confirm('Clear the whole course?') && clearCourse()}
          >
            Clear course
          </button>
        </div>
      )}
    </div>
  )
}

function MarkRow({ mark, index, name, gybe }: { mark: Mark; index: number; name: string; gybe: boolean }) {
  const selected = useCourse((s) => s.selectedId === mark.id)
  const { select, renameMark, deleteMark } = useCourse.getState()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: mark.id,
  })
  const commitName = (input: HTMLInputElement) => {
    const trimmed = input.value.trim()
    // Emptying the name gives the mark back its automatic (numbered / role) name.
    if (!trimmed) {
      if (!/^\d+$/.test(mark.name)) renameMark(mark.id, String(index + 1))
      input.value = name
    } else if (trimmed !== name) renameMark(mark.id, trimmed)
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onClick={() => select(mark.id)}
      className={`flex items-center gap-1 rounded-md border bg-white px-1 py-1 ${
        selected ? 'border-neutral-900' : 'border-neutral-200'
      } ${isDragging ? 'relative z-10 shadow-md' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder mark ${mark.name}`}
        className="flex h-10 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-neutral-400"
      >
        <svg width="14" height="20" viewBox="0 0 14 20" fill="currentColor" aria-hidden>
          {[3, 10, 17].map((y) => (
            <g key={y}>
              <circle cx="3.5" cy={y} r="1.8" />
              <circle cx="10.5" cy={y} r="1.8" />
            </g>
          ))}
        </svg>
      </button>
      <span className="w-4 shrink-0 text-right text-xs text-neutral-500">{index + 1}.</span>
      <input
        key={name}
        defaultValue={name}
        onBlur={(e) => commitName(e.currentTarget)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label="Mark name"
        className="min-w-0 flex-1 rounded border border-transparent px-1 py-2 text-base hover:border-neutral-200 focus:border-neutral-900 focus:outline-none"
      />
      {gybe && <GybeIcon />}
      <RoundingToggle mark={mark} compact />
      <button
        aria-label={`Delete mark ${mark.name}`}
        onClick={(e) => {
          e.stopPropagation()
          deleteMark(mark.id)
        }}
        className="flex h-10 w-7 shrink-0 items-center justify-center rounded text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    </li>
  )
}

function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex overflow-hidden rounded-md border border-neutral-300">
      {options.map((o) => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => !active && onChange(o.value)}
            className={`h-10 flex-1 px-2 text-sm font-medium whitespace-nowrap ${active ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-500'}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}


/** Small circled G: this mark is rounded with a gybe. */
export function GybeIcon() {
  return (
    <span
      title="Rounded with a gybe"
      aria-label="Rounded with a gybe"
      className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#8b1a1a] text-[10px] font-bold text-[#8b1a1a]"
    >
      G
    </span>
  )
}
