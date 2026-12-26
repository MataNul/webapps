import { sailCurve, sailShape } from '../sail'
import { COLORS } from '../theme'

/** Boat units: bow at y = -100, transom at y = +100 (bow up), starboard to the right (+x). */
export const HULL_LENGTH = 200

// Plan view of a single-handed dinghy: a fine, nearly straight-sided bow, the widest point a
// little aft of halfway, sides running almost straight aft to a wide transom with small
// chamfered corners.
const HULL =
  'M 0 -100 C 10 -86 27 -52 34 -14 C 38 10 38 36 35 66 C 34 80 32 90 31 95 L 28 100 L -28 100 L -31 95 C -32 90 -34 80 -35 66 C -38 36 -38 10 -34 -14 C -27 -52 -10 -86 0 -100 Z'
// The cockpit: a long rounded well aft of the mast.
const COCKPIT = 'M -12 -6 L 12 -6 Q 17 -6 17 0 L 17 66 Q 17 72 11 72 L -11 72 Q -17 72 -17 66 L -17 0 Q -17 -6 -12 -6 Z'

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
  /** How much the sail luffs (0..1) and the time for its wave (seconds). */
  flutter?: number
  wave?: number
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
  const { mast: MAST, end } = sailShape(pose.boom, pose.draft, pose.boomSide)
  const curve = sailCurve(pose.boom, pose.draft, pose.boomSide ?? (pose.boom >= 0 ? 1 : -1), pose.flutter ?? 0, pose.wave ?? 0)
  const sail = 'M ' + curve.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')
  return (
    <g transform={`rotate(${pose.heading})`} onPointerDown={onGrab} style={{ cursor: 'grab', touchAction: 'none' }}>
      {hull && (<>
      {/* Rudder blade, aft of the transom (the tiller is drawn on deck, with the rig) */}
      <g transform={`translate(0 98) rotate(${-pose.rudder})`}>
        <path d="M -1.75 0 L 1.75 0 L 1.5 22 Q 0 24.5 -1.5 22 Z" fill={COLORS.ink} />
      </g>
      <path d={HULL} fill={COLORS.hull} stroke={COLORS.ink} strokeOpacity={0.4} strokeWidth={1.5} strokeLinejoin="round" />
      <path d={COCKPIT} fill={COLORS.cockpit} />
      {/* Daggerboard case, just aft of the mast */}
      <rect x={-3} y={-26} width={6} height={30} rx={1.5} fill={COLORS.ink} />
      {/* Re-draw the rudder head over the transom edge */}
      <circle cx={0} cy={98} r={1.75} fill={COLORS.ink} />
      </>)}
      {rig && (<>
      <Helm rudder={pose.rudder} crewX={pose.crewX} />
      {/* Sailor */}
      <circle cx={pose.crewX} cy={40} r={9} fill={COLORS.course} stroke={COLORS.hull} strokeWidth={2} />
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
const TILLER = 35
const EXTENSION = 46
/**
 * Tiller and tiller extension: the tiller turns with the rudder; the extension swings on its
 * universal joint at the tiller's tip and points at the sailor's hand, just in front of the body.
 */
function Helm({ rudder, crewX }: { rudder: number; crewX: number }) {
  const a = (-rudder * Math.PI) / 180
  // Tiller: forward from the rudder head, turned the opposite way to the blade.
  const joint = { x: PIVOT.x + Math.sin(a) * TILLER, y: PIVOT.y - Math.cos(a) * TILLER }
  // The hand: a little forward of and inboard of the sailor's centre.
  const hand = { x: crewX * 0.75, y: 30 }
  const dx = hand.x - joint.x
  const dy = hand.y - joint.y
  const dist = Math.hypot(dx, dy) || 1
  // The extension is a fixed length, pointing at the hand.
  const tip = { x: joint.x + (dx / dist) * EXTENSION, y: joint.y + (dy / dist) * EXTENSION }
  return (
    <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round">
      <line x1={PIVOT.x} y1={PIVOT.y} x2={joint.x} y2={joint.y} stroke={COLORS.ink} strokeWidth={2} />
      <line x1={joint.x} y1={joint.y} x2={tip.x} y2={tip.y} stroke={COLORS.ink} strokeWidth={0.9} />
      <circle cx={joint.x} cy={joint.y} r={1.6} fill={COLORS.hull} stroke={COLORS.ink} strokeWidth={0.8} />
    </g>
  )
}
