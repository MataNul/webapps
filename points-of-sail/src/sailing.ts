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

/** Boom angle off the centreline (0..85°): sheeted in close-hauled, eased to square on a run. */
export function boomEase(heading: number): number {
  const off = offWind(heading)
  if (off < 35) return 0
  return Math.max(5, Math.min(85, 8 + ((off - 45) / 135) * 77))
}

/**
 * The tack goes by the side the boom is on: boom to starboard is port tack. (Sailing by the
 * lee, the wind can briefly come over the same side as the boom; the tack still follows it.)
 */
export const tackName = (boomSide: number, heading: number) =>
  offWind(heading) < 2 ? 'Head to wind' : boomSide > 0 ? 'Port tack' : 'Starboard tack'
