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
      {/* Rudder blade (aft of the transom) and tiller (forward into the cockpit) turn together. */}
      <g transform={`translate(0 98) rotate(${-pose.rudder})`}>
        <path d="M -3.5 0 L 3.5 0 L 3 44 Q 0 49 -3 44 Z" fill={COLORS.ink} />
        <line x1={0} y1={0} x2={0} y2={-62} stroke={COLORS.ink} strokeWidth={3} strokeLinecap="round" />
      </g>
      <path d={HULL} fill="#ffffff" stroke={COLORS.ink} strokeWidth={2} strokeLinejoin="round" />
      <path d={COCKPIT} fill="#f6f6f6" stroke={COLORS.ink} strokeOpacity={0.35} strokeWidth={1.2} />
      {/* Daggerboard case, just aft of the mast */}
      <rect x={-3} y={-26} width={6} height={30} rx={1.5} fill={COLORS.ink} />
      {/* Re-draw the rudder head over the transom edge */}
      <circle cx={0} cy={98} r={3.5} fill={COLORS.ink} />
      </>)}
      {rig && (<>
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
