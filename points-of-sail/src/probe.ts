import type { Point } from './sail'

/**
 * The air velocity at a world point, as a share of the free-stream speed, from whichever flow is
 * on screen (the exact flow in the Flow view, the GPU tunnel in CFD); null where it is unknown.
 * The telltales read it.
 */
export type Probe = { current: ((p: Point) => Point | null) | null }
