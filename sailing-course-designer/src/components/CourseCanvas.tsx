import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { COLORS, GRID, WORLD_MIN } from '../constants'
import { closedLoop, courseRoute, gateAlternatives, routeMarksOf, crossing, finishCrossing, lapPin, legAt, LEG_OFFSET, lineCrossingPoint, PIN_ID, pinSelectable } from '../geometry'
import { BEACH_SHARE, BEACH_VIEW_HEIGHT, PAVILION_INLAND, pavilionPoint, SHORE_Y } from '../beach'
import { beats, TACK_ANGLE, upwindVector } from '../wind'
import { boomAngle, offWind, pointOfSail, tackNear, type Segment } from '../tack'
import { gateEnds, type Line, type LineKind, type Point } from '../model'
import { displayNames, GYBE_NEAR, gybeMargin, gybeMarks, lineTurnGybes, nearGybe, roundingAngles, type RoundingAngles } from '../roles'
import { useCourse } from '../store'

type View = { scale: number; vw: number; vh: number; left: number; top: number }

const MARK_RADIUS = 7
const LABEL_DISTANCE = 22
const HIT_RADIUS = 34
const DRAG_THRESHOLD_PX = 4
/** A dragged mark snaps level with / in line with another mark within this many screen pixels. */
const MARK_SNAP_PX = 6
/** Two taps on the water this close in time and place add a mark. */
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 24
/** A tap this close to a leg (screen pixels) counts as on it. */
const LEG_TAP_PX = 14
/** Room kept round marks and line ends when fitting the course on screen (px). */
const FIT_MARGIN_PX = 40
const FIT_TOP_PX = 120
/** Mouse within this of the course (screen px) shows the estimated tack there. */
const TACK_HOVER_PX = 40
/** Touch: hold a finger on the water this long (ms) near a leg to show the boat there. */
const TOUCH_BOAT_MS = 250
/** Touch: reach from the finger to the course (px); fingers are less precise than a mouse. */
const TOUCH_BOAT_PX = 60
/** Boards of the estimated beat shorter than this (world units) get no direction arrow. */
const BEAT_ARROW_MIN = 30
/** Holding a mark this long deletes it, unless the finger moves further than the slop. */
const HOLD_MS = 600
const HOLD_SLOP_PX = 10
/** The committee boat end snaps to the pavilion once dragged within this distance of the sand. */
const BEACH_SNAP = 6

type Drag =
  | { kind: 'background' }
  | { kind: 'mark'; id: string; grab: Point }
  | { kind: 'gateEnd'; id: string; end: 0 | 1; grab: Point }
  | { kind: 'lineEnd'; which: LineKind; end: 'boat' | 'pin'; grab: Point; line: Line }
  | { kind: 'line'; which: LineKind; grab: Point; line: Line }
  | { kind: 'pavilion'; grab: number }

const GRID_SNAP = (6 * Math.PI) / 180
const MIN_LINE_LENGTH = 30

/**
 * Place a dragged line end. The angle is free, except within 6° of horizontal or
 * vertical, where the line snaps exactly onto the grid. Length follows the finger.
 */
function snapEnd(fixed: Point, target: Point): Point {
  const vx = target.x - fixed.x
  const vy = target.y - fixed.y
  const angle = Math.atan2(vy, vx)
  const onGrid = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
  if (Math.abs(angle - onGrid) > GRID_SNAP) {
    const length = Math.hypot(vx, vy)
    if (length >= MIN_LINE_LENGTH) return target
    const k = MIN_LINE_LENGTH / (length || 1)
    return { x: fixed.x + vx * k, y: fixed.y + vy * k }
  }
  const dir = { x: Math.round(Math.cos(onGrid)), y: Math.round(Math.sin(onGrid)) }
  const length = Math.max(MIN_LINE_LENGTH, vx * dir.x + vy * dir.y)
  return { x: fixed.x + dir.x * length, y: fixed.y + dir.y * length }
}

type Gesture = { pointerId: number; startX: number; startY: number; moved: boolean; drag: Drag }

export function CourseCanvas({ addMode }: { addMode: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null)
  // Last tap on a mark, for double tap to delete it.
  const lastMarkTap = useRef<{ time: number; id: string } | null>(null)
  const holdTimer = useRef<number | null>(null)
  // Touch: hold on the water by a leg to show the boat there; it follows the finger.
  const touchBoatTimer = useRef<number | null>(null)
  const touchBoatOn = useRef(false)
  const lastTouch = useRef<Point | null>(null)
  const [touchBoat, setTouchBoat] = useState(false)
  const endTouchBoat = () => {
    if (touchBoatTimer.current !== null) window.clearTimeout(touchBoatTimer.current)
    touchBoatTimer.current = null
    const was = touchBoatOn.current
    touchBoatOn.current = false
    if (was) {
      setTouchBoat(false)
      setHover(null)
    }
    return was
  }
  const cancelHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
  }
  const [size, setSize] = useState({ w: 1, h: 1 })
  // Alignment guides shown while a dragged mark is snapped level with / above another mark.
  const [hover, setHover] = useState<Point | null>(null)
  // While something is dragged the view holds still, or it would slide under the finger.
  const [frozenView, setFrozenView] = useState<View | null>(null)
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })

  const course = useCourse((s) => s.course)
  const selectedId = useCourse((s) => s.selectedId)
  const showBeat = useCourse((s) => s.showBeat)
  const showLaylines = useCourse((s) => s.showLaylines)
  const showAngles = useCourse((s) => s.showAngles)
  const showBoat = useCourse((s) => s.showBoat)
  const { select, checkpoint, moveMark, moveGateEnd, setLine, addMark, movePavilion, deleteMark } = useCourse.getState()

  useLayoutEffect(() => {
    const el = svgRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ w: Math.max(1, width), h: Math.max(1, height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The same framing in both modes, so switching beach / open water only swaps sand for water:
  // the shore sits a fixed share up from the bottom, centred on x = 0. When marks or lines
  // reach outside that window, the view zooms out (never in) to keep them all on screen,
  // keeping the bottom edge where it is.
  const view: View = frozenView ?? (() => {
    const s0 = Math.min(size.w / WORLD_MIN, size.h / BEACH_VIEW_HEIGHT)
    const vw0 = size.w / s0
    const vh0 = size.h / s0
    const top0 = SHORE_Y + vh0 * BEACH_SHARE - vh0
    const box = { minX: -vw0 / 2, maxX: vw0 / 2, minY: top0, maxY: top0 + vh0 }
    const m = FIT_MARGIN_PX / s0
    // More room at the top, where the legend and wind dial sit over the map.
    const mTop = FIT_TOP_PX / s0
    const pts: Point[] = [
      ...course.marks.flatMap((m) => gateEnds(m) ?? [m]),
      ...[course.startLine, course.separateFinish ? course.finishLine : null].flatMap((l) => (l ? [l.pin, l.boat] : [])),
    ]
    for (const p of pts) {
      box.minX = Math.min(box.minX, p.x - m)
      box.maxX = Math.max(box.maxX, p.x + m)
      box.minY = Math.min(box.minY, p.y - mTop)
      box.maxY = Math.max(box.maxY, p.y + m)
    }
    // The same box with or without the beach (it does not depend on course.beach), so the
    // scale never changes when switching. Centred on x = 0 so the piers stay either side.
    const half = Math.max(-box.minX, box.maxX)
    box.minX = -half
    box.maxX = half
    const scale = Math.min(s0, size.w / (box.maxX - box.minX), size.h / (box.maxY - box.minY))
    const vw = size.w / scale
    const vh = size.h / scale
    const left = (box.minX + box.maxX) / 2 - vw / 2
    const top = box.maxY - vh
    return { scale, vw, vh, left, top }
  })()
  const { scale, vw, vh, left, top } = view

  const center = (l: Line | null) => (l ? lineCrossingPoint(l) : null)
  const names = displayNames(course)
  const gybes = gybeMarks(course)
  const marks = course.marks
  // One mark, same start and finish: laps round the pin end, which counts as a mark.
  const pin = lapPin(course)
  const canPickPin = pinSelectable(course)
  // Turning points in order; a gate turns round whichever of its two marks it is rounded by.
  const routeMarks = routeMarksOf(course)
  const route = courseRoute(course)
  const startPoint = center(course.startLine)
  // Beat up to the finish too, when the last leg heads upwind to the line.
  const finishPoint = finishCrossing(course)?.at ?? null
  // A closed loop (no lines) beats back to the first mark too.
  const loopBack = closedLoop(course) ? [routeMarks[0]] : []
  const beatGuides = beats(
    [...(startPoint ? [startPoint] : []), ...routeMarks, ...loopBack, ...(finishPoint ? [finishPoint] : [])],
    course.windFrom,
    course.startLine,
    [...(startPoint ? [undefined] : []), ...routeMarks.map((m) => m.rounding), ...loopBack.map((m) => m.rounding)],
  )
  // No laylines for the finish: boats can finish anywhere along the line.
  const isFinishBeat = (b: { path: Point[] }) => {
    const end = b.path[b.path.length - 1]
    return !!finishPoint && !!end && Math.hypot(end.x - finishPoint.x, end.y - finishPoint.y) < 0.5
  }
  const up = upwindVector(course.windFrom)
  // Where the boats sail: reaching and running legs as drawn, beats as the estimated zig-zag.
  const cosTack = Math.cos((TACK_ANGLE * Math.PI) / 180)
  const sailed: Segment[] = [
    ...(route.lead ? [{ a: route.lead.from, b: route.lead.to }] : []),
    ...route.legs.filter((l) => {
      const dx = l.b.x - l.a.x
      const dy = l.b.y - l.a.y
      const len = Math.hypot(dx, dy)
      return len >= 1 && (dx * up.x + dy * up.y) / len <= cosTack
    }),
    ...beatGuides.flatMap((b) => b.path.slice(1).map((q, i) => ({ a: b.path[i], b: q }))),
  ]
  const hoverTack = hover ? tackNear(hover, sailed, up, (touchBoat ? TOUCH_BOAT_PX : TACK_HOVER_PX) / scale) : null
  // Committee boat lies head to wind.
  const boatAngle = (Math.atan2(up.y, up.x) * 180) / Math.PI

  const pavilion = pavilionPoint(course)

  const toWorld = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  const begin = (e: ReactPointerEvent, drag: Drag) => {
    if (gesture.current) return // ignore second finger
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    gesture.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, drag }
    cancelHold()
    if (drag.kind === 'mark') {
      // Tap and hold a mark (without dragging it away) to delete it; Undo brings it back.
      const g = gesture.current
      holdTimer.current = window.setTimeout(() => {
        holdTimer.current = null
        if (gesture.current !== g) return
        gesture.current = null
        setGuides({ x: null, y: null })
        svgRef.current?.releasePointerCapture?.(g.pointerId)
        navigator.vibrate?.(20)
        deleteMark(drag.id)
      }, HOLD_MS)
    }
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const g = gesture.current
    if (e.pointerType === 'mouse') setHover(g ? null : toWorld(e.clientX, e.clientY))
    else if (g?.pointerId === e.pointerId && g.drag.kind === 'background') {
      lastTouch.current = toWorld(e.clientX, e.clientY)
      if (touchBoatOn.current) {
        setHover(lastTouch.current)
        return
      }
    }
    if (!g || g.pointerId !== e.pointerId) return
    if (holdTimer.current !== null && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > HOLD_SLOP_PX) cancelHold()
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD_PX) return
      g.moved = true
      if (g.drag.kind !== 'background') {
        checkpoint()
        setFrozenView(view)
      }
    }
    const p = toWorld(e.clientX, e.clientY)
    const d = g.drag
    if (d.kind === 'gateEnd') {
      moveGateEnd(d.id, d.end, { x: p.x - d.grab.x, y: p.y - d.grab.y })
    } else if (d.kind === 'mark') {
      // Subtle snap: line up exactly with another mark when within a few pixels.
      const target = { x: p.x - d.grab.x, y: p.y - d.grab.y }
      const reach = MARK_SNAP_PX / scale
      const nearest = (axis: 'x' | 'y') => {
        let best: number | null = null
        for (const m of marks) {
          if (m.id === d.id) continue
          const gap = Math.abs(m[axis] - target[axis])
          if (gap <= reach && (best === null || gap < Math.abs(best - target[axis]))) best = m[axis]
        }
        return best
      }
      const snapX = nearest('x')
      const snapY = nearest('y')
      setGuides({ x: snapX, y: snapY })
      moveMark(d.id, { x: snapX ?? target.x, y: snapY ?? target.y })
    } else if (d.kind === 'lineEnd' && d.end === 'boat') {
      const target = { x: p.x - d.grab.x, y: p.y - d.grab.y }
      if (course.beach && target.y > SHORE_Y - BEACH_SNAP) {
        // On the sand the committee boat end becomes the pavilion, sliding along the beach.
        movePavilion(target.x)
        setLine(d.which, { pin: d.line.pin, pavilion: true, boat: { x: Math.round(target.x), y: SHORE_Y + PAVILION_INLAND } })
      } else {
        // Back on the water it is the committee boat again.
        setLine(d.which, { pin: d.line.pin, boat: snapEnd(d.line.pin, target) })
      }
    } else if (d.kind === 'lineEnd') {
      setLine(d.which, { ...d.line, pin: snapEnd(d.line.boat, { x: p.x - d.grab.x, y: p.y - d.grab.y }) })
    } else if (d.kind === 'pavilion') {
      movePavilion(p.x - d.grab)
    } else if (d.kind === 'line') {
      const dx = p.x - d.grab.x
      const dy = p.y - d.grab.y
      // Tied to the pavilion: the line swings about it, only the pin moves.
      if (d.line.pavilion) {
        setLine(d.which, { ...d.line, pin: snapEnd(d.line.boat, { x: d.line.pin.x + dx, y: d.line.pin.y + dy }) })
        return
      }
      setLine(d.which, {
        boat: { x: d.line.boat.x + dx, y: d.line.boat.y + dy },
        pin: { x: d.line.pin.x + dx, y: d.line.pin.y + dy },
      })
    }
  }

  const onPointerUp = (e: ReactPointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    cancelHold()
    setFrozenView(null)
    setGuides({ x: null, y: null })
    // Letting go after showing the boat is not a tap.
    if (endTouchBoat()) {
      lastTap.current = null
      return
    }
    if (g.drag.kind === 'background' && !g.moved) {
      const last = lastTap.current
      const now = e.timeStamp
      const doubleTap =
        !!last && now - last.time < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_TAP_PX
      lastTap.current = doubleTap ? null : { time: now, x: e.clientX, y: e.clientY }
      // In add mode every tap drops a mark; otherwise a double tap does. On a leg, the new
      // mark goes into the order between that leg's ends.
      if (addMode || doubleTap) {
        const p = toWorld(e.clientX, e.clientY)
        const leg = legAt(route.legs, p, LEG_TAP_PX / scale)
        addMark(p, leg?.index)
      }
      else select(null)
    } else if ((g.drag.kind === 'mark' || g.drag.kind === 'gateEnd') && !g.moved) {
      lastTap.current = null
      // Double tap a mark to delete it (Undo brings it back).
      const last = lastMarkTap.current
      const id = g.drag.id
      if (last && last.id === id && e.timeStamp - last.time < DOUBLE_TAP_MS) {
        lastMarkTap.current = null
        deleteMark(id)
      } else {
        lastMarkTap.current = { time: e.timeStamp, id }
      }
    } else {
      lastTap.current = null
      lastMarkTap.current = null
    }
  }

  const grabOffset = (e: ReactPointerEvent, anchor: Point): Point => {
    const p = toWorld(e.clientX, e.clientY)
    return { x: p.x - anchor.x, y: p.y - anchor.y }
  }

  const renderLine = (which: LineKind, line: Line, label: string) => {
    // Label just beyond the pin end, where legs (which meet the line's middle) never pass.
    const len = Math.hypot(line.pin.x - line.boat.x, line.pin.y - line.boat.y) || 1
    let out = { x: (line.pin.x - line.boat.x) / len, y: (line.pin.y - line.boat.y) / len }
    let labelAt = { x: line.pin.x + out.x * 14, y: line.pin.y + out.y * 14 }
    if (pin && which === 'start') {
      // Laps round the pin pass beyond it: label the course side, near the boat end.
      const c = crossing(line, marks[0], 'towards')
      const p = { x: line.pin.x + (line.boat.x - line.pin.x) * 0.85, y: line.pin.y + (line.boat.y - line.pin.y) * 0.85 }
      out = c.dir
      labelAt = { x: p.x + out.x * 14, y: p.y + out.y * 14 }
    }
    const anchor = out.x > 0.3 ? 'start' : out.x < -0.3 ? 'end' : 'middle'
    return (
      <g key={which}>
        <line x1={line.pin.x} y1={line.pin.y} x2={line.boat.x} y2={line.boat.y} stroke={COLORS.ink} strokeWidth={1.5} />
        <line
          x1={line.pin.x}
          y1={line.pin.y}
          x2={line.boat.x}
          y2={line.boat.y}
          stroke="transparent"
          strokeWidth={30}
          className="cursor-move"
          onPointerDown={(e) => begin(e, { kind: 'line', which, grab: toWorld(e.clientX, e.clientY), line })}
        />
        <text
          x={labelAt.x}
          y={labelAt.y + (anchor === 'middle' ? out.y * 8 : 0)}
          dy="0.35em"
          textAnchor={anchor}
          fontSize={10}
          letterSpacing={2}
          fill={COLORS.muted}
          pointerEvents="none"
        >
          {label}
        </text>
        {/* Pin end */}
        <g
          className="cursor-grab"
          onPointerDown={(e) => {
            // Laps round the pin: it is rounded like a mark, so tapping it selects it.
            if (canPickPin && which === 'start') select(PIN_ID)
            begin(e, { kind: 'lineEnd', which, end: 'pin', grab: grabOffset(e, line.pin), line })
          }}
        >
          <circle cx={line.pin.x} cy={line.pin.y} r={HIT_RADIUS} fill="transparent" />
          {canPickPin && which === 'start' && selectedId === PIN_ID && (
            <circle cx={line.pin.x} cy={line.pin.y} r={MARK_RADIUS + 6} fill="none" stroke={COLORS.ink} strokeWidth={1} />
          )}
          <circle cx={line.pin.x} cy={line.pin.y} r={5} fill={COLORS.water} stroke={COLORS.ink} strokeWidth={1.5} />
        </g>
        {/* Committee boat end (a pavilion end is drawn with the beach) */}
        {!line.pavilion && (
        <g
          className="cursor-grab"
          onPointerDown={(e) => begin(e, { kind: 'lineEnd', which, end: 'boat', grab: grabOffset(e, line.boat), line })}
        >
          <circle cx={line.boat.x} cy={line.boat.y} r={HIT_RADIUS} fill="transparent" />
          <path
            d="M -6 -5 L 8 -5 L 13 0 L 8 5 L -6 5 Z"
            transform={`translate(${line.boat.x} ${line.boat.y}) rotate(${boatAngle})`}
            fill={COLORS.water}
            stroke={COLORS.ink}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
        </g>
        )}
      </g>
    )
  }

  return (
    <>
    <svg
      ref={svgRef}
      className={`h-full w-full touch-none select-none ${addMode ? 'cursor-crosshair' : ''}`}
      viewBox={`${left} ${top} ${vw} ${vh}`}
      onPointerDown={(e) => {
        begin(e, { kind: 'background' })
        if (e.pointerType !== 'mouse' && showBoat && gesture.current?.pointerId === e.pointerId) {
          lastTouch.current = toWorld(e.clientX, e.clientY)
          const id = e.pointerId
          touchBoatTimer.current = window.setTimeout(() => {
            touchBoatTimer.current = null
            if (gesture.current?.pointerId !== id) return
            touchBoatOn.current = true
            setTouchBoat(true)
            setHover(lastTouch.current)
          }, TOUCH_BOAT_MS)
        }
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => setHover(null)}
      // No long-press menu: a long press on a mark deletes it.
      onContextMenu={(e) => e.preventDefault()}
      onPointerCancel={() => {
        gesture.current = null
        cancelHold()
        endTouchBoat()
        setFrozenView(null)
        setGuides({ x: null, y: null })
      }}
    >
      <defs>
        <pattern id="grid-minor" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
          <path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" stroke={COLORS.grid} strokeWidth={0.6} />
        </pattern>
        <pattern id="grid" width={GRID * 4} height={GRID * 4} patternUnits="userSpaceOnUse">
          <rect width={GRID * 4} height={GRID * 4} fill="url(#grid-minor)" />
          <path d={`M ${GRID * 4} 0 L 0 0 0 ${GRID * 4}`} fill="none" stroke={COLORS.gridMajor} strokeWidth={1} />
        </pattern>
        <pattern id="sand-stipple" width={SAND_TILE} height={SAND_TILE} patternUnits="userSpaceOnUse">
          {SAND_DOTS.map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill={COLORS.sandDot} />
          ))}
        </pattern>
      </defs>
      <rect x={left} y={top} width={vw} height={vh} fill={COLORS.water} />
      <rect x={left} y={top} width={vw} height={vh} fill="url(#grid)" />

      {/* Beats: laylines and an estimated tacking course (faint guides) */}
      {beatGuides.map((beat, b) => (
        <g key={b} pointerEvents="none" stroke={COLORS.guide} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {showLaylines &&
            !isFinishBeat(beat) &&
            beat.laylines.map(([a, b], i) => (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={COLORS.layline} strokeWidth={2} strokeDasharray="0.01 5" strokeLinecap="round" opacity={0.7} />
            ))}
          {showBeat && (
          <>
          <polyline
            points={beat.path.map((p) => `${p.x},${p.y}`).join(' ')}
            strokeWidth={1.5}
            strokeDasharray="12 6"
            opacity={0.8}
          />
          {/* Small arrowheads on each board show the direction of sailing */}
          {beat.path.slice(1).map((q, i) => {
            const p0 = beat.path[i]
            if (Math.hypot(q.x - p0.x, q.y - p0.y) < BEAT_ARROW_MIN) return null
            const angle = (Math.atan2(q.y - p0.y, q.x - p0.x) * 180) / Math.PI
            return (
              <path
                key={`arrow-${i}`}
                d="M -3 -3 L 1.5 0 L -3 3"
                strokeWidth={1.5}
                opacity={0.9}
                transform={`translate(${(p0.x + q.x) / 2} ${(p0.y + q.y) / 2}) rotate(${angle})`}
              />
            )
          })}
          </>
          )}
        </g>
      ))}

      {/* Beach: sand from the waterline to beyond the edge of the view */}
      {course.beach && (
        <g pointerEvents="none">
          <rect x={left} y={SHORE_Y} width={vw} height={vh} fill={COLORS.sand} />
          <rect x={left} y={SHORE_Y} width={vw} height={vh} fill="url(#sand-stipple)" />
          <line x1={left} y1={SHORE_Y} x2={left + vw} y2={SHORE_Y} stroke={COLORS.shoreline} strokeWidth={1.25} />
        </g>
      )}

      {/* Legs: the start fades in */}
      {route.lead && (
        <>
          <defs>
            <linearGradient
              id="lead-fade"
              gradientUnits="userSpaceOnUse"
              x1={route.lead.from.x}
              y1={route.lead.from.y}
              x2={route.lead.to.x}
              y2={route.lead.to.y}
            >
              <stop offset={0} stopColor={COLORS.course} stopOpacity={0.12} />
              <stop offset={1} stopColor={COLORS.course} stopOpacity={1} />
            </linearGradient>
          </defs>
          <path d={route.lead.d} fill="none" stroke="url(#lead-fade)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        </>
      )}
      {/* Gates on Auto: the other way out too, either gate mark being the sailor's choice */}
      {Object.entries(gateAlternatives(course)).map(([id, alt]) => (
        <g key={`alt-${id}`} opacity={0.5} pointerEvents="none">
          <path d={alt.d} fill="none" stroke={COLORS.course} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {alt.arrow && (
            <path
              d="M -5 -5 L 2 0 L -5 5"
              fill="none"
              stroke={COLORS.course}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              transform={`translate(${alt.arrow.x} ${alt.arrow.y}) rotate(${alt.arrow.angle})`}
            />
          )}
        </g>
      ))}
      <path d={route.d} fill="none" stroke={COLORS.course} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {route.arrows.map((a, i) => (
        <path
          key={i}
          d="M -5 -5 L 2 0 L -5 5"
          fill="none"
          stroke={COLORS.course}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={`translate(${a.x} ${a.y}) rotate(${a.angle})`}
        />
      ))}

      {/* Start and finish lines */}
      {course.startLine && renderLine('start', course.startLine, course.separateFinish ? 'START' : 'START / FINISH')}
      {course.separateFinish && course.finishLine && renderLine('finish', course.finishLine, 'FINISH')}

      {/* Brighton's piers at either side, as seen looking out to sea (west on the right) */}
      {course.beach && (
        <g pointerEvents="none" opacity={0.75}>
          <PalacePier x={left + 34} shore={SHORE_Y} />
          <WestPier x={left + vw - 34} shore={SHORE_Y} />
        </g>
      )}

      {/* Safety pavilion on the beach: slides along the shore */}
      {pavilion && (
        <g
          className="cursor-grab"
          onPointerDown={(e) => {
            // A line ending at the pavilion: drag its end (off the beach turns it back into a boat).
            const which: LineKind | null = course.startLine?.pavilion
              ? 'start'
              : course.separateFinish && course.finishLine?.pavilion
                ? 'finish'
                : null
            const line = which === 'start' ? course.startLine : which === 'finish' ? course.finishLine : null
            if (which && line) begin(e, { kind: 'lineEnd', which, end: 'boat', grab: grabOffset(e, line.boat), line })
            else begin(e, { kind: 'pavilion', grab: toWorld(e.clientX, e.clientY).x - course.pavilionAt })
          }}
        >
          <circle cx={pavilion.x} cy={pavilion.y} r={HIT_RADIUS} fill="transparent" />
          <rect x={pavilion.x - 11} y={pavilion.y - 7} width={22} height={14} fill="#fafafa" stroke={COLORS.ink} strokeWidth={1.5} />
        </g>
      )}

      {/* Gybes: a circled G where the rounding swings through dead downwind */}
      {routeMarks
        .filter((m) => gybes.has(m.id))
        .map((m) => {
          const down = { x: -up.x, y: -up.y }
          // On the mark's own turning circle (for a gate, the gate mark it rounds).
          const r = m.radius ?? LEG_OFFSET
          const k = m.rounding === 'port' ? r : -r
          // On the turning circle the path heading `down` sits at m + k * rightOf(down).
          const at = { x: m.x - down.y * k, y: m.y + down.x * k }
          return <GybeBadge key={m.id} at={at} />
        })}
      {/* ...and in the turns onto the start and finish lines */}
      {lineTurnGybes(course).map((at, i) => (
        <GybeBadge key={`line-${i}`} at={at} />
      ))}

      {/* Angle diagrams (all marks, or just the selected one): how close each rounding is to a gybe */}
      {(() => {
        const angles = roundingAngles(course)
        return routeMarks
          .filter((m) => angles[m.id] && nearGybe(angles[m.id]) && (showAngles || m.id === selectedId))
          .map((m) => <GybeProtractor key={m.id} at={m} angles={angles[m.id]} />)
      })()}

      {/* Alignment guides while dragging a snapped mark */}
      <g pointerEvents="none" stroke={COLORS.ink} strokeWidth={0.75} strokeDasharray="3 4" opacity={0.35}>
        {guides.x !== null && <line x1={guides.x} y1={top} x2={guides.x} y2={top + vh} />}
        {guides.y !== null && <line x1={left} y1={guides.y} x2={left + vw} y2={guides.y} />}
      </g>

      {/* Marks; a gate is two marks with a faint line between them */}
      {course.marks.map((m) => {
        const selected = m.id === selectedId
        const ends = gateEnds(m)
        // The label sits by the mark the route turns round (for a gate, the one it rounds),
        // and for a gate on its outer side, clear of the line between the two marks.
        const at = routeMarks.find((r) => r.id === m.id) ?? m
        const out = { x: at.x - m.x, y: at.y - m.y }
        const outLen = Math.hypot(out.x, out.y)
        const dir = ends && outLen > 1 ? { x: out.x / outLen, y: out.y / outLen } : (route.labelDir[m.id] ?? { x: 0.7, y: -0.7 })
        return (
          <g key={m.id} className="cursor-grab">
            {ends && (
              <line
                x1={ends[0].x}
                y1={ends[0].y}
                x2={ends[1].x}
                y2={ends[1].y}
                stroke={COLORS.ink}
                strokeWidth={1}
                strokeDasharray="2 4"
                opacity={0.45}
                pointerEvents="none"
              />
            )}
            {(ends ?? [m]).map((e, end) => (
              <g
                key={end}
                onPointerDown={(ev) => {
                  // A selected gate: drag one of its marks to set its width and angle.
                  if (ends && selected) {
                    begin(ev, { kind: 'gateEnd', id: m.id, end: end as 0 | 1, grab: grabOffset(ev, e) })
                    return
                  }
                  select(m.id)
                  begin(ev, { kind: 'mark', id: m.id, grab: grabOffset(ev, m) })
                }}
              >
                <circle cx={e.x} cy={e.y} r={HIT_RADIUS} fill="transparent" />
                {selected && <circle cx={e.x} cy={e.y} r={MARK_RADIUS + 6} fill="none" stroke={COLORS.ink} strokeWidth={1} />}
                <circle cx={e.x} cy={e.y} r={MARK_RADIUS} fill={COLORS.ink} />
              </g>
            ))}
            <text
              x={at.x + dir.x * (LABEL_DISTANCE - 6)}
              y={at.y + dir.y * LABEL_DISTANCE}
              dy="0.35em"
              textAnchor={dir.x > 0.4 ? 'start' : dir.x < -0.4 ? 'end' : 'middle'}
              fontSize={12}
              fontWeight={600}
              fill={COLORS.ink}
              pointerEvents="none"
            >
              {ends ? `${names[m.id]} gate` : names[m.id]}
            </text>
          </g>
        )
      })}
      {/* Estimated tack and point of sail on the course under the mouse, with a little dinghy */}
      {showBoat && hover && hoverTack && (() => {
        const off = offWind(hoverTack.heading, up)
        const tackName = hoverTack.tack === 'Starboard tack' ? 'Stbd tack' : hoverTack.tack
        const text = hoverTack.tack === 'Port tack' || hoverTack.tack === 'Starboard tack' ? `${tackName} · ${pointOfSail(off)}` : tackName
        return (
          <g pointerEvents="none">
            <Dinghy
              at={hoverTack.on}
              heading={hoverTack.heading}
              boom={boomAngle(off)}
              // Sail sits to leeward: starboard tack puts it on the port side (-y in the boat's frame).
              side={hoverTack.tack === 'Starboard tack' ? -1 : 1}
              scale={scale}
            />
            {/* Mouse: label by the cursor (touch shows it in a pill instead, clear of the finger) */}
            {!touchBoat && (
            <text
              x={hover.x + 14 / scale}
              y={hover.y - 14 / scale}
              fontSize={13 / scale}
              fontWeight={600}
              fill={COLORS.ink}
              stroke={COLORS.water}
              strokeWidth={4 / scale}
              paintOrder="stroke"
            >
              {text}
            </text>
            )}
          </g>
        )
      })()}
    </svg>
    {/* Touch: the boat's tack and point of sail, where the finger does not cover it */}
    {touchBoat && showBoat && hoverTack && (
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
        <span className="rounded-full bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-white shadow">
          {(() => {
            const off = offWind(hoverTack.heading, up)
            const named = hoverTack.tack === 'Port tack' || hoverTack.tack === 'Starboard tack'
            return named ? `${hoverTack.tack} · ${pointOfSail(off)}` : hoverTack.tack
          })()}
        </span>
      </div>
    )}
    </>
  )
}


const PIER_FILL = '#fafafa'

/** Palace Pier: entrance building on the beach, a long deck, and a wide head with a dome. */
function PalacePier({ x, shore }: { x: number; shore: number }) {
  const length = 210
  const tip = shore - length
  return (
    <g stroke={COLORS.ink} strokeWidth={1} fill={PIER_FILL}>
      <rect x={x - 5} y={tip + 40} width={10} height={length - 40 + 6} />
      <rect x={x - 16} y={tip} width={32} height={44} />
      <circle cx={x} cy={tip + 22} r={7} />
      <rect x={x - 13} y={shore - 2} width={26} height={14} />
    </g>
  )
}

/** West Pier: the burnt-out skeleton of its head out at sea, the lost deck shown dashed. */
function WestPier({ x, shore }: { x: number; shore: number }) {
  const tip = shore - 190
  const head = { x: x - 14, y: tip, w: 28, h: 36 }
  return (
    <g stroke={COLORS.ink} fill="none">
      <line x1={x} y1={shore + 4} x2={x} y2={tip + head.h} strokeWidth={1} strokeDasharray="2 6" />
      <rect x={head.x} y={head.y} width={head.w} height={head.h} strokeWidth={1} />
      <path
        d={`M ${head.x} ${head.y} L ${head.x + head.w} ${head.y + head.h} M ${head.x + head.w} ${head.y} L ${head.x} ${head.y + head.h} M ${x} ${head.y} L ${x} ${head.y + head.h} M ${head.x} ${head.y + head.h / 2} L ${head.x + head.w} ${head.y + head.h / 2}`}
        strokeWidth={0.6}
      />
    </g>
  )
}

/** Circled G marking where a rounding includes a gybe. */
export function GybeBadge({ at }: { at: Point }) {
  return (
    <g pointerEvents="none" transform={`translate(${at.x} ${at.y})`}>
      <circle r={8.5} fill="#ffffff" stroke={COLORS.course} strokeWidth={1.5} />
      <text dy="0.35em" textAnchor="middle" fontSize={11} fontWeight={700} fill={COLORS.course}>
        G
      </text>
    </g>
  )
}

/** Stipple for the beach: a 60×60 tile of scattered dots [x, y, radius], fixed so it never changes. */
const SAND_TILE = 60
const SAND_DOTS: [number, number, number][] = [
  [19.4, 9.1, 0.55],
  [4.3, 32.2, 0.85],
  [35.0, 54.6, 0.7],
  [2.2, 26.0, 0.55],
  [14.4, 33.1, 0.55],
  [49.6, 7.4, 0.7],
  [37.8, 35.0, 0.55],
  [34.6, 23.8, 0.7],
  [2.8, 51.5, 0.85],
  [25.1, 32.4, 1.2],
  [18.5, 49.0, 0.7],
  [11.3, 5.8, 0.55],
  [33.9, 37.1, 1.0],
  [40.8, 25.7, 0.85],
  [27.9, 55.4, 0.85],
  [41.9, 14.6, 1.2],
  [18.0, 29.7, 0.85],
  [58.8, 7.1, 1.0],
  [9.9, 20.5, 1.0],
  [47.3, 49.1, 0.85],
  [50.4, 56.7, 1.0],
  [41.8, 3.9, 0.85],
  [38.8, 59.6, 1.0],
  [17.1, 23.1, 0.85],
  [3.5, 46.1, 0.7],
  [55.0, 29.8, 0.7],
  [53.0, 49.2, 1.2],
  [21.5, 53.1, 0.7],
  [9.1, 10.6, 0.7],
  [39.3, 44.4, 1.0],
  [23.5, 23.9, 0.55],
  [28.9, 24.0, 0.7],
  [4.0, 12.5, 0.7],
  [6.6, 36.0, 0.55],
  [0.0, 9.1, 0.55],
  [56.9, 36.8, 0.55],
  [52.5, 36.8, 0.7],
  [36.1, 28.4, 0.55],
  [28.0, 29.0, 0.55],
  [8.6, 45.0, 0.85],
  [28.7, 41.5, 1.2],
  [1.4, 57.1, 1.2],
  [21.7, 41.4, 0.55],
  [45.5, 17.9, 0.55],
  [46.3, 32.0, 1.2],
  [19.8, 13.4, 0.7],
  [1.7, 1.7, 0.85],
  [28.3, 11.6, 1.2],
  [56.2, 59.3, 0.85],
  [4.8, 6.1, 1.0],
  [50.4, 28.8, 0.85],
  [39.6, 54.6, 0.7],
  [56.8, 43.5, 0.7],
  [59.6, 1.7, 1.2],
  [8.8, 49.6, 1.0],
  [39.4, 21.0, 1.2],
  [32.9, 1.3, 0.55],
  [49.6, 12.7, 0.85],
  [32.7, 50.1, 0.55],
  [54.6, 21.2, 1.0],
  [39.7, 48.9, 1.2],
  [10.3, 28.4, 0.55],
  [33.4, 19.6, 1.2],
  [27.1, 1.7, 0.55],
  [26.6, 36.8, 1.2],
  [36.4, 12.0, 0.85],
  [56.5, 15.6, 1.2],
  [53.6, 12.2, 1.0],
  [43.0, 39.6, 0.7],
  [15.2, 8.2, 1.0],
]

/** The hover boat's size relative to its drawing. */
const DINGHY_SIZE = 0.8
const PROTRACTOR_R = 56

/**
 * Around a mark: dead downwind, the headings in and out
 * with their angle off dead downwind. The selected-mark bar says whether it is a gybe, or how
 * far it is from becoming one.
 */
function GybeProtractor({ at, angles }: { at: Point; angles: RoundingAngles }) {
  const { downwind, gybe } = angles
  const margin = gybeMargin(angles)
  const R = PROTRACTOR_R
  const ray = (r: number) => ({ x: at.x + Math.cos(downwind) * r, y: at.y + Math.sin(downwind) * r })
  // Just the gybe line: the wind line through the mark. The legs either side of the mark are
  // already drawn, so the gap between a leg and this line is the margin before a gybe.
  const strength = gybe ? 1 : Math.max(0, 1 - (margin ?? GYBE_NEAR) / GYBE_NEAR)
  // Centred on the mark: as far upwind as downwind.
  const start = ray(-R)
  const end = ray(R)
  const labelAt = ray(R + 12)
  return (
    <g pointerEvents="none">
      <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={COLORS.course} strokeWidth={1.25} strokeDasharray="4 4" opacity={0.2 + 0.3 * strength} />
      <text x={labelAt.x} y={labelAt.y} dy="0.35em" textAnchor="middle" fontSize={11} fontWeight={600} fill={gybe ? COLORS.course : COLORS.muted}>
        {gybe ? 'gybe' : `${Math.round(((margin ?? 0) * 180) / Math.PI)}° to gybe`}
      </text>
    </g>
  )
}

/**
 * Stylised single-hander (ILCA-like) seen from above: hull along the heading, mast forward,
 * sail from the mast to the boom end eased out to leeward. Sized in screen pixels.
 */
function Dinghy({ at, heading, boom, side, scale }: { at: Point; heading: Point; boom: number; side: number; scale: number }) {
  const deg = (Math.atan2(heading.y, heading.x) * 180) / Math.PI
  const b = (boom * Math.PI) / 180
  const mast = { x: 5, y: 0 }
  const L = 17
  const end = { x: mast.x - Math.cos(b) * L, y: side * Math.sin(b) * L }
  // Belly of the sail: bulge out to leeward of the mast–boom chord.
  const mid = { x: (mast.x + end.x) / 2, y: (mast.y + end.y) / 2 }
  const n = { x: -(end.y - mast.y) / L, y: (end.x - mast.x) / L }
  const bulge = side * (boom < 1 ? 0 : 3)
  const ctrl = { x: mid.x - n.x * bulge, y: mid.y - n.y * bulge }
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${deg}) scale(${DINGHY_SIZE / scale})`}>
      <path
        d="M 14 0 C 10 -4 4 -5.5 -2 -5.5 L -13 -4.5 L -13 4.5 L -2 5.5 C 4 5.5 10 4 14 0 Z"
        fill="#ffffff"
        stroke={COLORS.ink}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <path
        d={`M ${mast.x} ${mast.y} Q ${ctrl.x} ${ctrl.y} ${end.x} ${end.y}`}
        fill="none"
        stroke={COLORS.course}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <circle cx={mast.x} cy={mast.y} r={1.6} fill={COLORS.ink} />
    </g>
  )
}
