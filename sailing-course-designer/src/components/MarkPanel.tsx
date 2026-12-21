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
import { useCourse } from '../store'
import { RoundingToggle } from './RoundingToggle'

export function MarkPanel({ onClose }: { onClose: () => void }) {
  const marks = useCourse((s) => s.course.marks)
  const hasStart = useCourse((s) => s.course.startLine !== null)
  const { reorderMarks, clearCourse } = useCourse.getState()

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
    <div className="flex h-full flex-col bg-white text-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">Course order</h2>
        <button className="rounded-lg px-3 py-2 text-sm font-medium text-sky-700 md:hidden" onClick={onClose}>
          Done
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {hasStart && <div className="mb-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium">Start</div>}
        {marks.length === 0 ? (
          <p className="px-1 py-4 text-sm text-slate-500">No marks yet. Tap “+ Mark”, then tap the water to place marks.</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={marks.map((m) => m.id)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {marks.map((m, i) => (
                  <MarkRow key={m.id} mark={m} index={i} />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {(marks.length > 0 || hasStart) && (
        <div className="border-t border-slate-200 p-3">
          <button
            className="w-full rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            onClick={() => window.confirm('Clear the whole course?') && clearCourse()}
          >
            Clear course
          </button>
        </div>
      )}
    </div>
  )
}

function MarkRow({ mark, index }: { mark: Mark; index: number }) {
  const selected = useCourse((s) => s.selectedId === mark.id)
  const { select, renameMark, deleteMark } = useCourse.getState()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: mark.id,
  })
  const commitName = (input: HTMLInputElement) => {
    const trimmed = input.value.trim()
    if (trimmed && trimmed !== mark.name) renameMark(mark.id, trimmed)
    else input.value = mark.name
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onClick={() => select(mark.id)}
      className={`flex items-center gap-2 rounded-lg border bg-white px-2 py-1.5 ${
        selected ? 'border-blue-500 ring-2 ring-blue-200' : 'border-slate-200'
      } ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder mark ${mark.name}`}
        className="flex h-10 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-slate-400"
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
      <span className="w-5 shrink-0 text-right text-xs text-slate-500">{index + 1}.</span>
      <input
        key={mark.name}
        defaultValue={mark.name}
        onBlur={(e) => commitName(e.currentTarget)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        aria-label="Mark name"
        className="min-w-0 flex-1 rounded-md border border-transparent px-2 py-2 text-base font-medium hover:border-slate-200 focus:border-blue-400 focus:outline-none"
      />
      <RoundingToggle mark={mark} compact />
      <button
        aria-label={`Delete mark ${mark.name}`}
        onClick={(e) => {
          e.stopPropagation()
          deleteMark(mark.id)
        }}
        className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    </li>
  )
}
