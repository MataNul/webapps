import { sailShape } from '../sail'
import { COLORS } from '../theme'

/** Boat units: bow at y = -100, transom at y = +100 (bow up), starboard to the right (+x). */
export const HULL_LENGTH = 200

const HULL =
  'M 0 -100 C 24 -80 38 -40 38 10 C 38 50 34 80 32 100 L -32 100 C -34 80 -38 50 -38 10 C -38 -40 -24 -80 0 -100 Z'
const COCKPIT =
  'M 0 -30 C 14 -30 28 -18 30 10 C 31 46 29 74 27 92 L -27 92 C -29 74 -31 46 -30 10 C -28 -18 -14 -30 0 -30 Z'

export type DinghyPose = {
  /** Degrees clockwise from north. */
  heading: number
  /** Boom angle off the centreline, degrees; + is out to starboard. */
  boom: number
  /** Depth of the sail's belly (boat units, to leeward); negative or tiny while luffing. */
  draft: number
  /** Rudder blade angle, degrees; + puts the trailing edge to starboard (turns to starboard). */
  rudder: number
  /** Crew position across the boat (boat units; + is starboard). */
  crewX: number
  /** Side the sail fills to (+1 starboard); defaults to the side the boom is angled to. */
  boomSide?: number
}

/**
 * Top view of a single-handed dinghy: hull, cockpit, daggerboard, mast, boom and sail, mainsheet,
 * rudder and tiller, and a dot for the sailor. Drawn bow up and rotated to the heading.
 */
export function Dinghy({
  pose,
  onGrab,
  layer = 'all',
}: {
  pose: DinghyPose
  onGrab: (e: React.PointerEvent) => void
  /** Draw only the hull (below the smoke) or only the rig (above it), or both. */
  layer?: 'all' | 'hull' | 'rig'
}) {
  const hull = layer !== 'rig'
  const rig = layer !== 'hull'
  const { mast: MAST, ctrl, end } = sailShape(pose.boom, pose.draft, pose.boomSide)
  const sail = `M ${MAST.x} ${MAST.y} Q ${ctrl.x} ${ctrl.y} ${end.x} ${end.y}`
  return (
    <g transform={`rotate(${pose.heading})`} onPointerDown={onGrab} style={{ cursor: 'grab', touchAction: 'none' }}>
      {hull && (<>
      {/* Rudder blade, aft of the transom (the tiller is drawn on deck, with the rig) */}
      <g transform={`translate(0 98) rotate(${-pose.rudder})`}>
        <path d="M -3.5 0 L 3.5 0 L 3 44 Q 0 49 -3 44 Z" fill={COLORS.ink} />
      </g>
      <path d={HULL} fill="#ffffff" stroke={COLORS.ink} strokeWidth={2} strokeLinejoin="round" />
      <path d={COCKPIT} fill="#f6f6f6" stroke={COLORS.ink} strokeOpacity={0.35} strokeWidth={1.2} />
      {/* Daggerboard case, just aft of the mast */}
      <rect x={-3} y={-26} width={6} height={30} rx={1.5} fill={COLORS.ink} />
      {/* Re-draw the rudder head over the transom edge */}
      <circle cx={0} cy={98} r={3.5} fill={COLORS.ink} />
      </>)}
      {rig && (<>
      <Helm rudder={pose.rudder} crewX={pose.crewX} />
      {/* Sailor */}
      <circle cx={pose.crewX} cy={40} r={9} fill={COLORS.course} stroke="#ffffff" strokeWidth={2} />
      {/* Mainsheet from the boom end to the transom */}
      <line x1={end.x} y1={end.y} x2={0} y2={94} stroke={COLORS.muted} strokeWidth={1} strokeDasharray="3 2" />
      {/* Sail (between boom and leech), then the boom over it */}
      <path d={`${sail} L ${MAST.x} ${MAST.y} Z`} fill={COLORS.course} fillOpacity={0.12} />
      <path d={sail} fill="none" stroke={COLORS.course} strokeWidth={3} strokeLinecap="round" />
      <line x1={MAST.x} y1={MAST.y} x2={end.x} y2={end.y} stroke={COLORS.ink} strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={MAST.x} cy={MAST.y} r={5} fill={COLORS.ink} />
      </>)}
    </g>
  )
}

const PIVOT = { x: 0, y: 98 }
const TILLER = 50
const EXTENSION = 46
const UPPER_ARM = 15
const FOREARM = 15

/**
 * Tiller and tiller extension, with the sailor's arm holding it (a little inverse kinematics):
 * the tiller turns with the rudder; the extension swings on its universal joint at the tiller's
 * tip and points at the sailor's hand; the arm is two bones from the shoulder to where the hand
 * grips the extension, with the elbow bent outboard.
 */
function Helm({ rudder, crewX }: { rudder: number; crewX: number }) {
  const a = (-rudder * Math.PI) / 180
  // Tiller: forward from the rudder head, turned the opposite way to the blade.
  const joint = { x: PIVOT.x - Math.sin(a) * TILLER * -1, y: PIVOT.y - Math.cos(a) * TILLER }
  const shoulder = { x: crewX + (crewX >= 0 ? -3 : 3), y: 44 }
  // Where the hand wants to be: out in front of the body.
  const want = { x: shoulder.x * 0.9, y: 22 }
  const dx = want.x - joint.x
  const dy = want.y - joint.y
  const dist = Math.hypot(dx, dy) || 1
  const dir = { x: dx / dist, y: dy / dist }
  // The hand grips the extension where it reaches (at the end if the hand is further away).
  const along = Math.max(14, Math.min(EXTENSION - 2, dist))
  const grip = { x: joint.x + dir.x * along, y: joint.y + dir.y * along }
  const tip = { x: joint.x + dir.x * EXTENSION, y: joint.y + dir.y * EXTENSION }
  // Two-bone IK: elbow from the law of cosines, bent away from the centreline.
  const sx = grip.x - shoulder.x
  const sy = grip.y - shoulder.y
  const d = Math.min(Math.hypot(sx, sy), UPPER_ARM + FOREARM - 0.01) || 1
  const cosA = (UPPER_ARM ** 2 + d ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * d)
  const base = Math.atan2(sy, sx)
  const bend = (crewX >= 0 ? -1 : 1) * Math.acos(Math.max(-1, Math.min(1, cosA)))
  const elbow = { x: shoulder.x + Math.cos(base + bend) * UPPER_ARM, y: shoulder.y + Math.sin(base + bend) * UPPER_ARM }
  const hand = { x: elbow.x + ((grip.x - elbow.x) / (Math.hypot(grip.x - elbow.x, grip.y - elbow.y) || 1)) * FOREARM, y: elbow.y + ((grip.y - elbow.y) / (Math.hypot(grip.x - elbow.x, grip.y - elbow.y) || 1)) * FOREARM }
  return (
    <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round">
      <line x1={PIVOT.x} y1={PIVOT.y} x2={joint.x} y2={joint.y} stroke={COLORS.ink} strokeWidth={4} />
      <line x1={joint.x} y1={joint.y} x2={tip.x} y2={tip.y} stroke={COLORS.ink} strokeWidth={1.8} />
      <circle cx={joint.x} cy={joint.y} r={2.4} fill="#ffffff" stroke={COLORS.ink} strokeWidth={1.2} />
      <polyline
        points={`${shoulder.x},${shoulder.y} ${elbow.x},${elbow.y} ${hand.x},${hand.y}`}
        fill="none"
        stroke={COLORS.course}
        strokeWidth={4}
      />
      <circle cx={hand.x} cy={hand.y} r={2.6} fill={COLORS.course} />
    </g>
  )
}

