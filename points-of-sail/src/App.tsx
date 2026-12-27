import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dinghy, type DinghyPose } from './components/Dinghy'
import { CfdLayer } from './cfd/CfdLayer'
import { cfdSupported } from './cfd/lbm'
import { tunnelStream } from './cfd/match'
import { FlowField, type Wake } from './components/FlowField'
import type { Probe } from './probe'
import { GhostDiagram, PointsOfSailDiagram } from './components/PointsOfSailDiagram'
import { WindyLayer } from './components/WindyLayer'
import { Sternway, type SternwayStyle } from './components/Sternway'
import { ChordLayer } from './components/ChordLayer'
import { ForceSum } from './components/ForceSum'
import { PolarDiagram } from './components/PolarDiagram'
import { SceneTurn } from './upright'
import { QUICK_ICONS, type QuickIcon } from './components/QuickIcons'
import { WindDial } from './components/WindDial'
import { TutorialCard } from './components/TutorialCard'
import { TUTORIAL, useTutorial, type Allow } from './tutorial'
import { potentialSpeed } from './potential'
import { forceBalance } from './forces'
import { ForcesLayer } from './components/ForcesLayer'
import { HelmLayer } from './components/HelmLayer'
import { helmTendency, LEE_COLOR } from './helm'
import { Telltales } from './components/Telltales'
import { TELLTALE, telltaleAdvice } from './telltale'
import { contourStreamlines, sailField, withWake, type Field } from './exactFlow'
import { solveSail, velocity, type Vortex } from './flow'
import { sailPoints, sailShape } from './sail'
import {
  BY_THE_LEE,
  FLOW_TEXT,
  boomEase,
  sailCoefficients,
  speedFromDrive,
  WIND_KNOTS,
  flowState,
  APPARENT_MAX,
  apparentAngle,
  PLANE_SPEED,
  apparentWind,
  offWind,
  pointOfSail,
  tackName,
  noGoLuff,
  windSide,
  wrap,
  type FlowState,
} from './sailing'
import { COLORS } from './theme'

// The ring, its labels and the compass round it: the wind arrow sits inside the ring.
const VIEW = { x: -312, y: -312, w: 624, h: 624 }
const RING = 256
/** The wind handle: the band round the outside of the ring (radii), and where its labels run. */
const WIND_BAND = { from: RING + 22, to: RING + 160 }
const WIND_LABEL_R = RING + 70
/** The compass round the ring: its ticks and its labels (radii). */
const COMPASS = { tick: RING + 30, label: RING + 46 }
/** The Flow view's air shows fully out to `from` round the boat, fading to nothing at `to`. */
const FLOW_CLEAR = { from: 150, to: 215 }

/** Seconds for the boom to get most of the way to its new trim; a gybe slams across faster. */
const TRIM_TIME = 0.2
const GYBE_TIME = 0.09
const RUDDER_TIME = 0.15
/** Seconds for the boat to get most of the way to the speed its sail can hold. */
const SPEED_TIME = 1.2
/** Time to gather sternway with the main backed (s), and how fast a backed main turns the boat. */
const ASTERN_TIME = 4
const BACKED_YAW = 0.3
/** Seconds to lose most of that speed when the sail stops driving (the boat's momentum). */
const COAST_TIME = 2.5
/** A gybe can be called within this many degrees of a dead run (or any time by the lee). */
const GYBE_RANGE = BY_THE_LEE
const canGybe = (heading: number, boomSide: number) =>
  offWind(heading) >= 90 && (windSide(heading) !== boomSide || offWind(heading) >= 180 - GYBE_RANGE)
/** Rudder turning power at full speed (moment units per speed²), and how the boat turns. */
const RUDDER_POWER = 250
const YAW_GAIN = 0.6
const YAW_DAMP = 1.5
/** Centre of lateral resistance: the daggerboard (boat units). */
const CLR = { x: 0, y: -11 }
type Pt = { x: number; y: number }

/** Screen units per second the air moves at true wind speed (for the eddies and the smoke). */
const AIR_SPEED = 130
const SAIL_PANELS = 16
/** The boom can be eased a little past square (90°). */
const MAX_BOOM = 95
/**
 * Sheeted right in (block to block), the boom still sits a little off the centreline, over the
 * quarter, as on a real dinghy: hard in close-hauled is good trim, not a stall.
 */
const MIN_BOOM = 8
/** Auto-tack: into the no-sail zone (degrees off the wind), and the close-hauled course it tacks onto. */
const NO_GO = 35
const TACK_TO = 38
/** Streamlines refresh at this rate, on their own clock, not every animation frame. */
const FLOW_REFRESH = 1 / 8
/** How far out (degrees) the mainsheet lets the boom go: from a 0..100% setting, or the best trim. */
const sheetLimit = (sheet: number | null, heading: number, speed: number) =>
  sheet === null ? boomEase(heading, speed) : MIN_BOOM + (sheet / 100) * (MAX_BOOM - MIN_BOOM)
/** The mainsheet as 0..100% (the best trim's setting when automatic). */
const sheetPercent = (sheet: number | null, heading: number, speed: number) =>
  Math.max(0, Math.min(100, Math.round(((sheetLimit(sheet, heading, speed) - MIN_BOOM) / (MAX_BOOM - MIN_BOOM)) * 100)))

type LineStyle = 'windy' | 'lines'


/**
 * Points of sail visualiser: a dinghy in the middle of a points of sail diagram, wind from the
 * top. Drag the boat (any part) to turn it; the sail re-trims, the rudder shows the turn, the
 * sailor sits to windward, and turning the stern through the wind gybes the boom across.
 */
/** Whether a media query matches, kept up to date. */
function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const f = () => setOn(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [query])
  return on
}

/**
 * Full screen (the Fullscreen API): whether the page can go full screen here (not on an iPhone,
 * whose Safari only lets videos), whether it is, and a toggle.
 */
function useFullscreen() {
  type Doc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean }
  type El = HTMLElement & { webkitRequestFullscreen?: () => void }
  const doc = document as Doc
  const can = Boolean(document.fullscreenEnabled || doc.webkitFullscreenEnabled)
  const current = () => Boolean(document.fullscreenElement || doc.webkitFullscreenElement)
  const [on, setOn] = useState(current)
  useEffect(() => {
    const f = () => setOn(current())
    document.addEventListener('fullscreenchange', f)
    document.addEventListener('webkitfullscreenchange', f)
    return () => {
      document.removeEventListener('fullscreenchange', f)
      document.removeEventListener('webkitfullscreenchange', f)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const toggle = () => {
    const el = document.documentElement as El
    if (current()) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {})
      else doc.webkitExitFullscreen?.()
    } else if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {})
    else el.webkitRequestFullscreen?.()
  }
  return { can, on, toggle }
}

/** A compass bearing, 000 to 359. */
const compass = (d: number) => String(Math.round(((d % 360) + 360) % 360) % 360).padStart(3, '0')

/** The flow, in a word, for the compact readout. */
const FLOW_CHIP: Record<FlowState, { name: string; color: 'ink' | 'muted' | 'course'; icon: string }> = {
  luffing: { name: 'Neutral (luffing)', color: 'muted', icon: '~' },
  attached: { name: 'Laminar flow', color: 'ink', icon: '✓' },
  stalled: { name: 'Detached flow', color: 'course', icon: '✕' },
  backed: { name: 'Backed', color: 'course', icon: '↺' },
}
/**
 * Past this angle of attack attached flow starts to break away at the leech (the trailing-edge
 * separation the Flow view draws from 22°, spreading forward until the full stall at 30°).
 */
const PARTIAL_FROM = 24
const PARTIAL_CHIP = { name: 'Partially detached', color: 'course' as const, icon: '!' }
const PARTIAL_COLOR = '#e8590c'
/** The icon's own colour: grey for luffing, green for laminar, red for stalled or backed. */
const FLOW_ICON_COLOR: Record<FlowState, string> = { luffing: '#8a8a8a', attached: '#2b8a3e', stalled: '#c92a2a', backed: '#c92a2a' }

export default function App() {
  const [heading, setHeading] = useState(60)
  const headingRef = useRef(heading)
  const [pose, setPose] = useState<
    DinghyPose & { boomSide: number; boatV: number; accel: number; feel: number; helm: { ce: Pt; clr: Pt; force: Pt; moment: number; hold: number } }
  >({
    heading,
    boom: 30,
    draft: 14,
    rudder: 0,
    crewX: -26,
    boomSide: 1,
    boatV: 0.45,
    accel: 0,
    feel: 0,
    helm: { ce: { x: 0, y: 0 }, clr: { x: 0, y: 0 }, force: { x: 0, y: 0 }, moment: 0, hold: 0 },
  })
  const [flash, setFlash] = useState<{ text: string; key: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const grab = useRef<{ offset: number; id: number; wind?: boolean } | null>(null)
  // The wind's direction on screen (degrees clockwise from up, where it blows from). The physics
  // all works in the wind's frame (wind from the top); the scene is drawn turned by this much.
  const [wind, setWind] = useState(0)
  const windRef = useRef(0)
  // What the tutorial lets the student use (everything, outside it).
  const allowRef = useRef<Allow>({ steer: true, sheet: true, wind: true })
  const [dragging, setDragging] = useState(false)
  const [mode, setMode] = useState<'flow' | 'cfd'>('flow')
  // Visualiser off: the air is still worked out (the telltales read it), just not drawn.
  const [showFlow, setShowFlow] = useState(true)
  const [showCompass, setShowCompass] = useState(true)
  // Learning mode: the names, angles and flow state are hidden; only the point of sail the boat is on is named.
  const [learning, setLearning] = useState(false)
  // How the Flow view draws the air: exact streamlines, smoke particles, or traced (the first try).
  const [lineStyle, setLineStyle] = useState<LineStyle>('lines')
  const lineStyleRef = useRef<LineStyle | 'none'>(lineStyle)
  useEffect(() => {
    lineStyleRef.current = showFlow ? lineStyle : 'none'
  }, [lineStyle, showFlow])
  const [cfdOk, setCfdOk] = useState(() => cfdSupported())
  // Why the CFD turned itself off, if it did (shown under the quick toggles).
  const [cfdError, setCfdError] = useState('')
  const cfdFailed = useCallback((reason: string) => {
    setCfdError(reason)
    setCfdOk(false)
    setMode('flow')
  }, [])
  const modeRef = useRef(mode)
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  // The mainsheet: how far out the boom may go (degrees), or null for automatic best trim.
  // The mainsheet, 0..100% (how far out it lets the boom go), or null for the best trim.
  const [sheet, setSheet] = useState<number | null>(null)
  // Pushing the boom out by hand: it stays out at the sheet setting even where the wind would
  // swing it in (backing the sail).
  const [pushOut, setPushOut] = useState(false)
  const [showHelm, setShowHelm] = useState(false)
  const [showChord, setShowChord] = useState(false)
  // The apparent wind: an arrow where it comes from, and a ghost of the diagram turned to it.
  const [showApparent, setShowApparent] = useState(false)
  const [showForces, setShowForces] = useState(false)
  const [showPolar, setShowPolar] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  // A computer or tablet: every option stays open in the side panel.
  const wide = useMedia('(min-width: 768px) and (min-height: 501px)')
  // A phone on its side.
  const short = useMedia('(orientation: landscape) and (max-height: 500px)')
  const full = useFullscreen()
  // The detailed readout: on by default where there's room for it.
  const [detailed, setDetailed] = useState(() => window.matchMedia('(min-width: 768px) and (min-height: 501px)').matches)
  const [ironsHint, setIronsHint] = useState(false)
  // Theme: remembered, else the system setting.
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('pos-theme')
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('pos-theme', dark ? 'dark' : 'light')
  }, [dark])
  // Debug: switch between experimental visual styles.
  // (?debug in the URL turns it on from the start: it also adds tutorial tools to the card.)
  const [debug, setDebug] = useState(() => new URLSearchParams(location.search).has('debug'))
  // Debugging the tutorial's blind challenge: show what's hidden.
  const [peek, setPeek] = useState(false)
  const [sternStyle, setSternStyle] = useState<SternwayStyle>('slide')
  const gybeRef = useRef(false)
  const pushRef = useRef(pushOut)
  useEffect(() => {
    pushRef.current = pushOut
  }, [pushOut])
  const getField = useCallback(() => sim.current.field, [])
  // The air near the telltales: the exact flow (the one the Windy particles follow) in the Flow
  // view; in CFD the simulated air read back from the GPU, averaged over a quarter second.
  const cfdProbe = useMemo<Probe>(() => ({ current: null }), [])
  const sampleAir = useCallback(
    (p: { x: number; y: number }, side = 1) => {
      if (modeRef.current === 'cfd') return cfdProbe.current?.(p) ?? null
      const f = sim.current.field
      if (!f) return null
      // Eddies shed into the lee don't reach round the sail to the windward yarn: the sail is a
      // wall between them, which the simple vortex model doesn't know.
      const calm = sim.current.calm
      const v = side < 0 && calm ? calm.vel(p) : f.velAt(p, performance.now() / 1000)
      return { x: v.x / f.speed, y: v.y / f.speed }
    },
    [cfdProbe],
  )
  // How much of the boat's own speed goes into the wind the sail feels (0: the true wind alone).
  const [apparentSetting, setApparent] = useState(0.6)
  // True wind only: the sail feels the true wind alone, whatever the Apparent slider says.
  const [trueOnly, setTrueOnly] = useState(false)
  // Auto-tack: when turning the wind pushes the boat into the no-sail zone, it tacks by itself
  // onto close-hauled on the other tack. Off by default.
  const [autoTack, setAutoTack] = useState(false)
  const autoTackRef = useRef(autoTack)
  useEffect(() => {
    autoTackRef.current = autoTack
  }, [autoTack])
  // A tack under way (auto-tack): which side the wind was on when it started.
  const tackRef = useRef<{ side: number } | null>(null)
  const tutActiveRef = useRef(false)
  const apparent = trueOnly ? 0 : apparentSetting
  const apparentRef = useRef(apparent)
  useEffect(() => {
    apparentRef.current = apparent
  }, [apparent])
  const sheetRef = useRef(sheet)
  useEffect(() => {
    sheetRef.current = sheet
  }, [sheet])
  const [flow, setFlow] = useState<{
    lines: string[]
    eddies: Vortex[]
    wake: Wake | null
    state: FlowState
    attack: number
    speed: number
  }>({
    lines: [],
    eddies: [],
    wake: null,
    state: 'attached',
    attack: 20,
    speed: AIR_SPEED,
  })

  // Animation state that does not need to re-render on its own.
  const sim = useRef({
    boom: 30,
    boomSide: 1,
    gybing: 0,
    rudder: 0,
    crewX: -26,
    last: 60,
    t: 0,
    shed: [] as Vortex[],
    shedClock: 0,
    shedLuff: true,
    flowKey: '',
    flowClock: 0,
    boatV: 0.45,
    fill: 1,
    irons: 0,
    holdM: 0,
    accel: 0,
    hinted: false,
    yaw: 0,
    drift: 0,
    hold: 0,
    force: { x: 0, y: 0 },
    // The exact flow without the shed eddies: the windward telltale's air (the sail shields it).
    calm: null as Field | null,
    field: null as (Field & { velAt: (p: { x: number; y: number }, t: number) => { x: number; y: number } }) | null,
    lines: [] as string[],
  })

  useEffect(() => {
    let frame = 0
    let prev = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      const s = sim.current
      s.t += dt
      const h = headingRef.current
      const off = offWind(h)
      const side = windSide(h)
      const turn = wrap(h - s.last)
      s.last = h

      // Which side the boom belongs on. Through the bow (a tack) it simply follows the wind;
      // through the stern it holds on until the boat is a little by the lee, then gybes.
      // A gybe asked for (button or G): allowed near a run, or by the lee to get back.
      if (gybeRef.current) {
        gybeRef.current = false
        if (canGybe(h, s.boomSide)) {
          s.boomSide = -s.boomSide
          s.gybing = 0.6
          setFlash({ text: 'Gybe!', key: now })
        }
      } else if (side !== s.boomSide) {
        if (off < 90) s.boomSide = side
        else if (180 - off >= BY_THE_LEE) {
          // The stern has gone through the wind, past sailing by the lee: the boom slams across.
          s.boomSide = side
          s.gybing = 0.6
          setFlash({ text: 'Gybe!', key: now })
        }
      }
      // The wind blows the boom out until the sail lines up with it (luffing, at the angle off
      // the wind); the mainsheet only stops it going further. Sheeted to 50%, the boom goes out at
      // most 50%; turn towards the wind and the sheet goes slack as the boom swings in by itself.
      // Best: the sheet set for a steady angle of attack. By the lee the boom stays squared out
      // on its old side, as far as the sheet lets it.
      // (All against the wind the sail feels: the apparent wind, scaled by the slider.)
      // The boat speed the sail is making, felt as apparent wind as far as the slider says.
      const feel = apparentRef.current * s.boatV
      const limit = sheetLimit(sheetRef.current, h, feel)
      const free = Math.min(apparentAngle(h, feel), MAX_BOOM)
      const target = s.boomSide * (side === s.boomSide && !pushRef.current ? Math.min(limit, free) : limit)
      // A boom the sheet isn't holding just weathervanes: it stays put in the wind as the hull
      // turns under it (rather than being dragged round and filling the sail), then settles.
      const freeSwing = side === s.boomSide && !pushRef.current && s.gybing <= 0 && free <= limit + 1
      if (freeSwing) {
        const kept = s.boom + turn
        s.boom = s.boomSide * Math.max(0, Math.min(limit, kept * s.boomSide))
      }
      const k = 1 - Math.exp(-dt / (s.gybing > 0 ? GYBE_TIME : TRIM_TIME))
      s.boom += (target - s.boom) * k
      s.gybing = Math.max(0, s.gybing - dt)

      // Rudder: follows the rate of turn (turning to starboard puts the blade to starboard).
      // (Only the turning the sailor does: not the boat being turned by its sail.)
      const rate = dt > 0 ? (turn - s.drift) / dt : 0
      const rudderTarget = Math.max(-40, Math.min(40, rate * 0.4 + s.hold))
      s.rudder += (rudderTarget - s.rudder) * (1 - Math.exp(-dt / RUDDER_TIME))

      // Sailor to windward (the side away from the boom): hiked out on the wind, inboard running.
      const hike = off < 35 ? 0.2 : off <= 100 ? 1 : 1 - ((off - 100) / 80) * 0.75
      const crewTarget = -s.boomSide * 26 * hike
      s.crewX += (crewTarget - s.crewX) * (1 - Math.exp(-dt / 0.35))

      // Angle of attack: between the wind and the sail's chord, positive when the wind
      // fills it from the windward side.
      const stream = apparentWind(h, feel)
      const sp = Math.hypot(stream.x, stream.y) || 1
      const a = { x: stream.x / sp, y: stream.y / sp }
      const shape = sailShape(s.boom, 14, s.boomSide)
      const rad = (h * Math.PI) / 180
      const rot = (p: { x: number; y: number }) => ({
        x: p.x * Math.cos(rad) - p.y * Math.sin(rad),
        y: p.x * Math.sin(rad) + p.y * Math.cos(rad),
      })
      const chord = rot({ x: shape.end.x - shape.mast.x, y: shape.end.y - shape.mast.y })
      const cl = Math.hypot(chord.x, chord.y) || 1
      const lee = rot(shape.leeward)
      const across = a.x * lee.x + a.y * lee.y
      const attack =
        (Math.sign(across || 1) * Math.acos(Math.max(-1, Math.min(1, (a.x * chord.x + a.y * chord.y) / cl))) * 180) / Math.PI
      // Luffing comes on gradually: heading up past close-hauled into the no-go zone, or easing
      // the sheet until the wind meets the sail edge-on. 0 drawing, 1 fully luffing.
      const nogo = noGoLuff(off)
      const edgeOn = attack > -6 ? Math.max(0, Math.min(1, (8 - attack) / 6)) : 0
      const base = flowState(attack)
      // A backed sail fills (from the wrong side) whatever the heading: that is how pushing the
      // boom out gets a boat out of irons, so the no-go zone doesn't make it luff.
      const luff = base === 'backed' ? 0 : Math.max(nogo, edgeOn)
      const state: FlowState = base === 'backed' ? 'backed' : luff > 0.5 ? 'luffing' : base === 'luffing' ? 'attached' : base

      // Boat speed from the sail: lift (across the wind, to leeward) and drag (with the wind),
      // and the part of that pointing along the heading drives the boat. It speeds up or slows
      // towards the speed that drive can hold, over a couple of seconds.
      {
        const backed = state === 'backed'
        const raw = sailCoefficients(Math.abs(attack))
        // A luffing sail loses its lift.
        const co = { lift: raw.lift * (1 - luff), drag: raw.drag * (1 - luff) + 0.05 * luff }
        const q = sp * sp
        const perp = { x: -a.y, y: a.x }
        // Lift pushes to the side the air fills the sail from: the other way when backed.
        const toLee = (perp.x * lee.x + perp.y * lee.y >= 0 ? 1 : -1) * (backed ? -1 : 1)
        const fx = (co.lift * perp.x * toLee + co.drag * a.x) * q
        const fy = (co.lift * perp.y * toLee + co.drag * a.y) * q
        // Drive along the boat's actual track (with its leeway), which is what the water drag
        // opposes: the sail's forward part plus a little of its side force (see forces.ts).
        const balance = forceBalance({ x: fx, y: fy }, h, s.boatV)
        // (Less the induced drag of resisting the side force.)
        const drive = balance.effective
        // Yaw: the sail force at its centre of effort, about the daggerboard (eased, as the
        // forces jump when the flow state changes).
        const ease = 1 - Math.exp(-dt / 0.2)
        s.force.x += (fx - s.force.x) * ease
        s.force.y += (fy - s.force.y) * ease
        // The boat carries its way: it slows more gently than it speeds up (through a tack).
        // Only a backed sail (pushed out) drives the boat astern; otherwise it just stops.
        const want = pushRef.current ? speedFromDrive(drive) : Math.max(0, speedFromDrive(drive))
        const was = s.boatV
        // Going astern builds slowly (a backed sail is a poor engine, and it's a manoeuvre to watch).
        const gather = want < 0 ? ASTERN_TIME : SPEED_TIME
        s.boatV += (want - s.boatV) * (1 - Math.exp(-dt / (Math.abs(want) < Math.abs(s.boatV) ? COAST_TIME : gather)))
        // Forward acceleration (share of the wind speed a second), smoothed: drives the bow chevrons.
        const acc = dt > 0 && s.boatV > 0 ? (s.boatV - was) / dt : 0
        s.accel += (acc - s.accel) * (1 - Math.exp(-dt / 0.2))
      }

      // Sail draft: full to leeward when drawing; flapping when luffing.
      const luffing = state === 'luffing'
      // Backed: the wind fills it from the other side and the belly pops through.
      s.fill += ((state === 'backed' ? -1 : 1) - s.fill) * (1 - Math.exp(-dt / 0.15))
      // The luff starts to flutter, then the whole sail flaps.
      // The belly empties as it luffs; the flapping itself is a wave through the cloth (sailCurve).
      const draft = 14 * s.fill * (1 - luff)

      const ce = sailPoints(s.boom, draft, h, 10, s.boomSide)[4]
      const clr = rot(CLR)
      const moment = (ce.x - clr.x) * s.force.y - (ce.y - clr.y) * s.force.x

      // The sailor holds the course with the rudder, but the rudder only bites with way on: its
      // turning power grows with the boat speed squared. Whatever moment it can't hold turns the
      // boat (in irons, backing the main swings the bow away). Not while being dragged.
      // (A little steerage even from rest: the blade still bites as the boat starts to move.)
      const cap = RUDDER_POWER * (s.boatV * s.boatV + 0.03)
      let hold: number
      // Stuck in irons for a while: suggest pushing the boom out.
      s.irons = off < 35 && !pushRef.current ? s.irons + dt : 0
      const stuck = s.irons > 3
      if (stuck !== s.hinted) {
        s.hinted = stuck
        setIronsHint(stuck)
      }
      if (pushRef.current && (state === 'backed' || s.boatV < -0.005)) {
        // Pushing the boom out to back the sail ("push-push"): the sailor pushes the tiller toward
        // the boom too, straight away; once the boat gathers sternway the rudder helps swing the
        // bow away from the wind (until then it just doesn't fight the sail).
        const bearAway = wrap(h) >= 0 ? 1 : -1
        hold = s.boatV < 0 ? bearAway * cap : 0
        s.hold = -s.boomSide * 28
      } else {
        hold = Math.max(-cap, Math.min(cap, -moment))
        // Drawn exaggerated, so the helm being held shows clearly on the tiller.
        s.hold = Math.max(-30, Math.min(30, (hold / (RUDDER_POWER * 0.36)) * 15))
      }
      s.holdM = hold
      if (grab.current || tackRef.current) s.yaw = 0
      // Sailing (not backing the main), the hull and daggerboard damp the sail's turning: a boat
      // sheeting in from rest only luffs up a little, without needing a hard rudder.
      else s.yaw += ((moment + hold) * (pushRef.current ? YAW_GAIN * BACKED_YAW : YAW_GAIN * 0.3) - s.yaw * YAW_DAMP) * dt
      s.drift = 0
      if (Math.abs(s.yaw) > 0.05 && !grab.current && !tackRef.current) {
        s.drift = s.yaw * dt
        const n = wrap(h + s.drift)
        headingRef.current = n
        setHeading(n)
      }

      // Wind tunnel: eddies shed off a stalled sail, then streamlines through the flow.
      if (modeRef.current === 'flow') {
        // The air sees a steady sail: flat while luffing (not the flapping), full otherwise.
        const pts = sailPoints(s.boom, luffing ? 0 : draft, h, SAIL_PANELS, s.boomSide)
        const bound = solveSail(pts, stream, s.shed, 2)
        const all = [...bound, ...s.shed]
        // Eddies drift with the air and fade.
        s.shed = s.shed
          .map((v) => {
            const u = velocity(v, stream, all.filter((w) => w !== v))
            return { ...v, x: v.x + u.x * AIR_SPEED * dt, y: v.y + u.y * AIR_SPEED * dt, g: v.g * Math.exp(-dt / 3), age: (v.age ?? 0) + dt }
          })
          .filter((v) => (v.age ?? 0) < 6 && Math.abs(v.x) < 500 && Math.abs(v.y) < 500)
        // A stalled sail sheds eddies, off the luff and the leech in turn: over-sheeted on a reach,
        // or square across the wind on a run (a flat plate across the flow, a vortex street).
        if (state === 'stalled') {
          s.shedClock -= dt
          if (s.shedClock <= 0) {
            // Alternately off the luff (leeward side) and the leech, like a vortex street.
            const total = bound.reduce((t, v) => t + v.g, 0)
            const severity = Math.max(0.45, Math.min(1, (attack - 30) / 25))
            const g = 150 * sp * severity * (0.75 + Math.random() * 0.5)
            const from = s.shedLuff
              ? { x: pts[1].x + lee.x * 8, y: pts[1].y + lee.y * 8 }
              : { x: pts[SAIL_PANELS].x + a.x * 6, y: pts[SAIL_PANELS].y + a.y * 6 }
            s.shed.push({ ...from, g: (s.shedLuff ? 1 : -1) * Math.sign(total || 1) * g, core: 14, age: 0 })
            s.shedLuff = !s.shedLuff
            s.shedClock = 0.26 / Math.max(0.5, sp)
          }
        }
        // Streamlines on their own slower clock; the eddies move every frame.
        s.flowClock -= dt
        // While the boat turns or the sail re-trims, every frame; with only eddies moving, on the
        // slower clock.
        const method = lineStyleRef.current
        const key = `${h}|${s.boom.toFixed(1)}|${state}|${method}|${feel.toFixed(3)}`
        const moving = key !== s.flowKey
        const rebuild = moving || (s.shed.length > 0 && s.flowClock <= 0)
        if (rebuild) {
          s.flowKey = key
          s.flowClock = FLOW_REFRESH
          // Exact field: the Kutta condition attached; a stalled sail carries less circulation.
          // The windy layer reads it each frame; Lines draws its streamlines.
          // Deep stall (sail across the wind) carries little circulation: the air no longer races
          // round the mast; the wind shadow behind it churns instead.
          // Oversheeted but still attached, the boundary layer thickens and the circulation falls
          // short of the Kutta value (so the windward air keeps streaming aft past the telltale).
          const circulation =
            state !== 'stalled'
              ? 1 - 0.4 * Math.max(0, Math.min(1, (attack - 18) / 12))
              : // Stalled: lift (circulation) keeps falling the further past the stall, so the air
                // still splits near the luff and the windward telltale streams aft.
                Math.max(0, 0.6 - 0.025 * (attack - 30))
          // Trailing-edge separation: from 22° the flow breaks away at the leech, creeping forward.
          const sepFrom = state === 'stalled' ? 0 : 1 - Math.max(0, Math.min(1, (attack - 22) / 8))
          const exact = sailField(pts, stream, circulation, s.shed)
          const lines = method === 'lines' ? contourStreamlines(exact, VIEW, 26) : []
          s.calm = s.shed.length ? sailField(pts, stream, circulation, []) : exact
          s.field = withWake(
            exact,
            state === 'stalled' || (state === 'attached' && sepFrom < 0.95)
              ? { luff: pts[0], leech: pts[SAIL_PANELS], dir: a, reach: 300, from: sepFrom }
              : null,
          )
          // Wind shadow: the dead, turbulent air behind any stalled sail (over-sheeted or downwind),
          // or a backed one (pushed out, the wind on its wrong side: the flow can't follow it).
          let wake: Wake | null = null
          if (state === 'stalled' || state === 'backed') {
            const luff = pts[0]
            const leech = pts[SAIL_PANELS]
            const reach = 260
            const spread = 0.25 * Math.hypot(leech.x - luff.x, leech.y - luff.y)
            const across = { x: -a.y, y: a.x }
            const side = (leech.x - luff.x) * across.x + (leech.y - luff.y) * across.y >= 0 ? 1 : -1
            const far = (p: { x: number; y: number }, out: number) => ({
              x: p.x + a.x * reach + across.x * out * side,
              y: p.y + a.y * reach + across.y * out * side,
            })
            const l2 = far(luff, -spread)
            const e2 = far(leech, spread)
            const mid = { x: (luff.x + leech.x) / 2, y: (luff.y + leech.y) / 2 }
            // (A backed sail bellies the other way.)
            const ctrl = sailPoints(s.boom, state === 'backed' ? -14 : 14, h, 2, s.boomSide)[1]
            wake = {
              d: `M ${luff.x} ${luff.y} Q ${ctrl.x} ${ctrl.y} ${leech.x} ${leech.y} L ${e2.x} ${e2.y} L ${l2.x} ${l2.y} Z`,
              from: mid,
              to: { x: mid.x + a.x * reach, y: mid.y + a.y * reach },
            }
          }
          setFlow({ lines, eddies: s.shed, wake, state, attack, speed: sp * AIR_SPEED })
        } else {
          setFlow((f) =>
            f.state === state && Math.abs(f.attack - attack) < 0.05 && f.eddies === s.shed ? f : { ...f, eddies: s.shed, state, attack },
          )
        }
      } else {
        s.shed = []
        s.flowKey = ''
        setFlow((f) => (f.state === state && Math.abs(f.attack - attack) < 0.05 ? f : { ...f, state, attack }))
      }

      setPose((p) => {
        const next = {
          heading: h,
          boom: s.boom,
          draft,
          flutter: luff,
          wave: s.t,
          rudder: s.rudder,
          crewX: s.crewX,
          boomSide: s.boomSide,
          boatV: s.boatV,
          accel: s.accel,
          feel,
          helm: { ce, clr, force: { ...s.force }, moment, hold: s.holdM },
        }
        const still =
          luff === 0 &&
          p.heading === next.heading &&
          p.boomSide === next.boomSide &&
          Math.abs(p.boatV - next.boatV) < 0.0005 &&
          Math.abs(p.feel - next.feel) < 0.0005 &&
          Math.abs(p.boom - next.boom) < 0.01 &&
          Math.abs(p.draft - next.draft) < 0.01 &&
          Math.abs(p.helm.moment - next.helm.moment) < 0.05 &&
          Math.abs(p.rudder - next.rudder) < 0.01 &&
          Math.abs(p.crewX - next.crewX) < 0.01
        return still ? p : next
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(null), 1100)
    return () => clearTimeout(t)
  }, [flash])

  const turnTo = (h: number) => {
    const n = wrap(h)
    headingRef.current = n
    setHeading(n)
  }

  /**
   * Turn the wind to `d` on screen. The boat holds its course over the ground, so its angle to the
   * wind (the heading the physics sees) changes by the same amount the other way.
   */
  const turnWind = (d: number) => {
    const n = wrap(d)
    const delta = wrap(n - windRef.current)
    windRef.current = n
    setWind(n)
    const was = wrap(headingRef.current)
    turnTo(was - delta)
    // Headed into the no-sail zone by the wind (not the tutorial's lessons): tack.
    const now = wrap(headingRef.current)
    if (autoTackRef.current && !tutActiveRef.current && !tackRef.current && !grab.current && Math.abs(was) >= NO_GO && Math.abs(now) < NO_GO && Math.sign(now || was) === Math.sign(was)) {
      startTack(Math.sign(was))
    }
  }

  /** Tack (turn the bow through the wind) from the side `side` to close-hauled on the other. */
  const startTack = (side: number) => {
    tackRef.current = { side }
    setFlash({ text: 'Tack!', key: performance.now() })
    let last = performance.now()
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      if (!tackRef.current || grab.current) {
        tackRef.current = null
        return
      }
      // Heading measured toward the new tack: from about -35 (old side) up to TACK_TO.
      const along = -side * wrap(headingRef.current)
      if (along >= TACK_TO) {
        tackRef.current = null
        return
      }
      // Quick through the wind, easing onto the new course.
      const rate = Math.max(20, Math.min(70, (TACK_TO - along) * 3))
      turnTo(headingRef.current - side * Math.min(rate * dt, TACK_TO - along))
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }

  /** Bearing (degrees clockwise from up, on screen) of a pointer from the centre of the diagram. */
  const bearing = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    const m = svg.getScreenCTM()!.inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return (Math.atan2(p.x, -p.y) * 180) / Math.PI
  }

  const onGrab = (e: React.PointerEvent) => {
    e.preventDefault()
    if (!allowRef.current.steer) return
    svgRef.current!.setPointerCapture(e.pointerId)
    // Turn about the centre, keeping hold of whichever part of the boat was grabbed.
    grab.current = { offset: wrap(bearing(e) - windRef.current - headingRef.current), id: e.pointerId }
    setDragging(true)
  }
  // The band outside the ring turns the wind, keeping hold of the point grabbed.
  const onWindGrab = (e: React.PointerEvent) => {
    e.preventDefault()
    if (!allowRef.current.wind) return
    svgRef.current!.setPointerCapture(e.pointerId)
    grab.current = { offset: wrap(bearing(e) - windRef.current), id: e.pointerId, wind: true }
    setDragging(true)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!grab.current || grab.current.id !== e.pointerId) return
    if (grab.current.wind) turnWind(bearing(e) - grab.current.offset)
    else turnTo(bearing(e) - windRef.current - grab.current.offset)
  }
  const onUp = (e: React.PointerEvent) => {
    if (grab.current?.id !== e.pointerId) return
    grab.current = null
    setDragging(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const allow = allowRef.current
      const steerKey = e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'g' || e.key === 'G'
      const sheetKey = e.key === 'ArrowUp' || e.key === 'ArrowDown'
      const windKey = e.key === '[' || e.key === ']'
      if ((steerKey && !allow.steer) || (sheetKey && !allow.sheet) || (windKey && !allow.wind)) {
        if (steerKey || sheetKey) e.preventDefault()
        return
      }
      if (e.key === 'ArrowLeft') turnTo(headingRef.current - (e.shiftKey ? 15 : 3))
      else if (e.key === 'ArrowRight') turnTo(headingRef.current + (e.shiftKey ? 15 : 3))
      else if (e.key === 'g' || e.key === 'G') gybeRef.current = true
      else if (e.key === '[') turnWind(windRef.current - 5)
      else if (e.key === ']') turnWind(windRef.current + 5)
      else if (e.key === 'ArrowUp') setSheet((v) => Math.max(0, (v ?? sheetPercent(null, headingRef.current, apparentRef.current * sim.current.boatV)) - 2))
      else if (e.key === 'ArrowDown') setSheet((v) => Math.min(100, (v ?? sheetPercent(null, headingRef.current, apparentRef.current * sim.current.boatV)) + 2))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Scroll wheel over the water works the mainsheet: wheel down sheets in, up eases out.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    let acc = 0
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (!allowRef.current.sheet) return
      // Trackpads send many small deltas, a mouse wheel a few big ones: step 1% per 25 px.
      acc -= e.deltaMode === 1 ? e.deltaY * 25 : e.deltaY
      const step = Math.trunc(acc / 25)
      if (!step) return
      acc -= step * 25
      setSheet((v) => {
        const from = v ?? sheetPercent(null, headingRef.current, apparentRef.current * sim.current.boatV)
        return Math.max(0, Math.min(100, Math.round(from + step)))
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const stream = useMemo(() => apparentWind(heading, pose.feel), [heading, pose.feel])
  // The best speed this heading allows with perfect trim (rounded heading, so it's cheap).
  const maxSpeed = useMemo(() => potentialSpeed(Math.round(heading), apparent), [heading, apparent])
  // Where the telltales sit (world units), for the CFD read-back; rounded so it rarely changes.
  const telltaleAt = useMemo(() => {
    const q = sailPoints(Math.round(pose.boom), 14, heading, 10, pose.boomSide)[3]
    return { x: Math.round(q.x / 4) * 4, y: Math.round(q.y / 4) * 4 }
  }, [pose.boom, pose.boomSide, heading])
  // The CFD sail: steady (flat while luffing), from the drawn boom angle.
  // (A little shallower in the tunnel: at its Reynolds number the full drawn camber would peel
  // off at the leech even at the right trim.)
  const cfdSail = useMemo(
    () => sailPoints(pose.boom, flow.state === 'luffing' ? 0 : 10, pose.heading, SAIL_PANELS, pose.boomSide),
    [pose.boom, pose.boomSide, pose.heading, flow.state],
  )
  // The tunnel's air: turned a little toward the sail, to match the model's flow to the real sail's (cfd/match.ts).
  const cfdStream = useMemo(() => tunnelStream(stream, cfdSail), [stream, cfdSail])
  const pos = pointOfSail(heading)
  const off = Math.round(offWind(heading))
  const tack = tackName(pose.boomSide, heading)
  const marker = { x: Math.sin((heading * Math.PI) / 180) * RING, y: -Math.cos((heading * Math.PI) / 180) * RING }

  const tog = (on: boolean) =>
    `rounded-md border px-2 py-1 font-medium ${on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 hover:bg-neutral-100'}`
  // Attached but over-sheeted: the flow breaking away at the leech, on its way to a stall.
  const partial = flow.state === 'attached' && flow.attack > PARTIAL_FROM

  // The tutorial: starts by itself on a first visit, and can be replayed from the options.
  const tut = useTutorial(
    { heading: wrap(heading), pos: pos.name, flow: flow.state, partial, sheet, tack, wind },
    {
      setHeading: turnTo,
      setSheet,
      setWind: turnWind,
      shiftWind: (delta) => {
        // Swing the wind over a second and a half, eased, the boat holding its course.
        const from = windRef.current
        const t0 = performance.now()
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / 1500)
          turnWind(from + delta * k * k * (3 - 2 * k))
          if (k < 1) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      },
      pushOut: (on) => {
        setPushOut(on)
        if (on) setSheet((v) => Math.max(v ?? 0, 60))
      },
    },
  )
  useEffect(() => {
    allowRef.current = tut.allow
    tutActiveRef.current = tut.active
  }, [tut.allow, tut.active])
  const focus = tut.ticked ? null : (tut.step?.focus ?? null)
  // Sailing blind (the tutorial's challenge): no wind, diagram or air until it's done.
  const blind = !!tut.step?.blind && !tut.ticked && !peek
  const tutorialCard = tut.step && tut.index !== null && (
    <TutorialCard
      step={tut.step}
      index={tut.index}
      ticked={tut.ticked}
      progress={tut.progress}
      visited={tut.visited}
      onNext={tut.next}
      onBack={tut.back}
      onSkip={tut.skip}
      onFinish={tut.finish}
      onPushOut={() => {
        setPushOut(true)
        setSheet((v) => Math.max(v ?? 0, 60))
      }}
      className={short ? 'border-0 p-0 shadow-none' : ''}
      debug={
        debug && (
          <div className="mt-2 flex flex-col gap-1 border-t border-dashed border-neutral-300 pt-2 text-[11px] text-neutral-500">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold tracking-wider uppercase">Debug</span>
              <label className="flex items-center gap-1">
                step
                <select value={tut.index ?? 0} onChange={(e) => tut.goTo(Number(e.target.value))} className="rounded border border-neutral-300 px-1">
                  {TUTORIAL.map((s, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => tut.goTo(tut.index ?? 0)} className="rounded border border-neutral-300 px-1.5">
                restart step
              </button>
              {tut.step?.blind && (
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={peek} onChange={(e) => setPeek(e.target.checked)} /> peek
                </label>
              )}
            </div>
            <div className="tabular-nums">
              {pos.name} · {off}° off ({wrap(heading).toFixed(0)}°) · {tack} · wind {compass(wind)}° · attack {flow.attack.toFixed(0)}° · {flow.state}
              {partial ? ' (partial)' : ''} · sheet {sheet === null ? 'best' : `${sheet}%`}
            </div>
          </div>
        )
      }
    />
  )
  const flowLabel = partial ? PARTIAL_CHIP : FLOW_CHIP[flow.state]
  const iconColor = partial ? PARTIAL_COLOR : FLOW_ICON_COLOR[flow.state]
  const helmTend = helmTendency(pose.helm.moment, wrap(pose.heading))
  const pct = sheetPercent(sheet, heading, pose.feel)

  // The mainsheet: a control in the view (bottom right), not a setting in the panel. Vertical,
  // out at the top and in at the bottom: pull it down to sheet in.
  // The sheet slider's track, for turning a pointer position into a setting.
  const sheetTrack = useRef<HTMLDivElement>(null)
  const sheetFrom = (e: React.PointerEvent) => {
    const r = sheetTrack.current!.getBoundingClientRect()
    // Out at the top, in at the bottom.
    setSheet(Math.round(Math.max(0, Math.min(1, (r.bottom - e.clientY) / r.height)) * 100))
  }
  const sheetLocked = !tut.allow.sheet
  // The mainsheet: a light control in the view (bottom right), not a setting in the panel, kept
  // see-through so the diagram shows behind it. Vertical, out at the top and in at the bottom:
  // pull it down to sheet in.
  const sheetBtn = (on: boolean) =>
    `w-full rounded-md border px-1 py-0.5 text-[11px] font-medium whitespace-nowrap disabled:opacity-40 ${on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300/80 bg-white/60 hover:bg-white'}`
  const sheetControl = (
    <div
      className={`absolute right-2 bottom-2 z-10 flex w-16 flex-col items-center gap-1 rounded-lg bg-white/35 px-1 py-1.5 text-[11px] text-neutral-600 ${sheetLocked ? 'opacity-60' : ''}`}
    >
      <span className="text-[10px] font-semibold tracking-wider text-neutral-800 uppercase">Sheet</span>
      <span className="text-[10px] leading-none text-neutral-500">out</span>
      <div
        ref={sheetTrack}
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-disabled={sheetLocked}
        aria-orientation="vertical"
        aria-label="Mainsheet: how far out it lets the boom go, 0 to 100% (down sheets in)"
        onPointerDown={(e) => {
          if (sheetLocked) return
          e.currentTarget.setPointerCapture(e.pointerId)
          sheetFrom(e)
        }}
        onPointerMove={(e) => {
          if (!sheetLocked && e.currentTarget.hasPointerCapture(e.pointerId)) sheetFrom(e)
        }}
        className={`relative h-28 w-8 touch-none short:h-20 wide:h-40 ${sheetLocked ? 'cursor-not-allowed' : 'cursor-ns-resize'} ${focus === 'sheet' ? 'tut-focus' : ''}`}
      >
        {/* A thin line, the sheet's length in (below the thumb) a little darker. */}
        <span className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-neutral-400/45" />
        <span className="absolute bottom-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-neutral-800/70" style={{ top: `${100 - pct}%` }} />
        <span
          className="absolute left-1/2 h-4 w-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-neutral-900 shadow"
          style={{ bottom: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] leading-none text-neutral-500">in</span>
      <span className="font-medium tabular-nums text-neutral-800">{pct}%</span>
      <button
        type="button"
        onClick={() => setSheet(null)}
        disabled={sheetLocked || !!tut.step?.noBest}
        aria-pressed={sheet === null}
        title="Best trim: the sheet follows the wind for you"
        className={`${sheetBtn(sheet === null)} ${focus === 'best' ? 'tut-focus' : ''}`}
      >
        Best
      </button>
      <button
        type="button"
        onClick={() => {
          // Push the boom out by hand: it stays at the sheet setting even where the wind would
          // swing it in, so the sail backs (well out, so it does).
          const on = !pushOut
          setPushOut(on)
          if (on) setSheet((v) => Math.max(v ?? 0, 60))
        }}
        disabled={sheetLocked}
        aria-pressed={pushOut}
        title="Push the boom out by hand to back the sail (out of irons, or to slow down)"
        className={sheetBtn(pushOut)}
      >
        Push out
      </button>
    </div>
  )

  // The fuller readout: in the top-left box when Detailed is on, else in the panel.
  const details = (
    <>
      <div>
        <span className="font-medium text-neutral-800">{pos.name}</span> · {off}° off the wind
      </div>
      <div>
        Heading <span className="tabular-nums">{compass(pose.heading + wind)}°</span> · wind from{' '}
        <span className="tabular-nums">{compass(wind)}°</span>
      </div>
      <div>
        Speed <span className="font-semibold tabular-nums text-neutral-800">{Math.abs(pose.boatV * WIND_KNOTS).toFixed(1)} kn</span>
        {pose.boatV < -0.005 && pushOut && <span style={{ color: COLORS.course }}> astern</span>}
        {pose.boatV > PLANE_SPEED && <span className="ml-1 rounded bg-neutral-900 px-1 py-px text-[10px] font-semibold text-white">planing</span>}
        {' '}· max {(maxSpeed.v * WIND_KNOTS).toFixed(1)} kn · wind {WIND_KNOTS} kn
      </div>
      <div>
        Boom {Math.round(Math.abs(pose.boom))}°{Math.abs(pose.boom) < sheetLimit(sheet, heading, pose.feel) - 2 ? ' (slack)' : ''} · attack{' '}
        {Math.round(flow.state === 'backed' ? flow.attack : Math.max(0, flow.attack))}°
        {apparent > 0 && <> · apparent wind {Math.round(apparentAngle(heading, pose.feel))}° off the bow</>}
      </div>
      <div>{partial ? 'Flow starting to break away at the leech: ease the sheet a little.' : FLOW_TEXT[flow.state].what}</div>
      <div className="flex items-center gap-1.5">
        <span className="inline-block h-0.5 w-3 shrink-0 rounded" style={{ background: TELLTALE.port }} />
        <span className="inline-block h-0.5 w-3 shrink-0 rounded" style={{ background: TELLTALE.starboard }} />
        <span>{telltaleAdvice(flow.attack, flow.state === 'luffing', pose.boomSide)}</span>
      </div>
      {mode === 'cfd' && <div className="text-neutral-500">Live CFD (experimental): a small-scale model run at matched conditions: the air in the tunnel is turned a little toward the sail, so it stalls where a real sail would.</div>}
    </>
  )

  // The quick toggles down the left of the scene: the visualiser (or none) and the overlays.
  const visual = !showFlow ? 'off' : mode === 'cfd' ? 'cfd' : lineStyle
  const setVisual = (v: 'lines' | 'windy' | 'cfd' | 'off') => {
    setShowFlow(v !== 'off')
    if (v === 'cfd') setMode('cfd')
    else {
      setMode('flow')
      if (v !== 'off') setLineStyle(v)
    }
  }
  const quickBtn = (on: boolean) =>
    `flex items-center gap-1.5 rounded-md border p-1.5 text-left font-medium whitespace-nowrap landscape:pr-2.5 ${on ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'}`
  // An icon, with its name beside it where there is room (landscape and big screens; a tooltip on a phone).
  const quickLabel = (icon: QuickIcon, label: string) => (
    <>
      {QUICK_ICONS[icon]}
      <span className="hidden landscape:inline wide:inline short:hidden">{label}</span>
    </>
  )
  const quick = (
    <div className="absolute bottom-2 left-2 z-10 flex flex-col gap-1.5 rounded-md bg-white/85 p-1.5 text-xs shadow-sm short:flex-row short:items-end">
      <div className="flex gap-1 landscape:flex-col" role="group" aria-label="Visualiser">
        <span className="self-center text-[10px] font-semibold tracking-wider text-neutral-500 uppercase landscape:self-start short:hidden">Air</span>
        {(
          [
            ['lines', 'Lines', 'Streamlines: the paths the air takes round the sail'],
            ['windy', 'Windy', 'Particles drifting with the air'],
            ['cfd', 'CFD', 'Live fluid simulation (experimental)'],
            ['off', 'Off', 'No visualiser'],
          ] as const
        )
          .filter(([v]) => v !== 'cfd' || cfdOk)
          .map(([v, label, title]) => (
            <button key={v} type="button" aria-pressed={visual === v} aria-label={label} title={`${label}: ${title}`} onClick={() => setVisual(v)} className={quickBtn(visual === v)}>
              {quickLabel(v, label)}
            </button>
          ))}
      </div>
      {cfdError && <div className="max-w-44 text-[10px] leading-tight text-red-700">CFD stopped: {cfdError}</div>}
      <div className="flex gap-1 landscape:flex-col" role="group" aria-label="Overlays">
        <span className="self-center text-[10px] font-semibold tracking-wider text-neutral-500 uppercase landscape:self-start short:hidden">Show</span>
        <button type="button" onClick={() => setShowForces((v) => !v)} aria-pressed={showForces} title="Physics: the sail's and the daggerboard's forces, leeway, thrust and drag" aria-label="Physics" className={quickBtn(showForces)}>
          {quickLabel('physics', 'Physics')}
        </button>
        <button type="button" onClick={() => setShowHelm((v) => !v)} aria-pressed={showHelm} title="Helm: the sail's turning moment on the boat (weather or lee helm)" aria-label="Helm" className={quickBtn(showHelm)}>
          {quickLabel('helm', 'Helm')}
        </button>
        <button type="button" onClick={() => setShowChord((v) => !v)} aria-pressed={showChord} title="Chord: the sail's chord line and the apparent wind; the angle between them is the angle of attack" aria-label="Chord" className={quickBtn(showChord)}>
          {quickLabel('chord', 'Chord')}
        </button>
        <button type="button" onClick={() => setShowApparent((v) => !v)} aria-pressed={showApparent} aria-label="Apparent wind" title="Apparent wind: where the wind the sail feels comes from (the true wind plus the boat's own motion), and a ghost of the points of sail turned to it" className={quickBtn(showApparent)}>
          {quickLabel('apparent', 'Apparent')}
        </button>
        <button type="button" onClick={() => setShowCompass((v) => !v)} aria-pressed={showCompass} aria-label="Compass" title="Compass: N E S W round the diagram, and the boat's heading" className={quickBtn(showCompass)}>
          {quickLabel('compass', 'Compass')}
        </button>
        <button type="button" onClick={() => setLearning((v) => !v)} aria-pressed={learning} aria-label="Learning mode" title="Learning mode: hides the names, angles, tack and flow state; only the point of sail you're on is named" className={quickBtn(learning)}>
          {quickLabel('learn', 'Learn')}
        </button>
      </div>
    </div>
  )

  // Everything that folds away under More (or sits in the side panel on a big screen).
  const panelBody = (
    <div className="flex flex-col gap-3">

      <section className="flex flex-col gap-1.5">
        <h2 className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Overlays</h2>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setShowPolar((v) => !v)} aria-pressed={showPolar} title="Polar diagram: the best speed at every angle off the wind, and the best VMG angles" className={tog(showPolar)}>
            Polar
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Boat</h2>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => (gybeRef.current = true)}
            disabled={!canGybe(heading, pose.boomSide)}
            title="Gybe: swing the boom across (near a run, or by the lee). Key: G"
            className="rounded-md border border-neutral-300 px-2 py-1 font-medium hover:bg-neutral-100 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            Gybe
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Wind</h2>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTrueOnly((v) => !v)}
            aria-pressed={trueOnly}
            title="True wind only: leave out the wind of the boat's own motion, so the sail feels the true wind alone"
            className={tog(trueOnly)}
          >
            True wind only
          </button>
          <button
            type="button"
            onClick={() => setAutoTack((v) => !v)}
            aria-pressed={autoTack}
            title="Auto-tack: when turning the wind heads the boat into the no-sail zone, it tacks onto close-hauled on the other tack"
            className={tog(autoTack)}
          >
            Auto-tack
          </button>
        </div>
        <label
          className={`flex items-center gap-2 ${trueOnly ? 'opacity-40' : ''}`}
          title="How much of the boat's own speed the sail feels as wind: 0 is the true wind alone, 1 the real apparent wind"
        >
          <span className="font-medium">Apparent</span>
          <input
            type="range"
            min={0}
            max={APPARENT_MAX}
            step={0.1}
            value={apparentSetting}
            disabled={trueOnly}
            onChange={(e) => setApparent(Number(e.target.value))}
            className="min-w-0 flex-1 accent-neutral-900"
            aria-label="Apparent wind: how much of the boat's speed to add, from 0 (true wind) to 2"
          />
          <span className="w-8 tabular-nums text-neutral-600">×{apparentSetting.toFixed(1)}</span>
        </label>
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Readout</h2>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setDetailed((v) => !v)}
            aria-pressed={detailed}
            title="Detailed readout: speed, trim, angle of attack and what the telltales say, in the box at the top left"
            className={tog(detailed)}
          >
            Detailed readout
          </button>
        </div>
        {!detailed && !learning && <div className="flex flex-col gap-0.5 text-neutral-600">{details}</div>}
        {showForces && !wide && <ForceSum force={pose.helm.force} heading={pose.heading} boatV={pose.boatV} />}
      </section>

      <section className="flex flex-col gap-1.5">
        <h2 className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">Help</h2>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPanelOpen(false)
              setLearning(false)
              tut.start()
            }}
            title="Step-by-step introduction: steering, the points of sail, trimming the sail and wind shifts"
            className={tog(false)}
          >
            ▶ Tutorial
          </button>
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-2 text-neutral-500">
        <button type="button" onClick={() => setDebug((v) => !v)} aria-pressed={debug} title="Debug: try out different visual styles" className={`rounded-md border px-2 py-1 ${debug ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 hover:bg-neutral-100'}`}>
          Debug
        </button>
        {debug && (
          <label className="flex items-center gap-1 text-neutral-600">
            Astern
            <select value={sternStyle} onChange={(e) => setSternStyle(e.target.value as SternwayStyle)} className="rounded border border-neutral-300 bg-white px-1 py-0.5">
              <option value="slide">Slide</option>
              <option value="pulse">Pulse</option>
              <option value="static">Static</option>
            </select>
          </label>
        )}
        <span className="hidden short:contents">
          <button type="button" onClick={() => setDark((v) => !v)} className="rounded-md border border-neutral-300 px-2 py-1 hover:bg-neutral-100">
            {dark ? '☀ Light' : '☾ Dark'}
          </button>
          <a href="../apps/" className="rounded-md border border-neutral-300 px-2 py-1 hover:bg-neutral-100">
            All apps
          </a>
        </span>
        <span className="w-full text-[11px]">
          Drag the boat to turn it<span className="hidden md:inline"> · ← → turn · ↑ ↓ or scroll: sheet · G: gybe</span>
        </span>
      </section>
    </div>
  )

  return (
    <div className="flex h-full flex-col bg-white text-neutral-900">
      <header className="flex items-center justify-between border-b border-neutral-200 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 short:hidden">
        <h1 className="text-sm font-semibold tracking-tight">Points of Sail</h1>
        <div className="flex items-center gap-1">
          {full.can && (
            <button
              type="button"
              onClick={full.toggle}
              aria-pressed={full.on}
              title={full.on ? 'Leave full screen' : 'Full screen'}
              className="rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            >
              {full.on ? '✕ Exit full screen' : '⛶ Full screen'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDark((v) => !v)}
            aria-pressed={dark}
            title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            {dark ? '☀ Light' : '☾ Dark'}
          </button>
          <a href="../apps/" className="rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
            All apps
          </a>
        </div>
      </header>
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden landscape:flex-row wide:flex-row">
        {/* The scene: fills everything the controls leave */}
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden" style={{ background: COLORS.water }}>
          <svg
            ref={svgRef}
            className="absolute inset-0 h-full w-full select-none"
            viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            // Overflow shows the band outside the ring (the wind handle) in the spare space round
            // the view.
            style={{ cursor: dragging ? 'grabbing' : undefined, touchAction: 'none', overflow: 'visible' }}
            role="img"
            aria-label={`Dinghy heading ${off}° off the wind: ${pos.name}, ${tack}`}
          >
            <SceneTurn.Provider value={wind}>
            {/* The wind handle: a band round the outside of the ring. Drag it to turn the wind. */}
            <path
              d={`M 0 ${-WIND_BAND.to} A ${WIND_BAND.to} ${WIND_BAND.to} 0 1 1 0 ${WIND_BAND.to} A ${WIND_BAND.to} ${WIND_BAND.to} 0 1 1 0 ${-WIND_BAND.to} Z M 0 ${-WIND_BAND.from} A ${WIND_BAND.from} ${WIND_BAND.from} 0 1 0 0 ${WIND_BAND.from} A ${WIND_BAND.from} ${WIND_BAND.from} 0 1 0 0 ${-WIND_BAND.from} Z`}
              fill="transparent"
              fillRule="evenodd"
              onPointerDown={onWindGrab}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            />
            <g pointerEvents="none" fontSize={11} fill={COLORS.muted} fillOpacity={0.8} letterSpacing={0.5} display={blind ? 'none' : undefined}>
              <defs>
                {/* Clockwise for the top and right, anticlockwise for the bottom and left, so all read upright-ish. */}
                <path id="wind-cw" d={`M 0 ${WIND_LABEL_R} A ${WIND_LABEL_R} ${WIND_LABEL_R} 0 1 1 0 ${-WIND_LABEL_R} A ${WIND_LABEL_R} ${WIND_LABEL_R} 0 1 1 0 ${WIND_LABEL_R}`} />
                <path id="wind-ccw" d={`M 0 ${-WIND_LABEL_R - 8} A ${WIND_LABEL_R + 8} ${WIND_LABEL_R + 8} 0 1 0 0 ${WIND_LABEL_R + 8} A ${WIND_LABEL_R + 8} ${WIND_LABEL_R + 8} 0 1 0 0 ${-WIND_LABEL_R - 8}`} />
              </defs>
              {/* Along the clockwise path (starting at the bottom): the top at 50%, the right at 75%. */}
              {[50, 75].map((at) => (
                <text key={`cw-${at}`} textAnchor="middle">
                  <textPath href="#wind-cw" startOffset={`${at}%`}>
                    ⟲ drag to turn the wind ⟳
                  </textPath>
                </text>
              ))}
              {/* Along the anticlockwise path (starting at the top): the left at 25%, the bottom at 50%. */}
              {[25, 50].map((at) => (
                <text key={`ccw-${at}`} textAnchor="middle">
                  <textPath href="#wind-ccw" startOffset={`${at}%`}>
                    ⟲ drag to turn the wind ⟳
                  </textPath>
                </text>
              ))}
            </g>
            {/* The compass: fixed on screen, north up: just N E S W and the boat's heading. */}
            {showCompass && (
            <g pointerEvents="none">
              {(
                [
                  [0, 'N'],
                  [90, 'E'],
                  [180, 'S'],
                  [270, 'W'],
                ] as const
              ).map(([d, name]) => {
                const t = (d * Math.PI) / 180
                return (
                  <text
                    key={name}
                    x={Math.sin(t) * COMPASS.label}
                    y={-Math.cos(t) * COMPASS.label}
                    dy="0.35em"
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={700}
                    fill={name === 'N' ? COLORS.course : COLORS.ink}
                    fillOpacity={0.85}
                  >
                    {name}
                  </text>
                )
              })}
              {/* The boat's heading on the compass */}
              {(() => {
                const t = ((pose.heading + wind) * Math.PI) / 180
                const r = COMPASS.tick - 2
                const p = { x: Math.sin(t) * r, y: -Math.cos(t) * r }
                const u = { x: Math.sin(t), y: -Math.cos(t) }
                const n = { x: -u.y, y: u.x }
                return (
                  <path
                    d={`M ${p.x} ${p.y} L ${p.x + u.x * 9 + n.x * 5} ${p.y + u.y * 9 + n.y * 5} L ${p.x + u.x * 9 - n.x * 5} ${p.y + u.y * 9 - n.y * 5} Z`}
                    fill={COLORS.ink}
                  />
                )
              })()}
            </g>
            )}
            {/* The whole scene turned to the wind. */}
            <g transform={`rotate(${wind})`}>
            <Dinghy pose={pose} onGrab={onGrab} layer="hull" />
            {/* The simulated air over the hull, under the rig, so the boom and sail stay clear. */}
            {mode === 'cfd' && showFlow && !blind && <CfdLayer sail={cfdSail} stream={cfdStream} onFail={cfdFailed} probe={cfdProbe} probeAt={telltaleAt} />}
            {/* The air only round the boat: it fades out before the ring's labels, to keep them clear. */}
            <defs>
              <radialGradient id="flow-fade" gradientUnits="userSpaceOnUse" cx={0} cy={0} r={FLOW_CLEAR.to}>
                <stop offset={FLOW_CLEAR.from / FLOW_CLEAR.to} stopColor="white" />
                <stop offset={1} stopColor="black" />
              </radialGradient>
              <mask id="flow-mask" maskUnits="userSpaceOnUse" x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h}>
                <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill="url(#flow-fade)" />
              </mask>
            </defs>
            <g mask="url(#flow-mask)">
              {mode === 'flow' && showFlow && !blind && lineStyle === 'windy' && <WindyLayer box={VIEW} getField={getField} airSpeed={AIR_SPEED * 0.7} />}
              {mode === 'flow' && showFlow && !blind && <FlowField lines={flow.lines} eddies={flow.eddies} wake={flow.wake} />}
            </g>
            {/* The diagram over the flow, so its names stay readable. */}
            {showApparent && !blind && (
              <GhostDiagram
                radius={RING}
                from={(Math.atan2(-stream.x, stream.y) * 180) / Math.PI}
                awa={apparentAngle(heading, pose.feel)}
                side={wrap(heading) >= 0 ? 1 : -1}
              />
            )}
            {!blind && <PointsOfSailDiagram radius={RING} current={pos.name} side={wrap(heading) >= 0 ? 1 : -1} reveal={tut.step?.checklist ? tut.visited : undefined} learning={learning || tut.active} />}
            {/* Wind from the top: inside the ring, under the no-sail zone's name, so no space is
                lost above the diagram. */}
            <g pointerEvents="none" transform={`translate(0 ${-RING + 46})`} fill={COLORS.ink} display={blind ? 'none' : undefined}>
              {/* Upright on screen, centred on its spot so it clears the arrow whichever way it points. */}
              <text textAnchor="middle" dy="-0.1em" fontSize={11} fontWeight={600} letterSpacing={1.5} transform={wind ? `rotate(${-wind})` : undefined}>
                WIND
              </text>
              <path d="M 0 12 V 34" stroke={COLORS.ink} strokeWidth={1.5} />
              <path d="M -5 28 L 0 35 L 5 28" fill="none" stroke={COLORS.ink} strokeWidth={1.5} strokeLinejoin="round" />
            </g>
            {/* Grab handle: the heading line and everything ahead of the bow turn the boat too */}
            <path
              d={(() => {
                const at = (deg: number, r: number) => {
                  const t = (deg * Math.PI) / 180
                  return `${(Math.sin(t) * r).toFixed(1)} ${(-Math.cos(t) * r).toFixed(1)}`
                }
                const h = pose.heading
                return `M ${at(h - 35, 60)} L ${at(h - 35, RING + 20)} A ${RING + 20} ${RING + 20} 0 0 1 ${at(h + 35, RING + 20)} L ${at(h + 35, 60)} Z`
              })()}
              fill="transparent"
              onPointerDown={onGrab}
              style={{ cursor: dragging ? 'grabbing' : 'grab' }}
            />
            {/* The tutorial's pointer: a pulsing dashed ring round the boat, or along the wind band. */}
            {(focus === 'boat' || focus === 'wind') && (
              <circle
                r={focus === 'boat' ? 100 : WIND_LABEL_R - 18}
                fill="none"
                stroke={COLORS.course}
                strokeWidth={2.5}
                strokeDasharray="8 7"
                className="animate-pulse"
                pointerEvents="none"
              />
            )}
            {/* Heading marker on the ring */}
            {!blind && <circle cx={marker.x} cy={marker.y} r={4.5} fill={COLORS.ink} pointerEvents="none" />}
            <Dinghy pose={pose} onGrab={onGrab} layer="rig" />
            {showHelm && <HelmLayer {...pose.helm} heading={wrap(pose.heading)} />}
            {showForces && <ForcesLayer {...pose.helm} heading={pose.heading} boatV={pose.boatV} />}
            {showChord && (
              <g transform={`rotate(${pose.heading})`}>
                <ChordLayer boom={pose.boom} awa={apparentAngle(pose.heading, pose.feel)} side={pose.boomSide} heading={pose.heading} />
              </g>
            )}
            {/* Going astern: chevrons streaming back from the transom */}
            {/* Always mounted: it fades itself in and out with the sternway */}
            <g transform={`rotate(${pose.heading})`}>
              <Sternway speed={pushOut ? -pose.boatV : 0} style={sternStyle} />
              {/* Gathering way forward: the same chevrons ahead of the bow */}
              <Sternway speed={pose.accel / 3} style={sternStyle} ahead />
            </g>
            {/* Telltales on the sail, either side, in the boat's frame */}
            <g transform={`rotate(${pose.heading})`}>
              <Telltales
                boom={pose.boom}
                boomSide={pose.boomSide}
                flutter={pose.flutter ?? 0}
                wave={pose.wave ?? 0}
                draft={pose.draft}
                attack={flow.attack}
                luffing={flow.state === 'luffing'}
                heading={pose.heading}
                sample={sampleAir}
              />
            </g>
            </g>
            </SceneTurn.Provider>
          </svg>

          {/* The state at a glance: the flow and the tack */}
          <div className="pointer-events-none absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-md bg-white/85 px-3 py-2 text-xs text-neutral-700 shadow-sm empty:hidden wide:px-2.5 wide:py-1.5">
            {/* On a phone on its side, two short lines (flow, then tack) to stay clear of the ring. */}
            {!learning && (
            <div className="flex items-center gap-1.5 text-base wide:text-xs short:grid short:grid-cols-[auto_auto] short:gap-x-2 short:gap-y-0 short:text-sm short:leading-snug">
              <span
                aria-hidden
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-base leading-none font-bold text-white wide:size-4 wide:text-[11px] short:row-span-2"
                style={{ background: iconColor }}
              >
                {/* The tilde sits small in the font: draw it larger, raised a little. */}
                {flow.state === 'luffing' ? <span className="-mt-1 text-xl wide:-mt-0.5 wide:text-sm">~</span> : flowLabel.icon}
              </span>
              <span className="font-semibold" style={{ color: partial ? PARTIAL_COLOR : flowLabel.color === 'ink' ? COLORS.ink : flowLabel.color === 'muted' ? COLORS.muted : COLORS.course }}>
                {flowLabel.name}
              </span>
              <span className="text-neutral-500 short:hidden">·</span>
              <span className="font-medium short:col-start-2" style={{ color: tack === 'Port tack' ? TELLTALE.port : tack === 'Starboard tack' ? TELLTALE.starboard : undefined }}>
                {tack}
              </span>
            </div>
            )}
            {detailed && !learning && !blind && <div className="mt-1.5 flex max-w-64 flex-col gap-0.5 border-t border-neutral-200 pt-1.5 text-neutral-600">{details}</div>}
            {showHelm && helmTend !== 'balanced' && (
              <div className="text-[11px]" style={{ color: helmTend === 'weather' ? COLORS.course : LEE_COLOR }}>
                {helmTend === 'weather' ? 'Weather helm' : 'Lee helm'}
              </div>
            )}
            {/* The force sum: here on a big screen; on a phone it would hide the diagram, so it's in the options. */}
            {showForces && wide && (
              <div className="max-w-56">
                <ForceSum force={pose.helm.force} heading={pose.heading} boatV={pose.boatV} />
              </div>
            )}
          </div>

          {/* Top right: full screen (on a short screen), the wind dial, then the polar. */}
          <div className="pointer-events-none absolute top-2 right-2 z-10 flex flex-col items-end gap-2">
          {short && full.can && (
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-md bg-white/85 p-1 text-xs shadow-sm">
              {full.can && (
                <button
                  type="button"
                  onClick={full.toggle}
                  aria-pressed={full.on}
                  title={full.on ? 'Leave full screen' : 'Full screen'}
                  aria-label={full.on ? 'Leave full screen' : 'Full screen'}
                  className="rounded-md border border-neutral-300 px-2 py-1 text-sm leading-none hover:bg-neutral-100"
                >
                  {full.on ? '✕' : '⛶'}
                </button>
              )}
            </div>
          )}
          {!blind && <WindDial wind={wind} onWind={(d) => allowRef.current.wind && turnWind(d)} highlight={focus === 'wind'} />}
          {showPolar && (
            <div className="pointer-events-auto origin-top-right scale-75 sm:scale-100">
              <PolarDiagram apparent={apparent} heading={heading} speed={Math.max(0, pose.boatV) * WIND_KNOTS} />
            </div>
          )}
          </div>
          {!tut.active && quick}
          {sheetControl}
          {tutorialCard && !short && (
            <div className="absolute bottom-2 left-1/2 z-20 w-[min(26rem,calc(100%-1rem))] -translate-x-1/2 portrait:left-2 portrait:w-[min(26rem,calc(100%-5.5rem))] portrait:translate-x-0">{tutorialCard}</div>
          )}
          {ironsHint && !learning && !tut.active && (
            <div className="absolute bottom-2 left-1/2 z-10 flex w-[min(28rem,calc(100%-1rem))] -translate-x-1/2 portrait:top-[4.75rem] portrait:bottom-auto short:w-[min(22rem,calc(100%-1rem))] items-center gap-2 rounded-md bg-white/95 px-3 py-2 text-xs text-neutral-700 shadow">
              <span>
                <span className="font-semibold" style={{ color: COLORS.course }}>
                  Stuck in irons?
                </span>{' '}
                Push the boom out to back the sail: the boat reverses and the bow swings away from the wind.
              </span>
              <button
                type="button"
                onClick={() => {
                  // Push the boom well out, so the sail backs.
                  setPushOut(true)
                  setSheet((v) => Math.max(v ?? 0, 60))
                }}
                className="shrink-0 rounded-md border border-neutral-900 bg-neutral-900 px-2 py-1 font-medium text-white"
              >
                Push out
              </button>
            </div>
          )}
          {flash && (
            <div
              key={flash.key}
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-[flash_1.1s_ease-out_forwards] rounded-md px-3 py-1.5 text-lg font-semibold text-white shadow"
              style={{ background: COLORS.course }}
            >
              {flash.text}
            </div>
          )}
        </div>

        {/* Controls: the sheet and best trim always; the rest folds away. Along the bottom in
            portrait, down the right-hand side in landscape. */}
        {short ? (
          // A phone on its side: the sheet as a tall slider down the right edge, for the right
          // thumb (the left one turns the boat); More opens beside it.
          <aside className="relative z-20 flex flex-row border-l border-neutral-200 bg-white pr-[env(safe-area-inset-right)] text-xs text-neutral-700">
            {/* On its side there's room for the options: always open beside the view. */}
            <div id="more-panel" className="w-56 overflow-y-auto p-3">
              {tutorialCard || panelBody}
            </div>
          </aside>
        ) : (
        <aside className="relative z-20 flex flex-col empty:hidden border-t border-neutral-200 bg-white text-xs text-neutral-700 pb-[env(safe-area-inset-bottom)] landscape:w-60 wide:w-60 wide:w-64 landscape:border-t-0 wide:border-t-0 landscape:border-l wide:border-l landscape:pb-0 wide:pb-0 landscape:pr-[env(safe-area-inset-right)] wide:pr-[env(safe-area-inset-right)]">
          {/* The sheet is in the view now; this row only opens the options (none when they're always open). */}
          {!wide && !tut.active && (
          <div className="flex items-center gap-2 px-3 py-2">
            <button
              type="button"
              onClick={() => setPanelOpen((v) => !v)}
              aria-expanded={panelOpen}
              aria-controls="more-panel"
              title="More options"
              className={`${tog(panelOpen)} flex-1 whitespace-nowrap`}
            >
              {panelOpen ? '✕ Close options' : '☰ More options'}
            </button>
          </div>
          )}

          {(panelOpen || wide) && !tut.active && (
            <div
              id="more-panel"
              className="absolute right-2 bottom-full left-2 mb-2 max-h-[60vh] overflow-y-auto rounded-md border border-neutral-200 bg-white p-3 shadow-lg landscape:static wide:static landscape:m-0 wide:m-0 landscape:max-h-none wide:max-h-none landscape:min-h-0 wide:min-h-0 landscape:flex-1 wide:flex-1 landscape:rounded-none wide:rounded-none landscape:border-0 wide:border-0 landscape:border-t wide:border-t landscape:shadow-none wide:shadow-none"
            >
              {panelBody}
            </div>
          )}
        </aside>
        )}
      </main>
    </div>
  )
}
