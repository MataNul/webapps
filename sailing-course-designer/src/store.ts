import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import type { Course, Mark, Point, Rounding, StartLine } from './model'

const HISTORY_LIMIT = 100
const emptyCourse: Course = { startLine: null, marks: [] }

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

function nextMarkName(marks: Mark[]): string {
  const numbers = marks.map((m) => Number.parseInt(m.name, 10)).filter((n) => Number.isFinite(n))
  return String(numbers.length ? Math.max(...numbers) + 1 : 1)
}

// localStorage can be unavailable (private mode, sandboxed frames): fall back to memory.
const memory = new Map<string, string>()
const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return memory.get(k) ?? null
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch {
      memory.set(k, v)
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k)
    } catch {
      memory.delete(k)
    }
  },
}

type State = {
  course: Course
  past: Course[]
  future: Course[]
  selectedId: string | null

  /** Save the current course to undo history (call once before a live edit such as a drag). */
  checkpoint: () => void
  undo: () => void
  redo: () => void
  select: (id: string | null) => void

  placeStartLine: (center: Point) => void
  removeStartLine: () => void
  /** Live update without history; pair with checkpoint(). */
  setStartLine: (line: StartLine) => void

  addMark: (p: Point) => void
  /** Live update without history; pair with checkpoint(). */
  moveMark: (id: string, p: Point) => void
  setRounding: (id: string, rounding: Rounding) => void
  renameMark: (id: string, name: string) => void
  deleteMark: (id: string) => void
  reorderMarks: (fromIndex: number, toIndex: number) => void
  clearCourse: () => void
}

export const useCourse = create<State>()(
  persist(
    (set, get) => {
      const commit = (update: (c: Course) => Course) => {
        const { course, past } = get()
        set({ course: update(course), past: [...past, course].slice(-HISTORY_LIMIT), future: [] })
      }
      const updateMark = (id: string, patch: Partial<Mark>) =>
        commit((c) => ({ ...c, marks: c.marks.map((m) => (m.id === id ? { ...m, ...patch } : m)) }))

      return {
        course: emptyCourse,
        past: [],
        future: [],
        selectedId: null,

        checkpoint: () => commit((c) => c),
        undo: () => {
          const { past, course, future } = get()
          if (!past.length) return
          set({ course: past[past.length - 1], past: past.slice(0, -1), future: [course, ...future] })
        },
        redo: () => {
          const { past, course, future } = get()
          if (!future.length) return
          set({ course: future[0], past: [...past, course], future: future.slice(1) })
        },
        select: (selectedId) => set({ selectedId }),

        placeStartLine: (c) =>
          commit((course) => ({
            ...course,
            // Committee boat on the right (starboard) end, pin on the left.
            startLine: { boat: { x: c.x + 80, y: c.y }, pin: { x: c.x - 80, y: c.y } },
          })),
        removeStartLine: () => commit((c) => ({ ...c, startLine: null })),
        setStartLine: (startLine) => set((s) => ({ course: { ...s.course, startLine } })),

        addMark: (p) => {
          const id = newId()
          commit((c) => ({
            ...c,
            marks: [...c.marks, { id, name: nextMarkName(c.marks), rounding: 'port', x: p.x, y: p.y }],
          }))
          set({ selectedId: id })
        },
        moveMark: (id, p) =>
          set((s) => ({
            course: { ...s.course, marks: s.course.marks.map((m) => (m.id === id ? { ...m, x: p.x, y: p.y } : m)) },
          })),
        setRounding: (id, rounding) => updateMark(id, { rounding }),
        renameMark: (id, name) => updateMark(id, { name }),
        deleteMark: (id) => {
          commit((c) => ({ ...c, marks: c.marks.filter((m) => m.id !== id) }))
          if (get().selectedId === id) set({ selectedId: null })
        },
        reorderMarks: (from, to) =>
          commit((c) => {
            const marks = [...c.marks]
            const [moved] = marks.splice(from, 1)
            marks.splice(to, 0, moved)
            return { ...c, marks }
          }),
        clearCourse: () => {
          commit(() => emptyCourse)
          set({ selectedId: null })
        },
      }
    },
    {
      name: 'sailing-course-designer',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ course: s.course }),
    },
  ),
)
