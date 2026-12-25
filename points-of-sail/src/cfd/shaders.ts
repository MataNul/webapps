/** GLSL for the lattice Boltzmann (D2Q9) wind tunnel. Grid x runs downwind, y across. */

export const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0.0, 1.0); }
`

/** Solid cells: within a cell of the sail polyline (grid coordinates). */
export const MASK = `#version 300 es
precision highp float;
uniform vec2 uSail[17];
uniform int uSailN;
out vec4 o;
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - a - ab * t);
}
void main() {
  vec2 p = gl_FragCoord.xy;
  float d = 1e9;
  for (int i = 0; i < 16; i++) {
    if (i + 1 >= uSailN) break;
    d = min(d, segDist(p, uSail[i], uSail[i + 1]));
  }
  o = vec4(d < 1.2 ? 1.0 : 0.0, 0.0, 0.0, 1.0);
}
`

const COMMON = `
const ivec2 C[9] = ivec2[9](ivec2(0,0), ivec2(1,0), ivec2(0,1), ivec2(-1,0), ivec2(0,-1),
                            ivec2(1,1), ivec2(-1,1), ivec2(-1,-1), ivec2(1,-1));
const float W[9] = float[9](4.0/9.0, 1.0/9.0, 1.0/9.0, 1.0/9.0, 1.0/9.0,
                            1.0/36.0, 1.0/36.0, 1.0/36.0, 1.0/36.0);
const int OPP[9] = int[9](0, 3, 4, 1, 2, 7, 8, 5, 6);
uniform sampler2D t0;
uniform sampler2D t1;
uniform sampler2D t2;
uniform ivec2 uSize;
float fget(ivec2 p, int i) {
  if (i < 4) return texelFetch(t0, p, 0)[i];
  if (i < 8) return texelFetch(t1, p, 0)[i - 4];
  return texelFetch(t2, p, 0).r;
}
float feq(int i, float rho, vec2 u) {
  float cu = dot(vec2(C[i]), u);
  return W[i] * rho * (1.0 + 3.0 * cu + 4.5 * cu * cu - 1.5 * dot(u, u));
}
bool inside(ivec2 q) { return q.x >= 0 && q.y >= 0 && q.x < uSize.x && q.y < uSize.y; }
vec2 velAt(ivec2 p) {
  p = clamp(p, ivec2(0), uSize - 1);
  float rho = 0.0; vec2 m = vec2(0.0);
  for (int i = 0; i < 9; i++) { float f = fget(p, i); rho += f; m += f * vec2(C[i]); }
  return m / max(rho, 1e-3);
}
`

/** One stream + collide step (pull streaming, bounce-back on the sail), plus the smoke. */
export const STEP = `#version 300 es
precision highp float;
precision highp int;
${COMMON}
uniform sampler2D uMask;
uniform vec2 uU;
uniform float uOmega;
uniform float uStripe;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
float dyeAt(vec2 x) {
  // Bilinear smoke sample (float textures are not always filterable).
  x -= 0.5;
  ivec2 i = ivec2(floor(x));
  vec2 f = fract(x);
  float a = texelFetch(t2, clamp(i, ivec2(0), uSize - 1), 0).g;
  float b = texelFetch(t2, clamp(i + ivec2(1, 0), ivec2(0), uSize - 1), 0).g;
  float c = texelFetch(t2, clamp(i + ivec2(0, 1), ivec2(0), uSize - 1), 0).g;
  float d = texelFetch(t2, clamp(i + ivec2(1, 1), ivec2(0), uSize - 1), 0).g;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float f[9];
  if (texelFetch(uMask, p, 0).r > 0.5) {
    for (int i = 0; i < 9; i++) f[i] = feq(i, 1.0, vec2(0.0));
    o0 = vec4(f[0], f[1], f[2], f[3]); o1 = vec4(f[4], f[5], f[6], f[7]); o2 = vec4(f[8], 0.0, 0.0, 0.0);
    return;
  }
  for (int i = 0; i < 9; i++) {
    ivec2 q = p - C[i];
    if (!inside(q)) f[i] = feq(i, 1.0, uU);
    else if (texelFetch(uMask, q, 0).r > 0.5) f[i] = fget(p, OPP[i]);
    else f[i] = fget(q, i);
  }
  float rho = 0.0; vec2 m = vec2(0.0);
  for (int i = 0; i < 9; i++) { rho += f[i]; m += f[i] * vec2(C[i]); }
  rho = max(rho, 1e-3);
  vec2 u = m / rho;
  float s = length(u);
  if (s > 0.3) u *= 0.3 / s;
  // Inflow edge: the free stream.
  bool inlet = p.x == 0;
  for (int i = 0; i < 9; i++) {
    if (inlet) f[i] = feq(i, 1.0, uU);
    else f[i] += (feq(i, rho, u) - f[i]) * uOmega;
  }
  // Smoke: carried along with the air, released in stripes at the inflow edge.
  float dye = dyeAt(vec2(p) + 0.5 - u) * 0.9995;
  if (p.x < 2) dye = mod(float(p.y), uStripe) < 2.0 ? 1.0 : 0.0;
  o0 = vec4(f[0], f[1], f[2], f[3]);
  o1 = vec4(f[4], f[5], f[6], f[7]);
  o2 = vec4(f[8], dye, length(u), 0.0);
}
`

/**
 * Draw: pressure as a wash (red above the free stream, blue below, from the density: p = ρ/3),
 * turbulence as a shimmering dark speckle where the air swirls hard (vorticity), smoke on top,
 * all faded at the tunnel's edges.
 */
export const RENDER = `#version 300 es
precision highp float;
precision highp int;
${COMMON}
uniform sampler2D uMask;
uniform float uSpeed;
uniform float uTime;
uniform vec3 uInk;
out vec4 o;
float rhoAt(ivec2 p) {
  p = clamp(p, ivec2(0), uSize - 1);
  if (texelFetch(uMask, p, 0).r > 0.5) return 1.0;
  float r = 0.0;
  for (int i = 0; i < 9; i++) r += fget(p, i);
  return r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec4 over(vec4 top, vec4 under) { return top + under * (1.0 - top.a); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (texelFetch(uMask, p, 0).r > 0.5) { o = vec4(0.0); return; }
  // Pressure, smoothed over a small cross (the raw density carries sound-wave ripples).
  float r = 0.0;
  for (int k = -2; k <= 2; k++) r += rhoAt(p + ivec2(k * 2, 0)) + rhoAt(p + ivec2(0, k * 2));
  float dp = r / 10.0 - 1.0;
  float pr = clamp(dp / (3.0 * uSpeed * uSpeed), -1.0, 1.0);
  vec3 high = vec3(0.70, 0.13, 0.11);
  vec3 low = vec3(0.16, 0.36, 0.62);
  // Small differences (far field, sound ripples) fade out; the real highs and lows show.
  float pa = smoothstep(0.12, 0.9, abs(pr)) * 0.5;
  vec4 col = vec4((pr > 0.0 ? high : low) * pa, pa);
  // Turbulence: strong swirl, shown as moving grain.
  vec2 rr = velAt(p + ivec2(1, 0)), l = velAt(p - ivec2(1, 0));
  vec2 u = velAt(p + ivec2(0, 1)), d = velAt(p - ivec2(0, 1));
  float curl = abs((rr.y - l.y) - (u.x - d.x)) / max(uSpeed, 1e-3);
  float w = clamp(curl * 1.6 - 0.12, 0.0, 1.0);
  float grain = step(hash(vec2(p) + floor(uTime * 12.0) * 17.0), w * 0.75);
  float ta = grain * 0.55 * w;
  col = over(vec4(uInk * ta, ta), col);
  // Smoke on top.
  float smoke = clamp(texelFetch(t2, p, 0).g * 1.3, 0.0, 1.0) * 0.55;
  col = over(vec4(uInk * smoke, smoke), col);
  vec2 g = vec2(p) / vec2(uSize);
  float edge = smoothstep(0.0, 0.08, g.x) * smoothstep(1.0, 0.85, g.x) * smoothstep(0.0, 0.1, g.y) * smoothstep(1.0, 0.9, g.y);
  o = col * edge;
}
`
