import { useEffect, useRef } from 'react'
import type { Field } from '../exactFlow'

type WakeField = Field & { velAt: (p: { x: number; y: number }, t: number) => { x: number; y: number } }

type Box = { x: number; y: number; w: number; h: number }
type P = { x: number; y: number; age: number; life: number }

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
    const spawn = (): P => ({ x: box.x + Math.random() * box.w, y: box.y + Math.random() * box.h, age: 0, life: 1.5 + Math.random() * 3 })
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
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      fit()
      const field = getField()
      const sx = el.width / box.w
      const sy = el.height / box.h
      // Fade the old trails.
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = 'rgba(0,0,0,0.05)'
      ctx.fillRect(0, 0, el.width, el.height)
      ctx.globalCompositeOperation = 'source-over'
      if (field) {
        // Three speed bands, one stroke each: slow lighter, fast darker.
        const bands: number[][] = [[], [], []]
        const cap = 2.2 * field.speed
        ps = ps.map((p) => {
          const v = field.velAt(p, now / 1000)
          let s = Math.hypot(v.x, v.y)
          const k = s > cap ? cap / s : 1
          s *= k
          const nx = p.x + v.x * k * airSpeed * dt
          const ny = p.y + v.y * k * airSpeed * dt
          const age = p.age + dt
          if (age > p.life || nx < box.x || nx > box.x + box.w || ny < box.y || ny > box.y + box.h) return spawn()
          const r = s / field.speed
          bands[r < 0.8 ? 0 : r < 1.2 ? 1 : 2].push((p.x - box.x) * sx, (p.y - box.y) * sy, (nx - box.x) * sx, (ny - box.y) * sy)
          return { x: nx, y: ny, age, life: p.life }
        })
        ctx.lineWidth = 1.1 * Math.min(2, window.devicePixelRatio || 1)
        ctx.lineCap = 'round'
        bands.forEach((seg, b) => {
          ctx.strokeStyle = `rgba(40,40,40,${[0.08, 0.12, 0.17][b]})`
          ctx.beginPath()
          for (let i = 0; i < seg.length; i += 4) {
            ctx.moveTo(seg[i], seg[i + 1])
            ctx.lineTo(seg[i + 2], seg[i + 3])
          }
          ctx.stroke()
        })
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
