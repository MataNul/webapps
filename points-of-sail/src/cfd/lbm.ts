import { MASK, RENDER, STEP, VERT } from './shaders'

/**
 * A GPU wind tunnel: lattice Boltzmann (D2Q9, BGK) on a grid lined up with the oncoming air.
 * The sail is a solid wall (bounce-back); smoke stripes released upwind show the flow.
 * Needs WebGL2 with float render targets; `LbmTunnel.create` returns null without them.
 */
/** Smoke: one stripe every STRIPE cells across the tunnel, STRIPE_WIDTH cells wide. */
const STRIPE = 12
const STRIPE_WIDTH = 1

export class LbmTunnel {
  private gl: WebGL2RenderingContext
  private nx: number
  private ny: number
  private step: WebGLProgram
  private mask: WebGLProgram
  private render: WebGLProgram
  private sets: { tex: WebGLTexture[]; fb: WebGLFramebuffer }[]
  private maskTex: WebGLTexture
  private qTex: WebGLTexture[]
  private maskFb: WebGLFramebuffer
  private cur = 0
  private vao: WebGLVertexArrayObject

  static create(canvas: HTMLCanvasElement, nx: number, ny: number): LbmTunnel | null {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false })
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null
    try {
      return new LbmTunnel(gl, nx, ny)
    } catch (e) {
      console.warn('CFD unavailable:', e)
      return null
    }
  }

  private constructor(gl: WebGL2RenderingContext, nx: number, ny: number) {
    this.gl = gl
    this.nx = nx
    this.ny = ny
    this.step = program(gl, STEP)
    this.mask = program(gl, MASK)
    this.render = program(gl, RENDER)
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.sets = [0, 1].map(() => {
      const tex = [0, 1, 2].map(() => texture(gl, nx, ny, gl.RGBA32F, gl.RGBA, gl.FLOAT))
      const fb = gl.createFramebuffer()!
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('float framebuffer incomplete')
      return { tex, fb }
    })
    this.maskTex = texture(gl, nx, ny, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
    this.maskFb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTex, 0)
    // Where the wall lies along each link (two textures, four links each).
    this.qTex = [0, 1].map((i) => {
      const t = texture(gl, nx, ny, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1 + i, gl.TEXTURE_2D, t, 0)
      return t
    })
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('mask framebuffer incomplete')
    this.reset(0.09)
  }

  /** Fill the tunnel with still smoke-free air moving at the free stream. */
  reset(u: number) {
    const { gl, nx, ny } = this
    const w = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36]
    const cx = [0, 1, 0, -1, 0, 1, -1, -1, 1]
    const f = w.map((wi, i) => wi * (1 + 3 * cx[i] * u + 4.5 * (cx[i] * u) ** 2 - 1.5 * u * u))
    const layer = (vals: (k: number) => number[]) => {
      const a = new Float32Array(nx * ny * 4)
      for (let k = 0; k < nx * ny; k++) a.set(vals(k), k * 4)
      return a
    }
    // Smoke stripes already all the way down the tunnel, so the flow shows straight away.
    const stripe = (k: number) => (Math.floor(k / nx) % STRIPE < STRIPE_WIDTH ? 1 : 0)
    const data = [layer(() => f.slice(0, 4)), layer(() => f.slice(4, 8)), layer((k) => [f[8], stripe(k), 0, 0])]
    for (const set of this.sets)
      set.tex.forEach((t, i) => {
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.FLOAT, data[i])
      })
  }

  /** The sail as a polyline in grid cells (x downwind, y up the canvas). */
  setSail(points: { x: number; y: number }[]) {
    const { gl } = this
    const flat = new Float32Array(points.flatMap((p) => [p.x, p.y]))
    gl.useProgram(this.mask)
    gl.uniform2fv(gl.getUniformLocation(this.mask, 'uSail'), flat)
    gl.uniform1i(gl.getUniformLocation(this.mask, 'uSailN'), points.length)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFb)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    gl.viewport(0, 0, this.nx, this.ny)
    gl.bindVertexArray(this.vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private bindState(prog: WebGLProgram) {
    const { gl } = this
    const src = this.sets[this.cur]
    ;['t0', 't1', 't2'].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, src.tex[i])
      gl.uniform1i(gl.getUniformLocation(prog, name), i)
    })
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex)
    gl.uniform1i(gl.getUniformLocation(prog, 'uMask'), 3)
    this.qTex.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE4 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(gl.getUniformLocation(prog, `uQ${i}`), 4 + i)
    })
    gl.uniform2i(gl.getUniformLocation(prog, 'uSize'), this.nx, this.ny)
  }

  /** Advance `n` lattice steps with free-stream speed `u` (lattice units) and relaxation omega. */
  /** `centre` (cells): round the sail; well away from it the air is gently eased back to the free stream. */
  advance(n: number, u: number, omega: number, centre: [number, number] = [0, 0], far: [number, number, number] = [110, 230, 0.003]) {
    const { gl } = this
    gl.useProgram(this.step)
    gl.uniform2f(gl.getUniformLocation(this.step, 'uU'), u, 0)
    gl.uniform1f(gl.getUniformLocation(this.step, 'uOmega'), omega)
    gl.uniform1f(gl.getUniformLocation(this.step, 'uStripe'), STRIPE)
    gl.uniform2f(gl.getUniformLocation(this.step, 'uCentre'), centre[0], centre[1])
    gl.uniform3f(gl.getUniformLocation(this.step, 'uFar'), far[0], far[1], far[2])
    gl.viewport(0, 0, this.nx, this.ny)
    gl.bindVertexArray(this.vao)
    for (let k = 0; k < n; k++) {
      this.bindState(this.step)
      const dst = this.sets[1 - this.cur]
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb)
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.cur = 1 - this.cur
    }
  }

  /**
   * Read back the velocity (lattice units, grid axes) of a w × h block of cells starting at
   * (x0, y0): pairs of (ux, uy) row by row, or null if the block is off the grid.
   */
  readVelocity(x0: number, y0: number, w: number, h: number): Float32Array | null {
    const { gl, nx, ny } = this
    x0 = Math.max(0, Math.min(nx - w, Math.round(x0)))
    y0 = Math.max(0, Math.min(ny - h, Math.round(y0)))
    if (w > nx || h > ny) return null
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sets[this.cur].fb)
    const parts = [0, 1, 2].map((i) => {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i)
      const a = new Float32Array(w * h * 4)
      gl.readPixels(x0, y0, w, h, gl.RGBA, gl.FLOAT, a)
      return a
    })
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    const cx = [0, 1, 0, -1, 0, 1, -1, -1, 1]
    const cy = [0, 0, 1, 0, -1, 1, 1, -1, -1]
    const out = new Float32Array(w * h * 2)
    for (let k = 0; k < w * h; k++) {
      let rho = 0
      let mx = 0
      let my = 0
      for (let i = 0; i < 9; i++) {
        const f = i < 4 ? parts[0][k * 4 + i] : i < 8 ? parts[1][k * 4 + i - 4] : parts[2][k * 4]
        rho += f
        mx += f * cx[i]
        my += f * cy[i]
      }
      out[k * 2] = mx / Math.max(rho, 1e-3)
      out[k * 2 + 1] = my / Math.max(rho, 1e-3)
    }
    return out
  }

  /** Draw the tunnel; `ink` (0–1 RGB) colours the smoke. */
  draw(u: number, ink: [number, number, number] = [0.2, 0.2, 0.2]) {
    const { gl } = this
    gl.useProgram(this.render)
    this.bindState(this.render)
    gl.uniform1f(gl.getUniformLocation(this.render, 'uSpeed'), u)
    gl.uniform3f(gl.getUniformLocation(this.render, 'uInk'), ink[0], ink[1], ink[2])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.nx, this.ny)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

function program(gl: WebGL2RenderingContext, frag: string): WebGLProgram {
  const make = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    return s
  }
  const p = gl.createProgram()!
  gl.attachShader(p, make(gl.VERTEX_SHADER, VERT))
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(p, 0, 'pos')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link')
  return p
}

function texture(gl: WebGL2RenderingContext, w: number, h: number, internal: number, format: number, type: number) {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return t
}

/** Whether this browser can run the CFD tunnel (WebGL2 with float render targets). */
export function cfdSupported(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    return !!gl && !!gl.getExtension('EXT_color_buffer_float')
  } catch {
    return false
  }
}
