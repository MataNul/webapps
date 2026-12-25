/** Yaw moment (screen units) below which the boat counts as balanced. */
export const BALANCED = 4
export const LEE_COLOR = '#295c9e'

/**
 * Turning tendency (rounding up into the wind or bearing away) for a yaw moment `m` (+ turns
 * the bow clockwise on screen) at heading `h` (wrapped to -180..180).
 */
export function helmTendency(m: number, h: number): 'weather' | 'lee' | 'balanced' {
  if (Math.abs(m) < BALANCED) return 'balanced'
  // Clockwise increases the heading: away from the wind on the right of north, toward it on the left.
  return (m > 0) === (h < 0) ? 'weather' : 'lee'
}
