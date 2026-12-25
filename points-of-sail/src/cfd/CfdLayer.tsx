import { useEffect, useRef } from 'react'
import type { Probe } from '../probe'
import type { Point } from '../sail'
import { LbmTunnel } from './lbm'
import { inkRgb } from '../theme'

/** Tunnel size in screen units: upwind and downwind of the boat, and across. */
const UP = 250
const DOWN = 420
const ACROSS = 500
/** Screen units per lattice cell. */
const CELL = 1.1
const NX = Math.round((UP + DOWN) / CELL)
const NY = Math.round(ACROSS / CELL)
/** Free-stream speed in lattice units, and relaxation (1 / tau): viscosity, so Reynolds number. */
const U0 = 0.09
const OMEGA = 1 / 0.54
/** Cells read back round the probe point (for the telltales), and how often (frames). */
const PROBE = 80
const PROBE_EVERY = 2

/**
 * Live CFD: the lattice Boltzmann tunnel drawn in the SVG, turned to face the apparent wind.
 * `sail` is the sail in world units; `stream` the apparent wind (its size sets the pace).
 */
export function CfdLayer({
  sail,
  stream,
  onFail,
  probe,
  probeAt,
}: {
  sail: Point[]
  stream: Point
  onFail: () => void
  /** Filled with a sampler of the simulated air near `probeAt` (world units). */
  probe?: Probe
  probeAt?: Point
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ sail, stream, probeAt })
  useEffect(() => {
    latest.current = { sail, stream, probeAt }
  }, [sail, stream, probeAt])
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
      const { sail, stream, probeAt } = latest.current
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
      // Half-size cells: twice the steps to keep the air moving at the same pace on screen.
      sim.advance(Math.max(8, Math.min(36, Math.round(24 * sp))), U0, OMEGA)
      if (count % 30 === 0) ink = inkRgb().map((c) => c / 255) as [number, number, number]
      sim.draw(U0, ink)
      // Read the air round the telltales back from the GPU now and then.
      if (probe && probeAt && count++ % PROBE_EVERY === 0) {
        const gx = (probeAt.x * dir.x + probeAt.y * dir.y + UP) / CELL - PROBE / 2
        const gy = (ACROSS / 2 - (probeAt.x * across.x + probeAt.y * across.y)) / CELL - PROBE / 2
        const x0 = Math.max(0, Math.min(NX - PROBE, Math.round(gx)))
        const y0 = Math.max(0, Math.min(NY - PROBE, Math.round(gy)))
        const v = sim.readVelocity(x0, y0, PROBE, PROBE)
        probe.current = v
          ? (p) => {
              const fx = (p.x * dir.x + p.y * dir.y + UP) / CELL - x0
              const fy = (ACROSS / 2 - (p.x * across.x + p.y * across.y)) / CELL - y0
              const i = Math.floor(fx)
              const j = Math.floor(fy)
              if (i < 0 || j < 0 || i >= PROBE - 1 || j >= PROBE - 1) return null
              const tx = fx - i
              const ty = fy - j
              const at = (a: number, b: number, c: number) => v[((j + b) * PROBE + i + a) * 2 + c]
              const lerp = (c: number) =>
                (at(0, 0, c) * (1 - tx) + at(1, 0, c) * tx) * (1 - ty) + (at(0, 1, c) * (1 - tx) + at(1, 1, c) * tx) * ty
              const ux = lerp(0) / U0
              const uy = lerp(1) / U0
              // Grid x is along the flow, grid y is against `across`.
              return { x: ux * dir.x - uy * across.x, y: ux * dir.y - uy * across.y }
            }
          : null
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      if (probe) probe.current = null
      sim.dispose()
    }
  }, [onFail, probe])

  return (
    <g transform={`rotate(${angle})`} pointerEvents="none">
      <foreignObject x={-UP} y={-ACROSS / 2} width={UP + DOWN} height={ACROSS}>
        <canvas ref={canvas} width={NX} height={NY} style={{ width: '100%', height: '100%', display: 'block' }} />
      </foreignObject>
    </g>
  )
}
