import { useEffect, useRef } from 'react'
import type { Field } from '../exactFlow'
import { inkRgb } from '../theme'

type WakeField = Field & { velAt: (p: { x: number; y: number }, t: number) => { x: number; y: number } }

type Box = { x: number; y: number; w: number; h: number }
type P = { x: number; y: number; age: number; life: number; trail: number[]; band: number }

/**
 * Wind-map style flow (like Windy): thousands of particles drift with the air on a canvas and
 * leave soft trails that fade; faster air draws a little darker. Reads the latest flow field
 * each frame through `getField`.
 */
export function WindyLayer({ box, getField, airSpeed }: { box: Box; getField: () => WakeField | null; airSpeed: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    let frame = 0
    let prev = performance.now()
    const count = 420
    /** Trail length in steps: each particle keeps its last few positions, redrawn every frame. */
    const TRAIL = 14
    const spawn = (): P => {
      const x = box.x + Math.random() * box.w
      const y = box.y + Math.random() * box.h
      return { x, y, age: 0, life: 1.5 + Math.random() * 3, trail: [x, y], band: 1 }
    }
    let ps: P[] = Array.from({ length: count }, () => ({ ...spawn(), age: Math.random() * 3 }))
    const fit = () => {
      const r = el.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.round(r.width * dpr))
      const h = Math.max(1, Math.round(r.height * dpr))
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
    }
    let ink = inkRgb()
    let frames = 0
    const tick = (now: number) => {
      // Follow the theme (light or dark) every so often.
      if (++frames % 30 === 0) ink = inkRgb()
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      fit()
      const field = getField()
      const sx = el.width / box.w
      const sy = el.height / box.h
      // Redrawn from scratch each frame (fading on the canvas leaves faint residue behind).
      ctx.clearRect(0, 0, el.width, el.height)
      if (field) {
        const cap = 2.2 * field.speed
        ps = ps.map((p) => {
          const v = field.velAt(p, now / 1000)
          let sp = Math.hypot(v.x, v.y)
          const k = sp > cap ? cap / sp : 1
          sp *= k
          const nx = p.x + v.x * k * airSpeed * dt
          const ny = p.y + v.y * k * airSpeed * dt
          const age = p.age + dt
          if (age > p.life || nx < box.x || nx > box.x + box.w || ny < box.y || ny > box.y + box.h) return spawn()
          const r = sp / field.speed
          const trail = [nx, ny, ...p.trail].slice(0, TRAIL * 2)
          return { x: nx, y: ny, age, life: p.life, trail, band: r < 0.8 ? 0 : r < 1.2 ? 1 : 2 }
        })
      }
      // One stroke per speed band and trail step: older steps fainter; particles fade in and out.
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      ctx.lineWidth = 1.1 * dpr
      ctx.lineCap = 'round'
      for (let band = 0; band < 3; band++) {
        for (let k = 0; k < TRAIL - 1; k++) {
          ctx.strokeStyle = `rgba(${ink.join(',')},${([0.1, 0.15, 0.21][band] * (1 - k / (TRAIL - 1))).toFixed(3)})`
          ctx.beginPath()
          for (const p of ps) {
            if (p.band !== band || p.trail.length < (k + 2) * 2) continue
            const life = Math.min(1, p.age / 0.4, (p.life - p.age) / 0.4)
            if (life < 0.5) continue
            ctx.moveTo((p.trail[k * 2] - box.x) * sx, (p.trail[k * 2 + 1] - box.y) * sy)
            ctx.lineTo((p.trail[k * 2 + 2] - box.x) * sx, (p.trail[k * 2 + 3] - box.y) * sy)
          }
          ctx.stroke()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [box, getField, airSpeed])

  return (
    <foreignObject x={box.x} y={box.y} width={box.w} height={box.h} pointerEvents="none">
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
    </foreignObject>
  )
}
