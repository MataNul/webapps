export type Point = { x: number; y: number }

/** Port = keep the mark on your left (port) side; starboard = on your right. */
export type Rounding = 'port' | 'starboard'

export type Mark = Point & {
  id: string
  name: string
  rounding: Rounding
}

/** Start line between the committee boat end and the pin end. */
export type StartLine = {
  boat: Point
  pin: Point
}

export type Course = {
  startLine: StartLine | null
  /** Marks in sailing order. */
  marks: Mark[]
}
