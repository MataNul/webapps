/**
 * Sailing maths for the visualiser. Angles are in degrees, clockwise from north (up on the
 * screen). The wind always blows from north, so a heading is also the angle to the wind.
 */

/** Wrap an angle to -180..180. */
export const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

/** How far off the wind the boat is heading (0 = head to wind, 180 = dead downwind). */
export const offWind = (heading: number) => Math.abs(wrap(heading))

/** +1: the wind comes over the port side (heading east of the wind); -1: over starboard. */
export const windSide = (heading: number) => (wrap(heading) >= 0 ? 1 : -1)

/** How far past dead downwind the boat may sail "by the lee" before the boom gybes across. */
export const BY_THE_LEE = 8

/** The points of sail by angle off the wind (degrees), as in the course designer. */
export const POINTS_OF_SAIL = [
  { name: 'In irons', from: 0, to: 35, noGo: true },
  { name: 'Close-hauled', from: 35, to: 60 },
  { name: 'Close reach', from: 60, to: 80 },
  { name: 'Beam reach', from: 80, to: 105 },
  { name: 'Broad reach', from: 105, to: 160 },
  { name: 'Run', from: 160, to: 180 },
] as const

export const pointOfSail = (heading: number) => {
  const off = offWind(heading)
  return POINTS_OF_SAIL.find((p) => off < p.to) ?? POINTS_OF_SAIL[POINTS_OF_SAIL.length - 1]
}

/**
 * Boat speed as a share of the wind speed, by angle off the wind: nothing in the no-go zone,
 * fastest on a beam reach, slower running. A rough dinghy polar, enough for the apparent wind.
 */
export function boatSpeed(heading: number): number {
  const off = offWind(heading)
  if (off < 35) return 0
  if (off < 90) return 0.6 * Math.sin((((off - 35) / 55) * Math.PI) / 2)
  return 0.6 - ((off - 90) / 90) * 0.15
}

/**
 * The apparent wind: the air the boat (and its sail) actually feels, the true wind from the north
 * minus the boat's own motion. A flow vector on screen (y down), true wind speed 1.
 */
export function apparentWind(heading: number): { x: number; y: number } {
  const t = (heading * Math.PI) / 180
  const v = boatSpeed(heading)
  return { x: -Math.sin(t) * v, y: 1 + Math.cos(t) * v }
}

/** Angle between the bow and where the apparent wind comes from (0..180°). */
export function apparentAngle(heading: number): number {
  const a = apparentWind(heading)
  const from = (Math.atan2(-a.x, a.y) * 180) / Math.PI
  return Math.abs(wrap(from - heading))
}

/**
 * The wind the sail and the flow views use. For now the true wind from the north (as if the
 * boat stood still); `apparentWind` above is kept for when the boat's own speed is added back.
 */
export const flowWind = (): { x: number; y: number } => ({ x: 0, y: 1 })

/** The angle of attack a well-trimmed sail keeps to the apparent wind. */
export const IDEAL_ATTACK = 20

/**
 * Boom angle off the centreline (0..85°) for the best trim: the sail at a steady angle to the
 * wind, so sheeted in close-hauled and eased out to square on a run. In the no-go zone
 * the sail can't fill: it lines up with the wind and flaps.
 */
export function boomEase(heading: number): number {
  const awa = offWind(heading)
  if (awa < 35) return awa
  return Math.max(0, Math.min(85, awa - IDEAL_ATTACK))
}

export type FlowState = 'luffing' | 'attached' | 'stalled'

/**
 * How the air flows over the sail, from its angle of attack: too small (or the wind on the
 * wrong side) and the sail luffs; a little and the flow stays attached (smooth, laminar) and
 * the sail lifts; too much and it stalls, breaking away into a turbulent wake.
 */
export function flowState(attack: number): FlowState {
  if (attack < 4) return 'luffing'
  if (attack <= 27) return 'attached'
  return 'stalled'
}

export const FLOW_TEXT: Record<FlowState, { name: string; what: string }> = {
  luffing: { name: 'Luffing', what: 'Sail flapping, no drive. Sheet in.' },
  attached: { name: 'Attached flow', what: 'Smooth (laminar) flow round the sail: it lifts.' },
  stalled: { name: 'Stalled', what: 'Flow breaks away into a turbulent wake.' },
}

/**
 * The tack goes by the side the boom is on: boom to starboard is port tack. (Sailing by the
 * lee, the wind can briefly come over the same side as the boom; the tack still follows it.)
 */
export const tackName = (boomSide: number, heading: number) =>
  offWind(heading) < 2 ? 'Head to wind' : boomSide > 0 ? 'Port tack' : 'Starboard tack'
