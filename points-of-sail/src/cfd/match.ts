import type { Point } from '../sail'

/**
 * Matching the tunnel to the sailing model.
 *
 * The tunnel's sail is about 55 cells long, which puts it at a Reynolds number of a few thousand,
 * against about a million for a real dinghy sail. At that scale the boundary layer stays laminar
 * and lets go early: measured on a CPU copy of the tunnel, the flow over the model is attached up
 * to about 6°, starts to break away by 8–10° and is fully separated by 15°, where the app's model
 * (and a real sail) stays attached to about 24° and stalls past 30°. A solid wing section is worse
 * still at this scale (it separates even at 0–5°), and a finer grid barely moves the stall.
 *
 * So, as in a real wind tunnel, the model is run at matched flow conditions rather than the same
 * geometry: the air in the tunnel is turned a little toward the sail, so the model meets it at
 * the angle where it shows the same state as the full-size sail does at the real angle.
 */
const KNOTS: [real: number, model: number][] = [
  [0, 0],
  [24, 6.5],
  [30, 10],
  [45, 17],
  [90, 90],
]

/** The model's angle of attack (degrees) for the real one, 0–90. */
export function modelAttack(real: number): number {
  for (let k = 1; k < KNOTS.length; k++) {
    const [r0, m0] = KNOTS[k - 1]
    const [r1, m1] = KNOTS[k]
    if (real <= r1) return m0 + ((real - r0) / (r1 - r0)) * (m1 - m0)
  }
  return real
}

/** The tunnel's air: the apparent wind turned toward the sail's chord line, as `modelAttack` says. */
export function tunnelStream(stream: Point, sail: Point[]): Point {
  const a = sail[0]
  const b = sail[sail.length - 1]
  const c = { x: b.x - a.x, y: b.y - a.y }
  // Signed angle that turns the air onto the chord (or onto it reversed, if that's nearer).
  let s = (Math.atan2(stream.x * c.y - stream.y * c.x, stream.x * c.x + stream.y * c.y) * 180) / Math.PI
  if (Math.abs(s) > 90) s -= Math.sign(s) * 180
  const turn = (Math.sign(s) * (Math.abs(s) - modelAttack(Math.abs(s))) * Math.PI) / 180
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  return { x: stream.x * cos - stream.y * sin, y: stream.x * sin + stream.y * cos }
}
