import { useCallback, useEffect, useRef, useState } from 'react'
import { offWind, wrap, type FlowState } from './sailing'

/** What the tutorial watches, each frame. */
export type TutorialSnapshot = {
  /** The heading the physics sees: degrees off the wind, -180..180 (sign: which side). */
  heading: number
  /** Point of sail by name ('In irons', 'Close-hauled', …). */
  pos: string
  flow: FlowState
  /** Attached but breaking away at the leech. */
  partial: boolean
  /** The sheet: a percentage, or null for best trim. */
  sheet: number | null
  tack: string
  /** Wind direction on screen (degrees). */
  wind: number
}

/** What the tutorial may do to the app. */
export type TutorialActions = {
  /** Set the heading (degrees off the wind, signed as in the snapshot). */
  setHeading: (h: number) => void
  setSheet: (v: number | null) => void
  /** Set the wind direction at once. */
  setWind: (d: number) => void
  /** Swing the wind by `delta` degrees over about a second and a half; the boat holds its course. */
  shiftWind: (delta: number) => void
  /** Push the boom out by hand (to back the sail), or let it go again. */
  pushOut: (on: boolean) => void
}

/** Which controls work in a step. */
export type Allow = { steer: boolean; sheet: boolean; wind: boolean }
/** What the step points at with a pulsing ring. */
export type Focus = 'boat' | 'sheet' | 'best' | 'wind' | null

/** Per-step memory: how far the boat or wind has turned, which points of sail were visited. */
type Memory = { turned: number; windTurned: number; visited: Set<string>; shifted: boolean; start: number }

export type TutorialStep = {
  part: 1 | 2
  title: string
  /** The prompt; **double asterisks** make a word bold. */
  text: string
  allow: Allow
  focus?: Focus
  /** Set up on entering the step. */
  enter?: (s: TutorialSnapshot, act: TutorialActions, mem: Memory) => void
  /** Done when this holds for `hold` seconds; without it the step waits for its button. */
  done?: (s: TutorialSnapshot, mem: Memory) => boolean
  hold?: number
  /** A button on the card: 'next' moves on, 'pushout' pushes the boom out, 'finish' ends. */
  button?: { label: string; action: 'next' | 'pushout' | 'finish' }
  /** A checklist of points of sail to visit, ticked off as they're reached (their names stay on the ring once found). */
  checklist?: string[]
  /** Best trim locked: the sheet has to be set by hand. */
  noBest?: boolean
  /** Sailing blind: the wind, the diagram and the air are hidden until the step is done. */
  blind?: boolean
}

const NONE: Allow = { steer: false, sheet: false, wind: false }
const STEER: Allow = { steer: true, sheet: false, wind: false }
const SHEET: Allow = { steer: false, sheet: true, wind: false }
const BOTH: Allow = { steer: true, sheet: true, wind: false }
const ALL: Allow = { steer: true, sheet: true, wind: true }

/** Close-hauled is a narrow band; the tutorial takes a little either side as close enough. */
const closeHauled = (s: TutorialSnapshot) => s.pos === 'Close-hauled' || (offWind(s.heading) >= 33 && offWind(s.heading) <= 44)
/** Laminar, fully attached flow. */
const clean = (s: TutorialSnapshot) => s.flow === 'attached' && !s.partial
/**
 * The sail drawing: attached, including just starting to break away at the leech. Close-hauled
 * the sheet is hard in and the flow often reads "partially detached": that's still good trim.
 */
const drawing = (s: TutorialSnapshot) => s.flow === 'attached'
/** Which side the wind is on (+1 or -1), defaulting to +1 head to wind. */
const sideOf = (h: number) => (wrap(h) >= 0 ? 1 : -1)

export const VISIT = ['Close-hauled', 'Beam reach', 'Broad reach', 'Run']

export const TUTORIAL: TutorialStep[] = [
  {
    part: 1,
    title: 'Welcome aboard',
    text: 'The wind blows from the top of the ring, shown by the WIND arrow. Our dinghy sits in the middle, and the sail is trimming itself for now. Let’s learn how to sail!',
    allow: NONE,
    enter: (_s, act) => {
      act.setWind(0)
      act.setSheet(null)
      act.setHeading(90)
    },
    button: { label: 'Start', action: 'next' },
  },
  {
    part: 1,
    title: 'Steer',
    text: 'Drag the boat round to turn it (or use the ← → keys). Turn it a quarter of the way round.',
    allow: STEER,
    focus: 'boat',
    enter: (_s, act) => act.setSheet(null),
    done: (_s, m) => m.turned >= 90,
  },
  {
    part: 1,
    title: 'Points of sail',
    text: 'Each angle to the wind has a name: it shows on the ring as you reach it. Sail on each of these, on either side.',
    allow: STEER,
    focus: 'boat',
    checklist: VISIT,
    done: (_s, m) => VISIT.every((v) => m.visited.has(v)),
  },
  {
    part: 1,
    title: 'Into the wind',
    text: 'Now point the bow straight up into the wind, into the red no-sail zone. A sail can’t drive the boat there: it flaps, and the boat stops. That’s being “in irons”.',
    allow: STEER,
    focus: 'boat',
    done: (s) => s.pos === 'In irons' && offWind(s.heading) < 25,
    hold: 2.4,
  },
  {
    part: 1,
    title: 'Out of irons',
    text: 'To get out, push the boom out: the sail backs, the boat drifts backwards and the bow swings away from the wind. Then steer away until the sail fills.',
    allow: STEER,
    focus: 'boat',
    button: { label: 'Push out', action: 'pushout' },
    done: (s) => offWind(s.heading) > 55,
    hold: 1.6,
  },
  {
    part: 1,
    title: 'The sheet',
    text: 'You’re on a beam reach, the wind square across the boat. From here you trim the sail yourself with the sheet. Ease it right out until the sail luffs: it flaps and stops pulling (grey ~ in the box).',
    allow: SHEET,
    focus: 'sheet',
    enter: (s, act) => {
      act.pushOut(false)
      act.setHeading(sideOf(s.heading) * 90)
      act.setSheet(45)
    },
    done: (s) => s.flow === 'luffing',
    hold: 2,
  },
  {
    part: 1,
    title: 'Trim it',
    text: 'Pull the sheet in until the air flows smoothly round both sides of the sail: Laminar flow ✓, and both telltales (the little red and green yarns) stream straight back.',
    allow: SHEET,
    focus: 'sheet',
    done: clean,
    hold: 3,
  },
  {
    part: 1,
    title: 'Too far',
    text: 'See what happens when we bring the sail in too much! Airflow will not reach the leeward side anymore. The leeward telltale drops and the boat slows.',
    allow: SHEET,
    focus: 'sheet',
    done: (s) => s.flow === 'stalled',
    hold: 2,
  },
  {
    part: 1,
    title: 'Best trim',
    text: 'Ease out again until it flows. Or tap Best trim: the sheet then follows the wind for you.',
    allow: SHEET,
    focus: 'best',
    done: (s) => s.sheet === null,
  },
  {
    part: 1,
    title: 'Steer and trim',
    text: 'Every point of sail needs its own trim: in close to the wind, out going downwind. Steer and trim together: sail close-hauled with laminar flow.',
    allow: BOTH,
    noBest: true,
    focus: 'sheet',
    // The sheet let right out (the sail luffs), Best trim off: trim it by hand.
    enter: (_s, act) => {
      act.pushOut(false)
      act.setSheet(100)
    },
    done: (s) => closeHauled(s) && drawing(s),
    hold: 3,
  },
  {
    part: 2,
    title: 'A wind shift: header',
    text: 'The wind direction often changes. Watch: it swings towards your bow, this is a “header”, and pushes you to the no-sail zone. Bear away to catch the wind again, or turn through the wind to tack and make the most of this direction change.',
    allow: BOTH,
    enter: (s, act, m) => {
      // Toward the bow: the angle off the wind closes up.
      m.start = sideOf(s.heading)
      setTimeout(() => act.shiftWind(m.start * 20), 900)
      setTimeout(() => (m.shifted = true), 2600)
    },
    done: (s, m) => m.shifted && drawing(s) && s.pos !== 'In irons',
    hold: 3,
  },
  {
    part: 2,
    title: 'A wind shift: lift',
    text: 'Now it swings back and past, toward the stern: a “lift”. You can point higher than before. Head up until you’re close-hauled again, with laminar flow.',
    allow: BOTH,
    enter: (s, act, m) => {
      m.start = sideOf(s.heading)
      // Start from a course that fits the step: just below close-hauled on the same tack, trimmed;
      // the lift then frees the boat onto a reach and there's room to head up.
      act.pushOut(false)
      act.setHeading(m.start * 45)
      act.setSheet(null)
      setTimeout(() => act.shiftWind(-m.start * 30), 600)
      setTimeout(() => (m.shifted = true), 2300)
    },
    done: (s, m) => m.shifted && closeHauled(s) && drawing(s),
    hold: 3,
  },
  {
    part: 2,
    title: 'Turn the wind',
    text: 'Now turn the wind yourself: drag the band round the outside of the ring, or the wind dial at the top right. The whole diagram turns with the wind; north stays put, and the boat holds its course, so its point of sail changes. Turn it at least 45°.',
    allow: ALL,
    focus: 'wind',
    done: (_s, m) => m.windTurned >= 45,
  },
  {
    part: 2,
    title: 'Challenge: sail blind',
    text: 'The wind and points of sail are hidden, and the wind has gone round somewhere new. Using only the sail and telltales, work out where the wind is coming from and orient yourself on a **starboard tack** close-hauled course.',
    allow: BOTH,
    blind: true,
    enter: (_s, act) => {
      // Anywhere on screen: a random wind direction, and a random close reach on port tack (wind
      // over the port side), so getting to starboard means a tack; the sheet set wrong.
      act.setWind(Math.round(Math.random() * 360))
      act.pushOut(false)
      act.setHeading(55 + Math.round(Math.random() * 25))
      act.setSheet(Math.random() < 0.5 ? 10 + Math.round(Math.random() * 15) : 55 + Math.round(Math.random() * 25))
    },
    done: (s) => closeHauled(s) && drawing(s) && s.tack === 'Starboard tack',
    hold: 2,
  },
  {
    part: 2,
    title: 'You’re sailing!',
    text: 'That’s the basics. To test yourself, turn on Learning mode (the cap button): the names hide until you reach them. You can replay this tutorial from the options.',
    allow: ALL,
    button: { label: 'Finish', action: 'finish' },
  },
]

const DONE_KEY = 'pos-tutorial-done'

/**
 * Runs the tutorial: which step it's on, what that step allows, and when it's done (checked
 * each frame against the snapshot, held for the step's `hold`), with a short tick before the
 * next step. Starts by itself on the first visit.
 */
export function useTutorial(snap: TutorialSnapshot, act: TutorialActions) {
  const [index, setIndex] = useState<number | null>(() => {
    try {
      // ?tut=N starts at step N (1-based), for trying out a step.
      const at = Number(new URLSearchParams(location.search).get('tut'))
      if (at >= 1 && at <= TUTORIAL.length) return at - 1
      return localStorage.getItem(DONE_KEY) ? null : 0
    } catch {
      return null
    }
  })
  const [ticked, setTicked] = useState(false)
  // The points of sail visited in this step (a copy of the memory's, for drawing the checklist).
  const [visited, setVisited] = useState<string[]>([])
  const mem = useRef<Memory>({ turned: 0, windTurned: 0, visited: new Set(), shifted: false, start: 1 })
  const last = useRef({ heading: snap.heading, wind: snap.wind })
  const since = useRef<number | null>(null)
  // When the condition last held: a moment's flicker (the flow state changing back and forth)
  // doesn't restart the hold.
  const lastOk = useRef(0)
  // How far through the hold (0..1), for the card's "hold it" bar.
  const [progress, setProgress] = useState(0)
  const actRef = useRef(act)
  const snapRef = useRef(snap)
  useEffect(() => {
    actRef.current = act
    snapRef.current = snap
  })

  const go = useCallback((i: number | null) => {
    mem.current = { turned: 0, windTurned: 0, visited: new Set(), shifted: false, start: 1 }
    since.current = null
    setTicked(false)
    setVisited([])
    setProgress(0)
    setIndex(i)
    if (i !== null) TUTORIAL[i].enter?.(snapRef.current, actRef.current, mem.current)
  }, [])

  const finish = useCallback(() => {
    try {
      localStorage.setItem(DONE_KEY, '1')
    } catch {
      /* private mode: it just starts again next time */
    }
    // Back to the wind from the north, so the diagram sits upright (after the challenge's random wind).
    actRef.current.setWind(0)
    go(null)
  }, [go])

  // The first step's setup, on a first visit.
  const started = useRef(false)
  useEffect(() => {
    if (started.current || index === null) return
    started.current = true
    TUTORIAL[index].enter?.(snapRef.current, actRef.current, mem.current)
  }, [index])

  // A light recheck five times a second, so a condition that has to hold still (nothing on
  // screen changing) still finishes.
  const [pulse, setPulse] = useState(0)
  useEffect(() => {
    if (index === null) return
    const t = setInterval(() => setPulse((p) => p + 1), 200)
    return () => clearInterval(t)
  }, [index])

  // Watch the snapshot: turning, points visited, and whether the step is done.
  const step = index === null ? null : TUTORIAL[index]
  const { heading, wind, pos, flow, partial, sheet, tack } = snap
  useEffect(() => {
    const s = { heading, wind, pos, flow, partial, sheet, tack }
    const m = mem.current
    m.turned += Math.abs(wrap(heading - last.current.heading + (wind - last.current.wind)))
    m.windTurned += Math.abs(wrap(wind - last.current.wind))
    last.current = { heading, wind }
    const seen = closeHauled(s) ? 'Close-hauled' : VISIT.includes(pos) ? pos : null
    if (seen && !m.visited.has(seen)) {
      m.visited.add(seen)
      setVisited([...m.visited])
    }
    if (!step?.done || ticked) return
    const now = performance.now()
    const hold = (step.hold ?? 0) * 1000
    if (step.done(s, m)) {
      lastOk.current = now
      if (since.current === null) since.current = now
      const k = hold > 0 ? Math.min(1, (now - since.current) / hold) : 1
      setProgress(k)
      if (k >= 1) setTicked(true)
    } else if (since.current !== null && now - lastOk.current > 400) {
      since.current = null
      setProgress(0)
    }
  }, [heading, wind, pos, flow, partial, sheet, tack, step, ticked, pulse])

  // After the tick, the next step.
  useEffect(() => {
    if (!ticked || index === null) return
    const t = setTimeout(() => go(index + 1 < TUTORIAL.length ? index + 1 : null), 2100)
    return () => clearTimeout(t)
  }, [ticked, index, go])

  return {
    active: index !== null,
    index,
    step,
    ticked,
    progress,
    visited,
    allow: step?.allow ?? ALL,
    start: () => go(0),
    /** Jump to a step (0-based), running its setup: for trying steps out. */
    goTo: (i: number) => go(Math.max(0, Math.min(TUTORIAL.length - 1, i))),
    next: () => index !== null && go(index + 1 < TUTORIAL.length ? index + 1 : null),
    back: () => index !== null && index > 0 && go(index - 1),
    skip: finish,
    finish,
  }
}
