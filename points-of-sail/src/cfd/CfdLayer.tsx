import { useEffect, useRef } from 'react'
import type { Point } from '../sail'
import type { Probe } from '../probe'
import { LbmTunnel } from './lbm'
import { inkRgb } from '../theme'

/** Tunnel size in screen units: upwind and downwind of the boat, and across. */
const UP = 250
const DOWN = 420
const ACROSS = 500
/** Screen units per lattice cell. */
const CELL = 2.2
/** Cells read back round the probe point (for the telltales), and how often (frames). */
const PROBE = 60
const PROBE_EVERY = 2
/** Time constant (s) the read-back air is averaged over, so the telltales don't jitter. */
const PROBE_AVG = 0.25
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
export function CfdLayer({
  sail,
  stream,
  onFail,
  probe,
  probeAt,
}: {
  sail: Point[]
  stream: Point
  onFail: (reason: string) => void
  /** Filled with a sampler of the simulated air near `probeAt` (world units), time-averaged. */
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
      onFail(LbmTunnel.lastError || 'could not start')
      return
    }
    // The GPU gave up (driver reset, out of memory): say so rather than leave a blank tunnel.
    const lost = (e: Event) => {
      e.preventDefault()
      onFail('the GPU reset the graphics context')
    }
    const el = canvas.current!
    el.addEventListener('webglcontextlost', lost)
    let frame = 0
    let count = 0
    let ink = inkRgb().map((c) => c / 255) as [number, number, number]
    // Time-averaged read-back of the air round the telltales, and where its box sits.
    let avg: Float32Array | null = null
    let box = { x0: -1, y0: -1 }
    let last = performance.now()
    const tick = (now: number) => {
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
      // Steps scale with 1 / CELL, so the air crosses the screen at the same pace on any grid.
      // The far-field pull starts 165 px from the sail and is full by 345 px.
      sim.advance(Math.max(4, Math.min(18, Math.round((26.4 / CELL) * sp))), U0, OMEGA, [UP / CELL, NY / 2], [165 / CELL, 345 / CELL, 0.002 * CELL])
      if (count++ % 30 === 0) ink = inkRgb().map((c) => c / 255) as [number, number, number]
      sim.draw(U0, ink)
      // Read the air round the telltales back from the GPU now and then, averaged over time.
      if (probe && probeAt && count % PROBE_EVERY === 0) {
        const dt = Math.min(0.2, (now - last) / 1000)
        last = now
        const gx = (probeAt.x * dir.x + probeAt.y * dir.y + UP) / CELL - PROBE / 2
        const gy = (ACROSS / 2 - (probeAt.x * across.x + probeAt.y * across.y)) / CELL - PROBE / 2
        const x0 = Math.max(0, Math.min(NX - PROBE, Math.round(gx)))
        const y0 = Math.max(0, Math.min(NY - PROBE, Math.round(gy)))
        const v = sim.readVelocity(x0, y0, PROBE, PROBE)
        if (v) {
          if (!avg || x0 !== box.x0 || y0 !== box.y0) {
            // The box moved (a new trim or heading): start the average afresh.
            avg = v.slice()
            box = { x0, y0 }
          } else {
            const k = 1 - Math.exp(-dt / PROBE_AVG)
            for (let n = 0; n < v.length; n++) avg[n] += (v[n] - avg[n]) * k
          }
          const a = avg
          probe.current = (p) => {
            const fx = (p.x * dir.x + p.y * dir.y + UP) / CELL - x0
            const fy = (ACROSS / 2 - (p.x * across.x + p.y * across.y)) / CELL - y0
            const i = Math.floor(fx)
            const j = Math.floor(fy)
            if (i < 0 || j < 0 || i >= PROBE - 1 || j >= PROBE - 1) return null
            const tx = fx - i
            const ty = fy - j
            const at = (di: number, dj: number, c: number) => a[((j + dj) * PROBE + i + di) * 2 + c]
            const lerp = (c: number) =>
              (at(0, 0, c) * (1 - tx) + at(1, 0, c) * tx) * (1 - ty) + (at(0, 1, c) * (1 - tx) + at(1, 1, c) * tx) * ty
            const ux = lerp(0) / U0
            const uy = lerp(1) / U0
            // Grid x is along the flow, grid y is against `across`.
            return { x: ux * dir.x - uy * across.x, y: ux * dir.y - uy * across.y }
          }
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('webglcontextlost', lost)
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
