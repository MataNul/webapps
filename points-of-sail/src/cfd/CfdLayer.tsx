import { useEffect, useRef } from 'react'
import type { Point } from '../sail'
import { LbmTunnel } from './lbm'
import { inkRgb } from '../theme'

/** Tunnel size in screen units: upwind and downwind of the boat, and across. */
const UP = 250
const DOWN = 420
const ACROSS = 500
/** Screen units per lattice cell. */
const CELL = 1.5
const NX = Math.round((UP + DOWN) / CELL)
const NY = Math.round(ACROSS / CELL)
/**
 * Free-stream speed in lattice units, and base relaxation (1 / tau): a low viscosity (Reynolds
 * number about 3700 over the sail), kept stable by the Smagorinsky model in the shader.
 */
const U0 = 0.09
const OMEGA = 1 / 0.502

/**
 * Live CFD: the lattice Boltzmann tunnel drawn in the SVG, turned to face the apparent wind.
 * `sail` is the sail in world units; `stream` the apparent wind (its size sets the pace).
 */
export function CfdLayer({ sail, stream, onFail }: { sail: Point[]; stream: Point; onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ sail, stream })
  useEffect(() => {
    latest.current = { sail, stream }
  }, [sail, stream])
  const speed = Math.hypot(stream.x, stream.y) || 1
  const a = { x: stream.x / speed, y: stream.y / speed }
  const angle = (Math.atan2(a.y, a.x) * 180) / Math.PI

  useEffect(() => {
    const sim = LbmTunnel.create(canvas.current!, NX, NY)
    if (!sim) {
      onFail()
      return
    }
    let frame = 0
    let count = 0
    let ink = inkRgb().map((c) => c / 255) as [number, number, number]
    const tick = () => {
      const { sail, stream } = latest.current
      const sp = Math.hypot(stream.x, stream.y) || 1
      const dir = { x: stream.x / sp, y: stream.y / sp }
      const across = { x: -dir.y, y: dir.x }
      // World to grid: x along the flow from the upwind edge, y up the canvas (GL rows).
      sim.setSail(
        sail.map((p) => ({
          x: (p.x * dir.x + p.y * dir.y + UP) / CELL,
          y: (ACROSS / 2 - (p.x * across.x + p.y * across.y)) / CELL,
        })),
      )
      // Faster apparent wind: more steps a frame.
      // Steps scale with 1 / CELL, so the air crosses the screen at the same pace on a finer grid.
      sim.advance(Math.max(6, Math.min(26, Math.round(17.6 * sp))), U0, OMEGA)
      if (count++ % 30 === 0) ink = inkRgb().map((c) => c / 255) as [number, number, number]
      sim.draw(U0, ink)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      sim.dispose()
    }
  }, [onFail])

  return (
    <g transform={`rotate(${angle})`} pointerEvents="none">
      <foreignObject x={-UP} y={-ACROSS / 2} width={UP + DOWN} height={ACROSS}>
        <canvas ref={canvas} width={NX} height={NY} style={{ width: '100%', height: '100%', display: 'block' }} />
      </foreignObject>
    </g>
  )
}
