import { hullDrag } from './sailing'

/** Induced drag per side force² (see forceBalance). */
const INDUCED = 0.25

/** Boat-frame vectors: x to starboard, y forward. */
export type BoatVec = { x: number; y: number }

/**
 * The force balance on the boat, in the boat's frame (x starboard, y forward), from the sail's
 * total force (world, y down) and the boat speed (share of the wind speed):
 * - `sail`: the sail's force, its `drive` along the boat and `side` across it.
 * - `leeway` (degrees) and `track`: a theoretical leeway, worked out from the side force and the
 *   speed (the boat here doesn't really slide sideways), and the direction it actually goes.
 * - `lift`: the daggerboard's lift, square to the water flowing past it, just enough to cancel
 *   the sail's push across the track. It leans forward by the leeway angle.
 * - `drag`: the hull and board's drag, straight back along the track, growing with speed²
 *   (the inverse of `speedFromDrive`).
 * - `thrust`: the sail's force along the track, what drives the boat forward (always there
 *   while the sail draws), against the drag.
 * - `net`: thrust minus drag, along the track. Positive while the boat speeds up, about zero at
 *   a steady speed (thrust and drag balance), negative while it slows.
 */
export function forceBalance(force: BoatVec, heading: number, boatV: number) {
  const h = (heading * Math.PI) / 180
  // World (y down) to boat frame.
  const fwdW = { x: Math.sin(h), y: -Math.cos(h) }
  const stbdW = { x: Math.cos(h), y: Math.sin(h) }
  const sail = { x: force.x * stbdW.x + force.y * stbdW.y, y: force.x * fwdW.x + force.y * fwdW.y }
  const v = Math.max(0, boatV)
  const leeway = v > 0.02 ? Math.min(12, (2 * Math.abs(sail.x)) / Math.max(0.15, v) ** 2) : 0
  const lee = sail.x >= 0 ? 1 : -1
  const lw = (leeway * Math.PI) / 180
  const track = { x: lee * Math.sin(lw), y: Math.cos(lw) }
  // Square to the track, toward windward.
  const across = { x: -lee * track.y, y: lee * track.x }
  const push = sail.x * across.x + sail.y * across.y
  const lift = { x: -across.x * push, y: -across.y * push }
  // Resistance: the hull's drag, growing with speed², plus the induced drag of resisting the
  // side force (the board's lift costs drag, and the boat heels), growing with side force².
  // That's what makes a boat slow close-hauled, where the side force is big, and fastest on a
  // broad reach.
  const hull = hullDrag(v)
  const induced = INDUCED * sail.x * sail.x
  const dragMag = hull + induced
  const drag = { x: -track.x * dragMag, y: -track.y * dragMag }
  const net = { x: sail.x + lift.x + drag.x, y: sail.y + lift.y + drag.y }
  const thrust = sail.x * track.x + sail.y * track.y
  // The drive left for the hull to push against: what sets the speed (see speedFromDrive).
  const effective = thrust > 0 ? Math.max(0, thrust - induced) : thrust
  return { sail, drive: sail.y, side: sail.x, leeway, track, lift, drag, dragMag, hullDrag: hull, induced, effective, net, thrust, netThrust: thrust - dragMag }
}

/** Boat frame to world (y down) for a heading. */
export function toWorld(v: BoatVec, heading: number) {
  const h = (heading * Math.PI) / 180
  return { x: v.y * Math.sin(h) + v.x * Math.cos(h), y: -v.y * Math.cos(h) + v.x * Math.sin(h) }
}
