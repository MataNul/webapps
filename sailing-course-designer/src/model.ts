export type Point = { x: number; y: number }

/** Port = keep the mark on your left (port) side; starboard = on your right. */
export type Rounding = 'port' | 'starboard'
/** What the user chose: a fixed side, or 'auto' (follow the turn so there is no loop). */
export type RoundingSetting = Rounding | 'auto'

export type Mark = Point & {
  id: string
  name: string
  rounding: RoundingSetting
}

/** A start or finish line between the committee boat end and the pin end. */
export type Line = {
  boat: Point
  pin: Point
}

export type LineKind = 'start' | 'finish'

export type Course = {
  startLine: Line | null
  /** Marks in sailing order. */
  marks: Mark[]
  /** When false, the start line is also the finish line. */
  separateFinish: boolean
  /** Separate finish line; kept while separateFinish is off so toggling back restores it. */
  finishLine: Line | null
  /** Direction the wind blows from, degrees clockwise from north (screen up). */
  windFrom: number
}

/** The line boats finish on, or null when there is none. */
export const finishOf = (c: Course): Line | null => (c.separateFinish ? c.finishLine : c.startLine)
