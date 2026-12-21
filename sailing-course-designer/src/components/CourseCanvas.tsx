import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ROUNDING_COLOR, WORLD_MIN } from '../constants'
import { buildRoute, midpoint } from '../geometry'
import type { Point, StartLine } from '../model'
import { useCourse } from '../store'

const MARK_RADIUS = 16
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
      <rect x={-vw / 2} y={-vh / 2} width={vw} height={vh} fill="#e5e7eb" />

      {/* Legs */}
      <path d={route.d} fill="none" stroke="#1e3a8a" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      {route.arrows.map((a, i) => (
        <polygon
          key={i}
          points="-9,-7 9,0 -9,7"
          fill="#1e3a8a"
          transform={`translate(${a.x} ${a.y}) rotate(${a.angle})`}
        />
      ))}

      {/* Start line */}
      {line && (
        <g>
          <line x1={line.pin.x} y1={line.pin.y} x2={line.boat.x} y2={line.boat.y} stroke="#111827" strokeWidth={3} />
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
            y={midpoint(line.pin, line.boat).y + 26}
            textAnchor="middle"
            fontSize={14}
            fontWeight={700}
            fill="#111827"
            pointerEvents="none"
          >
            START
          </text>
          {/* Pin end */}
          <g
            className="cursor-grab"
            onPointerDown={(e) => begin(e, { kind: 'pin', grab: grabOffset(e, line.pin), line })}
          >
            <circle cx={line.pin.x} cy={line.pin.y} r={HIT_RADIUS} fill="transparent" />
            <circle cx={line.pin.x} cy={line.pin.y} r={9} fill="#f97316" stroke="#111827" strokeWidth={2} />
          </g>
          {/* Committee boat end */}
          <g
            className="cursor-grab"
            onPointerDown={(e) => begin(e, { kind: 'boat', grab: grabOffset(e, line.boat), line })}
          >
            <circle cx={line.boat.x} cy={line.boat.y} r={HIT_RADIUS} fill="transparent" />
            <path
              d="M -16 -7 L 10 -7 L 18 0 L 10 7 L -16 7 Z"
              transform={`translate(${line.boat.x} ${line.boat.y})`}
              fill="#ffffff"
              stroke="#111827"
              strokeWidth={2}
            />
            <line x1={line.boat.x - 4} y1={line.boat.y - 7} x2={line.boat.x - 4} y2={line.boat.y - 24} stroke="#111827" strokeWidth={2} />
            <path d={`M ${line.boat.x - 4} ${line.boat.y - 24} l 12 4 l -12 4 Z`} fill="#f97316" />
          </g>
        </g>
      )}

      {/* Marks */}
      {course.marks.map((m) => {
        const selected = m.id === selectedId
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
            {selected && (
              <circle cx={m.x} cy={m.y} r={MARK_RADIUS + 9} fill="none" stroke="#2563eb" strokeWidth={3} strokeDasharray="6 4" />
            )}
            <circle cx={m.x} cy={m.y} r={MARK_RADIUS} fill="#facc15" stroke={ROUNDING_COLOR[m.rounding]} strokeWidth={4} />
            <text
              x={m.x}
              y={m.y}
              dy="0.35em"
              textAnchor="middle"
              fontSize={m.name.length > 2 ? 11 : 15}
              fontWeight={700}
              fill="#111827"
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
