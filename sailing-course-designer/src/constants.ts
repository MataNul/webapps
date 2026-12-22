/** The shorter side of the screen always shows this many world units. */
export const WORLD_MIN = 500

/** Grid spacing on the water (world units). */
export const GRID = 25

export const COLORS = {
  water: '#ededed',
  grid: '#dcdcdc',
  gridMajor: '#cfcfcf',
  ink: '#111111',
  muted: '#6b6b6b',
  course: '#8b1a1a',
  /** Laylines and estimated beats. */
  guide: '#9a9a9a',
  /** Laylines. */
  layline: '#555555',
  /** Beach: pale ground with stipple dots, like the sand symbol on terrain maps. */
  sand: '#f7f7f7',
  sandDot: '#9a9a9a',
  shoreline: '#6b6b6b',
} as const
