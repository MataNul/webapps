import { useEffect, useRef, useState } from 'react'
import { Dinghy, type DinghyPose } from './components/Dinghy'
import { PointsOfSailDiagram } from './components/PointsOfSailDiagram'
import { WindField } from './components/WindField'
import { BY_THE_LEE, boomEase, offWind, pointOfSail, tackName, windSide, wrap } from './sailing'
import { COLORS } from './theme'

const VIEW = { x: -300, y: -362, w: 600, h: 664 }
const RING = 285

/** Seconds for the boom to get most of the way to its new trim; a gybe slams across faster. */
const TRIM_TIME = 0.45
const GYBE_TIME = 0.09
const RUDDER_TIME = 0.15

/**
 * Points of sail visualiser: a dinghy in the middle of a points of sail diagram, wind from the
 * top. Drag the boat (any part) to turn it; the sail re-trims, the rudder shows the turn, the
 * sailor sits to windward, and turning the stern through the wind gybes the boom across.
 */
export default function App() {
  const [heading, setHeading] = useState(60)
  const headingRef = useRef(heading)
  const [pose, setPose] = useState<DinghyPose & { boomSide: number }>({ heading, boom: 30, draft: 14, rudder: 0, crewX: -26, boomSide: 1 })
  const [flash, setFlash] = useState<{ text: string; key: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const grab = useRef<{ offset: number; id: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  // Animation state that does not need to re-render on its own.
  const sim = useRef({ boom: 30, boomSide: 1, gybing: 0, rudder: 0, crewX: -26, last: 60, t: 0 })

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
      if (side !== s.boomSide) {
        if (off < 90) s.boomSide = side
        else if (180 - off >= BY_THE_LEE) {
          // The stern has gone through the wind, past sailing by the lee: the boom slams across.
          s.boomSide = side
          s.gybing = 0.6
          setFlash({ text: 'Gybe!', key: now })
        }
      }
      // By the lee: the boom stays squared out on its old side.
      const target = s.boomSide * (side === s.boomSide ? boomEase(h) : 85)
      const k = 1 - Math.exp(-dt / (s.gybing > 0 ? GYBE_TIME : TRIM_TIME))
      s.boom += (target - s.boom) * k
      s.gybing = Math.max(0, s.gybing - dt)

      // Rudder: follows the rate of turn (turning to starboard puts the blade to starboard).
      const rate = dt > 0 ? turn / dt : 0
      const rudderTarget = Math.max(-35, Math.min(35, rate * 0.25))
      s.rudder += (rudderTarget - s.rudder) * (1 - Math.exp(-dt / RUDDER_TIME))

      // Sailor to windward (the side away from the boom): hiked out on the wind, inboard running.
      const hike = off < 35 ? 0.2 : off <= 100 ? 1 : 1 - ((off - 100) / 80) * 0.75
      const crewTarget = -s.boomSide * 26 * hike
      s.crewX += (crewTarget - s.crewX) * (1 - Math.exp(-dt / 0.35))

      // Sail draft: full to leeward when drawing; luffing (flapping) in irons.
      const luffing = off < 35
      const draft = luffing ? Math.sin(s.t * 22) * 4 * (1 - off / 45) : 14

      setPose((p) => {
        const next = { heading: h, boom: s.boom, draft, rudder: s.rudder, crewX: s.crewX, boomSide: s.boomSide }
        const still =
          !luffing &&
          p.heading === next.heading &&
          p.boomSide === next.boomSide &&
          Math.abs(p.boom - next.boom) < 0.01 &&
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

  /** Bearing (degrees clockwise from north) of a pointer from the centre of the diagram. */
  const bearing = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current!
    const m = svg.getScreenCTM()!.inverse()
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return (Math.atan2(p.x, -p.y) * 180) / Math.PI
  }

  const onGrab = (e: React.PointerEvent) => {
    e.preventDefault()
    svgRef.current!.setPointerCapture(e.pointerId)
    // Turn about the centre, keeping hold of whichever part of the boat was grabbed.
    grab.current = { offset: wrap(bearing(e) - headingRef.current), id: e.pointerId }
    setDragging(true)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!grab.current || grab.current.id !== e.pointerId) return
    turnTo(bearing(e) - grab.current.offset)
  }
  const onUp = (e: React.PointerEvent) => {
    if (grab.current?.id !== e.pointerId) return
    grab.current = null
    setDragging(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') turnTo(headingRef.current - (e.shiftKey ? 15 : 3))
      else if (e.key === 'ArrowRight') turnTo(headingRef.current + (e.shiftKey ? 15 : 3))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pos = pointOfSail(heading)
  const off = Math.round(offWind(heading))
  const tack = tackName(pose.boomSide, heading)
  const marker = { x: Math.sin((heading * Math.PI) / 180) * RING, y: -Math.cos((heading * Math.PI) / 180) * RING }

  return (
    <div className="flex h-full flex-col bg-white text-neutral-900">
      <header className="flex items-center justify-between border-b border-neutral-200 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
        <h1 className="text-sm font-semibold tracking-tight">Points of Sail</h1>
        <a href="../apps/" className="rounded-md px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900">
          All apps
        </a>
      </header>
      <main className="relative flex-1 overflow-hidden" style={{ background: COLORS.water }}>
        <svg
          ref={svgRef}
          className="absolute inset-0 h-full w-full select-none"
          viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{ cursor: dragging ? 'grabbing' : undefined, touchAction: 'none' }}
          role="img"
          aria-label={`Dinghy heading ${off}° off the wind: ${pos.name}, ${tack}`}
        >
          <WindField left={VIEW.x - 400} top={VIEW.y - 200} width={VIEW.w + 800} height={VIEW.h + 400} />
          <PointsOfSailDiagram radius={RING} current={pos.name} />
          {/* Wind from the top */}
          <g pointerEvents="none" transform={`translate(0 ${-RING - 52})`} fill={COLORS.ink}>
            <text textAnchor="middle" fontSize={12} fontWeight={600} letterSpacing={1.5} y={-14}>
              WIND
            </text>
            <path d="M 0 -6 V 16" stroke={COLORS.ink} strokeWidth={1.6} />
            <path d="M -6 10 L 0 18 L 6 10" fill="none" stroke={COLORS.ink} strokeWidth={1.6} strokeLinejoin="round" />
          </g>
          {/* Heading marker on the ring */}
          <line x1={0} y1={0} x2={marker.x} y2={marker.y} stroke={COLORS.course} strokeOpacity={0.35} strokeDasharray="4 5" pointerEvents="none" />
          <circle cx={marker.x} cy={marker.y} r={6} fill={COLORS.course} pointerEvents="none" />
          <Dinghy pose={pose} onGrab={onGrab} />
        </svg>

        <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-white/80 px-3 py-2 text-neutral-800 shadow-sm">
          <div className="text-base font-semibold" style={{ color: pos.name === 'In irons' ? COLORS.course : undefined }}>
            {pos.name}
          </div>
          <div className="text-xs text-neutral-600">
            {tack} · {off}° off the wind
          </div>
        </div>

        {flash && (
          <div
            key={flash.key}
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-[flash_1.1s_ease-out_forwards] rounded-md px-3 py-1.5 text-lg font-semibold text-white shadow"
            style={{ background: COLORS.course }}
          >
            {flash.text}
          </div>
        )}

        <p className="pointer-events-none absolute right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 text-center text-xs text-neutral-500">
          Drag the boat to turn it · arrow keys work too
        </p>
      </main>
    </div>
  )
}
