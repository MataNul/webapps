import { forceBalance } from './forces'
import { sailShape } from './sail'
import { apparentWind, sailCoefficients, speedFromDrive } from './sailing'

/** The furthest the boom goes out (degrees), as in the simulation. */
const MAX_BOOM = 95

/**
 * The best speed the boat could hold on a heading (share of the wind speed), with the sail
 * trimmed to its best angle of attack, and that angle. Uses the same sail coefficients, apparent
 * wind (`apparent` × boat speed) and speed model as the simulation, so it's the speed you'd
 * settle at with perfect trim; worked out by iterating speed ⇄ apparent wind.
 */
export function potentialSpeed(heading: number, apparent: number): { v: number; attack: number } {
  const h = (heading * Math.PI) / 180
  const fwdW = { x: Math.sin(h), y: -Math.cos(h) }
  const stbdW = { x: Math.cos(h), y: Math.sin(h) }
  // Off the true wind (0..180): heading into the no-go zone the sail luffs (as in the simulation).
  const off = Math.abs(((((heading + 180) % 360) + 360) % 360) - 180)
  const nogo = Math.max(0, Math.min(1, (40 - off) / 8))
  let v = 0.3
  let best = 0
  for (let it = 0; it < 30; it++) {
    const stream = apparentWind(heading, apparent * v)
    const sp = Math.hypot(stream.x, stream.y) || 1
    const a = { x: stream.x / sp, y: stream.y / sp }
    // Apparent wind angle off the bow, and which side is leeward (the side the air blows to).
    const along = -(a.x * fwdW.x + a.y * fwdW.y)
    const sideways = a.x * stbdW.x + a.y * stbdW.y
    const awa = (Math.acos(Math.max(-1, Math.min(1, along))) * 180) / Math.PI
    const leeSide = sideways >= 0 ? 1 : -1
    const q = sp * sp
    let want = 0
    for (let attack = Math.max(8, Math.ceil(awa - MAX_BOOM)); attack <= Math.max(8, awa); attack += 1) {
      // Lift is square to the wind, toward the sail's leeward face (forward of the beam when
      // the wind is from aft of it).
      const boom = leeSide * (awa - attack)
      const n0 = sailShape(boom, 14, leeSide).leeward
      const n = { x: n0.x * Math.cos(h) - n0.y * Math.sin(h), y: n0.x * Math.sin(h) + n0.y * Math.cos(h) }
      let perp = { x: -a.y, y: a.x }
      if (perp.x * n.x + perp.y * n.y < 0) perp = { x: -perp.x, y: -perp.y }
      const raw = sailCoefficients(attack)
      const lift = raw.lift * (1 - nogo)
      const drag = raw.drag * (1 - nogo) + 0.05 * nogo
      const f = { x: (lift * perp.x + drag * a.x) * q, y: (lift * perp.y + drag * a.y) * q }
      const fb = forceBalance(f, heading, v)
      const w = Math.max(0, speedFromDrive(fb.effective))
      if (w > want) {
        want = w
        best = attack
      }
    }
    if (Math.abs(want - v) < 1e-4) {
      v = want
      break
    }
    v += (want - v) * 0.6
  }
  return { v, attack: best }
}

/** Potential speed every `step` degrees off the wind, 0..180 (starboard side; it's symmetric). */
export function polar(apparent: number, step = 5) {
  return Array.from({ length: Math.round(180 / step) + 1 }, (_, i) => {
    const twa = i * step
    return { twa, v: potentialSpeed(twa, apparent).v }
  })
}
