import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { COLORS, GRID, WORLD_MIN } from '../constants'
import { buildRoute, midpoint } from '../geometry'
import type { Point, StartLine } from '../model'
import { useCourse } from '../store'

const MARK_RADIUS = 7
const LABEL_DISTANCE = 22
const HIT_RADIUS = 34
const DRAG_THRESHOLD_PX = 4

type Drag =
  | { kind: 'background' }
  | { kind: 'mark'; id: string; grab: Point }
  | { kind: 'boat' | 'pin' | 'line'; grab: Point; line: StartLine }

type Gesture = { pointerId: number; startX: number; startY: number; moved: boolean; drag: Drag }

export function CourseCanvas({ addMode }: { addMode: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })

  const course = useCourse((s) => s.course)
  const selectedId = useCourse((s) => s.selectedId)
  const { select, checkpoint, moveMark, setStartLine, addMark } = useCourse.getState()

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

  const scale = Math.min(size.w, size.h) / WORLD_MIN
  const vw = size.w / scale
  const vh = size.h / scale

  const start = course.startLine ? midpoint(course.startLine.boat, course.startLine.pin) : null
  const route = buildRoute(start, course.marks)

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
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < DRAG_THRESHOLD_PX) return
      g.moved = true
      if (g.drag.kind !== 'background') checkpoint()
    }
    const p = toWorld(e.clientX, e.clientY)
    const d = g.drag
    if (d.kind === 'mark') {
      moveMark(d.id, { x: p.x - d.grab.x, y: p.y - d.grab.y })
    } else if (d.kind === 'boat') {
      setStartLine({ ...d.line, boat: { x: p.x - d.grab.x, y: p.y - d.grab.y } })
    } else if (d.kind === 'pin') {
      setStartLine({ ...d.line, pin: { x: p.x - d.grab.x, y: p.y - d.grab.y } })
    } else if (d.kind === 'line') {
      const dx = p.x - d.grab.x
      const dy = p.y - d.grab.y
      setStartLine({
        boat: { x: d.line.boat.x + dx, y: d.line.boat.y + dy },
        pin: { x: d.line.pin.x + dx, y: d.line.pin.y + dy },
      })
    }
  }

  const onPointerUp = (e: ReactPointerEvent) => {
    const g = gesture.current
    if (!g || g.pointerId !== e.pointerId) return
    gesture.current = null
    if (g.drag.kind === 'background' && !g.moved) {
      if (addMode) addMark(toWorld(e.clientX, e.clientY))
      else select(null)
    }
  }

  const grabOffset = (e: ReactPointerEvent, anchor: Point): Point => {
    const p = toWorld(e.clientX, e.clientY)
    return { x: p.x - anchor.x, y: p.y - anchor.y }
  }

  const line = course.startLine

  return (
    <svg
      ref={svgRef}
      className={`h-full w-full touch-none select-none ${addMode ? 'cursor-crosshair' : ''}`}
      viewBox={`${-vw / 2} ${-vh / 2} ${vw} ${vh}`}
      onPointerDown={(e) => begin(e, { kind: 'background' })}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (gesture.current = null)}
    >
      <defs>
        <pattern id="grid-minor" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
          <path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" stroke={COLORS.grid} strokeWidth={0.6} />
        </pattern>
        <pattern id="grid" width={GRID * 4} height={GRID * 4} patternUnits="userSpaceOnUse">
          <rect width={GRID * 4} height={GRID * 4} fill="url(#grid-minor)" />
          <path d={`M ${GRID * 4} 0 L 0 0 0 ${GRID * 4}`} fill="none" stroke={COLORS.gridMajor} strokeWidth={1} />
        </pattern>
      </defs>
      <rect x={-vw / 2} y={-vh / 2} width={vw} height={vh} fill={COLORS.water} />
      <rect x={-vw / 2} y={-vh / 2} width={vw} height={vh} fill="url(#grid)" />

      {/* Legs */}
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

      {/* Start line */}
      {line && (
        <g>
          <line x1={line.pin.x} y1={line.pin.y} x2={line.boat.x} y2={line.boat.y} stroke={COLORS.ink} strokeWidth={1.5} />
          <line
            x1={line.pin.x}
            y1={line.pin.y}
            x2={line.boat.x}
            y2={line.boat.y}
            stroke="transparent"
            strokeWidth={30}
            className="cursor-move"
            onPointerDown={(e) => begin(e, { kind: 'line', grab: toWorld(e.clientX, e.clientY), line })}
          />
          <text
            x={midpoint(line.pin, line.boat).x}
            y={midpoint(line.pin, line.boat).y + 20}
            textAnchor="middle"
            fontSize={10}
            letterSpacing={2}
            fill={COLORS.muted}
            pointerEvents="none"
          >
            START
          </text>
          {/* Pin end */}
          <g className="cursor-grab" onPointerDown={(e) => begin(e, { kind: 'pin', grab: grabOffset(e, line.pin), line })}>
            <circle cx={line.pin.x} cy={line.pin.y} r={HIT_RADIUS} fill="transparent" />
            <circle cx={line.pin.x} cy={line.pin.y} r={5} fill={COLORS.water} stroke={COLORS.ink} strokeWidth={1.5} />
          </g>
          {/* Committee boat end */}
          <g className="cursor-grab" onPointerDown={(e) => begin(e, { kind: 'boat', grab: grabOffset(e, line.boat), line })}>
            <circle cx={line.boat.x} cy={line.boat.y} r={HIT_RADIUS} fill="transparent" />
            <path
              d="M -6 -5 L 8 -5 L 13 0 L 8 5 L -6 5 Z"
              transform={`translate(${line.boat.x} ${line.boat.y})`}
              fill={COLORS.water}
              stroke={COLORS.ink}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          </g>
        </g>
      )}

      {/* Marks */}
      {course.marks.map((m) => {
        const selected = m.id === selectedId
        const dir = route.labelDir[m.id] ?? { x: 0.7, y: -0.7 }
        return (
          <g
            key={m.id}
            className="cursor-grab"
            onPointerDown={(e) => {
              select(m.id)
              begin(e, { kind: 'mark', id: m.id, grab: grabOffset(e, m) })
            }}
          >
            <circle cx={m.x} cy={m.y} r={HIT_RADIUS} fill="transparent" />
            {selected && <circle cx={m.x} cy={m.y} r={MARK_RADIUS + 6} fill="none" stroke={COLORS.ink} strokeWidth={1} />}
            <circle cx={m.x} cy={m.y} r={MARK_RADIUS} fill={COLORS.ink} />
            <text
              x={m.x + dir.x * (LABEL_DISTANCE - 6)}
              y={m.y + dir.y * LABEL_DISTANCE}
              dy="0.35em"
              textAnchor={dir.x > 0.4 ? 'start' : dir.x < -0.4 ? 'end' : 'middle'}
              fontSize={12}
              fontWeight={600}
              fill={COLORS.ink}
              pointerEvents="none"
            >
              {m.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
