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
export const BY_THE_LEE = 20

/**
 * How much the sail luffs from heading too close to the wind (0 drawing, 1 fully luffing), by
 * angle off the true wind: nothing through close-hauled, a flutter from 36°, half luffing at 33°
 * (the sail counts as luffing from there) and fully luffing by 30°. Kept tight so that sailing
 * close-hauled still feels like a hard-sheeted, drawing sail.
 */
export const noGoLuff = (off: number) => Math.max(0, Math.min(1, (36 - off) / 6))

/** The points of sail by angle off the wind (degrees), as in the course designer. */
export const POINTS_OF_SAIL = [
  { name: 'In irons', from: 0, to: 35, noGo: true },
  // Close-hauled and beam reach are narrow bands: sailing as close as the boat will go, and
  // square across the wind.
  { name: 'Close-hauled', from: 35, to: 40 },
  { name: 'Close reach', from: 40, to: 86 },
  { name: 'Beam reach', from: 86, to: 94 },
  { name: 'Broad reach', from: 94, to: 160 },
  { name: 'Run', from: 160, to: 180 },
] as const

export const pointOfSail = (heading: number) => {
  const off = offWind(heading)
  return POINTS_OF_SAIL.find((p) => off < p.to) ?? POINTS_OF_SAIL[POINTS_OF_SAIL.length - 1]
}

/**
 * Sail force coefficients by angle of attack (degrees), for a single soft sail: lift rises to
 * about 1.4 at 22° and holds there to 26° (the sail's deep entry and flat exit forgive a little
 * oversheeting), then it stalls and works more like a flat plate (lift falls, drag
 * grows to about 1.3 square to the wind). Luffing or backed (attack ≤ 0): no useful force.
 */
export function sailCoefficients(attack: number): { lift: number; drag: number } {
  if (attack <= 0) return { lift: 0, drag: 0.05 }
  const a = (attack * Math.PI) / 180
  if (attack <= 22) return { lift: 1.4 * (attack / 22), drag: 0.05 + 0.25 * (attack / 22) ** 2 }
  // The deep entry and flat exit keep the air attached a few degrees longer: lift holds to 26°.
  if (attack <= 26) return { lift: 1.4, drag: 0.3 + 0.03 * (attack - 22) }
  return { lift: Math.max(0, 1.1 * Math.sin(2 * a)), drag: 0.1 + 1.2 * Math.sin(a) ** 2 }
}

/** Planing: above this speed (share of the wind speed) the hull lifts onto the water. */
export const PLANE_SPEED = 0.45
/** How fast the drag grows with speed once planing (far gentler than the speed² below it). */
export const PLANE_SLOPE = 2
const PLANE_DRAG = (PLANE_SPEED / 0.526) ** 2

/**
 * The hull's drag at a speed (share of the wind speed). In the water (displacement) it grows with
 * speed², steeply; once the boat is fast enough to plane, the hull rides up on its bow wave and
 * the drag only grows gently, so a little more drive buys a lot more speed.
 */
export const hullDrag = (v: number) => {
  const s = Math.abs(v)
  return s <= PLANE_SPEED ? (s / 0.526) ** 2 : PLANE_DRAG + PLANE_SLOPE * (s - PLANE_SPEED)
}

/**
 * Boat speed (share of the wind speed) the forward drive can hold against the hull's drag (the
 * inverse of hullDrag): the square root of the drive in the water, then much faster once planing.
 */
export const speedFromDrive = (drive: number) => {
  // A backed sail drives the boat astern, slowly (no planing backwards).
  if (drive < 0) return Math.max(-0.1, -0.526 * Math.sqrt(-drive))
  const v = drive <= PLANE_DRAG ? 0.526 * Math.sqrt(drive) : PLANE_SPEED + (drive - PLANE_DRAG) / PLANE_SLOPE
  return Math.min(1, v)
}

/** Wind speed (knots) the readout assumes, to show the boat speed in knots. */
export const WIND_KNOTS = 12

/**
 * The apparent wind: the air the boat (and its sail) actually feels, the true wind from the north
 * minus the boat's own motion (speed `v`, a share of the wind speed). A flow vector on screen
 * (y down), true wind speed 1.
 */
export function apparentWind(heading: number, v = 0): { x: number; y: number } {
  const t = (heading * Math.PI) / 180
  return { x: -Math.sin(t) * v, y: 1 + Math.cos(t) * v }
}

/**
 * Angle between the bow and where the apparent wind comes from (0..180°), for a boat speed `v`
 * (share of the wind speed; 0 is the true wind alone).
 */
export function apparentAngle(heading: number, v = 0): number {
  const a = apparentWind(heading, v)
  const from = (Math.atan2(-a.x, a.y) * 180) / Math.PI
  return Math.abs(wrap(from - heading))
}

/** How much of the boat's own speed goes into the apparent wind: the slider's range. */
export const APPARENT_MAX = 2

/** The angle of attack a well-trimmed sail keeps to the apparent wind. */
export const IDEAL_ATTACK = 20

/**
 * Boom angle off the centreline (0..85°) for the best trim: the sail at a steady angle to the
 * wind, so sheeted in close-hauled and eased out to square on a run. In the no-go zone
 * the sail can't fill: it lines up with the wind and flaps.
 */
export function boomEase(heading: number, speed = 0): number {
  const awa = apparentAngle(heading, speed)
  // Sheet in to the ideal attack, hard in close-hauled; heading up into the no-go zone the boom
  // stays hard in and the sail luffs.
  return Math.max(0, Math.min(85, Math.max(awa - IDEAL_ATTACK, Math.min(awa, 8))))
}

export type FlowState = 'luffing' | 'attached' | 'stalled' | 'backed'

/**
 * How the air flows over the sail, from its angle of attack: too small (or the wind on the
 * wrong side) and the sail luffs; a little and the flow stays attached (smooth, laminar) and
 * the sail lifts; too much and it stalls, breaking away into a turbulent wake.
 */
export function flowState(attack: number): FlowState {
  // Wind on the wrong side of the sail, from the luff (from the leech is sailing by the lee).
  if (attack < -6 && attack > -90) return 'backed'
  if (attack < 4) return 'luffing'
  if (attack <= 30) return 'attached'
  return 'stalled'
}

export const FLOW_TEXT: Record<FlowState, { name: string; what: string }> = {
  luffing: { name: 'Luffing', what: 'Sail flapping, no drive. Sheet in.' },
  attached: { name: 'Attached flow', what: 'Smooth (laminar) flow round the sail: it lifts.' },
  stalled: { name: 'Stalled', what: 'Flow breaks away into a turbulent wake.' },
  backed: { name: 'Backed', what: 'Wind on the wrong side: the sail fills backwards and pushes the boat back.' },
}

/**
 * The tack goes by the side the boom is on: boom to starboard is port tack. (Sailing by the
 * lee, the wind can briefly come over the same side as the boom; the tack still follows it.)
 */
export const tackName = (boomSide: number, heading: number) =>
  offWind(heading) < 2 ? 'Head to wind' : boomSide > 0 ? 'Port tack' : 'Starboard tack'
