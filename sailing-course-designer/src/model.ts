export type Point = { x: number; y: number }

/** Port = keep the mark on your left (port) side; starboard = on your right. */
export type Rounding = 'port' | 'starboard'
/** What the user chose: a fixed side, or 'auto' (follow the turn so there is no loop). */
export type RoundingSetting = Rounding | 'auto'

export type Mark = Point & {
  id: string
  name: string
  /** For a gate: port = go round the left-hand gate mark, starboard = the right-hand one. */
  rounding: RoundingSetting
  /** A gate: two marks at (x, y) ± gate. Boats sail between them and round either one. */
  gate?: Point
}

/** The two marks of a gate (or null for a single mark). */
export const gateEnds = (m: Mark): [Point, Point] | null =>
  m.gate ? [{ x: m.x + m.gate.x, y: m.y + m.gate.y }, { x: m.x - m.gate.x, y: m.y - m.gate.y }] : null

/** A start or finish line between the committee boat end and the pin end. */
export type Line = {
  boat: Point
  pin: Point
  /** The non-pin end is the safety pavilion on the beach (boat then follows the pavilion). */
  pavilion?: boolean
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
  /**
   * Direction the wind blows from, degrees clockwise from the top of the screen. That is
   * north without the beach; with the beach on, the top of the screen faces south.
   */
  windFrom: number
  /** Beach along the bottom of the screen (looking out to sea, top = south). */
  beach: boolean
  /** Position of the safety pavilion along the shoreline (world x). */
  pavilionAt: number
  /** Name numbered marks by their role (Windward, Spreader, Gybe mark, Leeward). */
  nameByRole: boolean
  /** How the pin end is rounded when the course laps round it (single mark). */
  pinRounding: RoundingSetting
  /** Which side the pin is kept on when crossing the start line (when not lapping the pin). */
  startSide?: RoundingSetting
  /** Straighten the legs: cross the start and finish lines where the first and last legs run
   * straight to and from their marks, instead of curving from the middle of the line. */
  straightLegs?: boolean
  /** 45° mode: legs run only horizontally, vertically or at 45° on screen, with rounded bends. */
  octilinear?: boolean
}

/** The line boats finish on, or null when there is none. */
export const finishOf = (c: Course): Line | null => (c.separateFinish ? c.finishLine : c.startLine)
