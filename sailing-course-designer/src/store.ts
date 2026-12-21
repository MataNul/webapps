import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { WORLD_MIN } from './constants'
import { upwindVector } from './wind'
import { pavilionPoint, syncPavilion } from './beach'
import type { Course, Line, LineKind, Mark, Point, RoundingSetting } from './model'

const HISTORY_LIMIT = 100
const emptyCourse: Course = { startLine: null, marks: [], separateFinish: false, finishLine: null, windFrom: 0, beach: true, pavilionAt: 0, nameByRole: false }

/** A line square to the wind, committee boat on the starboard end (right, looking upwind). */
const lineAt = (c: Point, windFrom: number): Line => {
  const up = upwindVector(windFrom)
  const right = { x: -up.y, y: up.x }
  return {
    boat: { x: c.x + right.x * 80, y: c.y + right.y * 80 },
    pin: { x: c.x - right.x * 80, y: c.y - right.y * 80 },
  }
}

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
  setLine: (kind: LineKind, line: Line) => void
  setSeparateFinish: (on: boolean) => void
  /** Live update without history; pair with checkpoint(). */
  setWind: (windFrom: number) => void

  setBeach: (on: boolean) => void
  setNameByRole: (on: boolean) => void
  /** Use the safety pavilion (or the committee boat) as the non-pin end of a line. */
  setPavilionEnd: (kind: LineKind, on: boolean) => void
  /** Live update without history; pair with checkpoint(). */
  movePavilion: (along: number) => void

  addMark: (p: Point) => void
  /** Live update without history; pair with checkpoint(). */
  moveMark: (id: string, p: Point) => void
  setRounding: (id: string, rounding: RoundingSetting) => void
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

        placeStartLine: (c) => commit((course) => ({ ...course, startLine: lineAt(c, course.windFrom) })),
        removeStartLine: () => commit((c) => ({ ...c, startLine: null })),
        setLine: (kind, line) =>
          set((s) => ({ course: { ...s.course, [kind === 'start' ? 'startLine' : 'finishLine']: line } })),
        setSeparateFinish: (on) =>
          commit((c) => {
            if (!on) return { ...c, separateFinish: false }
            // New finish line: a little upwind of the start, or near the bottom if there is no start.
            const finishLine =
              c.finishLine ??
              (c.startLine
                ? (() => {
                    const up = upwindVector(c.windFrom)
                    const shift = (q: Point) => ({ x: q.x + up.x * 90, y: q.y + up.y * 90 })
                    return { boat: shift(c.startLine.boat), pin: shift(c.startLine.pin) }
                  })()
                : lineAt({ x: 0, y: WORLD_MIN / 2 - 160 }, c.windFrom))
            return { ...c, separateFinish: true, finishLine }
          }),
        setWind: (windFrom) => set((s) => ({ course: { ...s.course, windFrom: ((Math.round(windFrom) % 360) + 360) % 360 } })),

        setNameByRole: (nameByRole) => commit((c) => ({ ...c, nameByRole })),
        setBeach: (beach) => commit((c) => syncPavilion({ ...c, beach })),
        setPavilionEnd: (kind, on) =>
          commit((c) => {
            const key = kind === 'start' ? 'startLine' : 'finishLine'
            const line = c[key]
            const at = pavilionPoint(c)
            if (!line || !at) return c
            if (!on) {
              // Back to a committee boat where the pavilion was, nudged out onto the water.
              const { boat, pin } = line
              const len = Math.hypot(pin.x - boat.x, pin.y - boat.y) || 1
              const k = Math.min(40, len / 3) / len
              return { ...c, [key]: { boat: { x: boat.x + (pin.x - boat.x) * k, y: boat.y + (pin.y - boat.y) * k }, pin } }
            }
            return { ...c, [key]: { ...line, pavilion: true, boat: at } }
          }),
        movePavilion: (along) => set((s) => ({ course: syncPavilion({ ...s.course, pavilionAt: Math.round(along) }) })),

        addMark: (p) => {
          const id = newId()
          commit((c) => ({
            ...c,
            marks: [...c.marks, { id, name: nextMarkName(c.marks), rounding: 'auto', x: p.x, y: p.y }],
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
          // Keep the setting: wind, beach, pavilion and naming stay as they are.
          commit((c) => ({ ...emptyCourse, windFrom: c.windFrom, beach: c.beach, pavilionAt: c.pavilionAt, nameByRole: c.nameByRole }))
          set({ selectedId: null })
        },
      }
    },
    {
      name: 'sailing-course-designer',
      version: 6,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ course: s.course }),
      // Older courses lack newer fields: fill in defaults (finish on start line, wind from the top, beach along the bottom).
      migrate: (persisted, version) => {
        const old = (persisted as { course?: Partial<Course> } | undefined)?.course
        const course = { ...emptyCourse, ...old }
        // Version 4 had a beach side ('off' | 'north' | ...): now the beach is always at the bottom.
        if (version === 4) {
          const side = (old as { beach?: unknown } | undefined)?.beach
          return { course: syncPavilion({ ...course, beach: side !== 'off', pavilionAt: 0 }) }
        }
        return { course }
      },
    },
  ),
)
