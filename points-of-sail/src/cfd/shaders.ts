/** GLSL for the lattice Boltzmann (D2Q9) wind tunnel. Grid x runs downwind, y across. */

export const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0.0, 1.0); }
`

/** The sail as a polyline (grid coordinates), and the distance to it. */
const SAIL = `
uniform vec2 uSail[17];
uniform int uSailN;
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - a - ab * t);
}
float sailDist(vec2 p) {
  float d = 1e9;
  for (int i = 0; i < 16; i++) {
    if (i + 1 >= uSailN) break;
    d = min(d, segDist(p, uSail[i], uSail[i + 1]));
  }
  return d;
}
`

/**
 * Solid cells (within a cell of the sail polyline), and for each fluid cell, how far along each
 * of its 8 links to a solid neighbour the sail's surface lies (0..1; 0 for no wall), from the
 * distance at either end. Worked out once a frame here, so the step itself has no loops over
 * the sail (some drivers unroll nested loops into a shader too big to compile in time).
 */
export const MASK = `#version 300 es
precision highp float;
${SAIL}
const vec2 D[8] = vec2[8](vec2(1,0), vec2(0,1), vec2(-1,0), vec2(0,-1), vec2(1,1), vec2(-1,1), vec2(-1,-1), vec2(1,-1));
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 q0;
layout(location = 2) out vec4 q1;
void main() {
  vec2 a = gl_FragCoord.xy;
  // One pass over the sail for the cell and its 8 neighbours (no nested loops).
  float da = 1e9;
  vec4 d0 = vec4(1e9), d1 = vec4(1e9);
  for (int s = 0; s < 16; s++) {
    if (s + 1 >= uSailN) break;
    vec2 u = uSail[s], v = uSail[s + 1];
    da = min(da, segDist(a, u, v));
    d0 = min(d0, vec4(segDist(a + D[0], u, v), segDist(a + D[1], u, v), segDist(a + D[2], u, v), segDist(a + D[3], u, v)));
    d1 = min(d1, vec4(segDist(a + D[4], u, v), segDist(a + D[5], u, v), segDist(a + D[6], u, v), segDist(a + D[7], u, v)));
  }
  bool solid = da < 1.0;
  float q[8];
  for (int i = 0; i < 8; i++) {
    float db = i < 4 ? d0[i] : d1[i - 4];
    q[i] = !solid && db < 1.0 ? clamp((da - 1.0) / max(da - db, 1e-4), 0.05, 1.0) : 0.0;
  }
  o = vec4(solid ? 1.0 : 0.0, 0.0, 0.0, 1.0);
  q0 = vec4(q[0], q[1], q[2], q[3]);
  q1 = vec4(q[4], q[5], q[6], q[7]);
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
uniform sampler2D uQ0;
uniform sampler2D uQ1;
uniform vec2 uU;
uniform float uOmega;
uniform float uStripe;
uniform vec2 uCentre;
// Far-field pull back to the free stream: from, to (cells from the centre) and strength.
uniform vec3 uFar;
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
    // Outflow edge: zero gradient (the air just leaves); other edges: the free stream.
    if (!inside(q)) f[i] = q.x >= uSize.x ? fget(ivec2(uSize.x - 2, clamp(q.y, 0, uSize.y - 1)), i) : feq(i, 1.0, uU);
    else if (texelFetch(uMask, q, 0).r > 0.5) {
      // Bounce-back off the sail, with the wall where it really is along the link (interpolated,
      // Bouzidi): the sail's surface moves smoothly as it turns, not a cell at a time, so the
      // flow doesn't jump about with how the sail happens to sit on the grid.
      int j = OPP[i];
      float qf = j < 5 ? texelFetch(uQ0, p, 0)[j - 1] : texelFetch(uQ1, p, 0)[j - 5];
      if (qf <= 0.0) qf = 0.5;
      float fo = fget(p, j);
      ivec2 pp = p + C[i];
      if (qf < 0.5) f[i] = inside(pp) && texelFetch(uMask, pp, 0).r < 0.5 ? 2.0 * qf * fo + (1.0 - 2.0 * qf) * fget(pp, j) : fo;
      else f[i] = fo / (2.0 * qf) + (2.0 * qf - 1.0) / (2.0 * qf) * fget(p, i);
    }
    else f[i] = fget(q, i);
  }
  float rho = 0.0; vec2 m = vec2(0.0);
  for (int i = 0; i < 9; i++) { rho += f[i]; m += f[i] * vec2(C[i]); }
  rho = max(rho, 1e-3);
  vec2 u = m / rho;
  float s = length(u);
  if (s > 0.3) u *= 0.3 / s;
  // Smagorinsky subgrid model: where the flow shears hard, the relaxation time grows locally
  // (eddy viscosity), so the base viscosity can be low (a higher Reynolds number) yet stable.
  float pxx = 0.0, pyy = 0.0, pxy = 0.0;
  for (int i = 0; i < 9; i++) {
    float ne = f[i] - feq(i, rho, u);
    vec2 c = vec2(C[i]);
    pxx += c.x * c.x * ne; pyy += c.y * c.y * ne; pxy += c.x * c.y * ne;
  }
  float q = sqrt(pxx * pxx + pyy * pyy + 2.0 * pxy * pxy);
  float tau0 = 1.0 / uOmega;
  const float CS = 0.14;
  float tau = 0.5 * (tau0 + sqrt(tau0 * tau0 + 18.0 * 1.41421356 * CS * CS * q / rho));
  float omega = 1.0 / tau;
  // Inflow edge: the free stream.
  bool inlet = p.x == 0;
  for (int i = 0; i < 9; i++) {
    if (inlet) f[i] = feq(i, 1.0, uU);
    else f[i] += (feq(i, rho, u) - f[i]) * omega;
  }
  // Sponge: near the outflow and side edges the air is eased back to the free stream, so eddies
  // leave the tunnel cleanly instead of reflecting back in and lingering after the sail recovers.
  vec2 g = vec2(p) / vec2(uSize);
  float sponge = max(smoothstep(0.8, 1.0, g.x), max(smoothstep(0.12, 0.0, g.y), smoothstep(0.88, 1.0, g.y)));
  // Well away from the sail (over ~110 cells), a gentle pull back to the free stream too, so old
  // eddies die out after the sail recovers rather than drifting round for ever.
  float far = smoothstep(uFar.x, uFar.y, distance(vec2(p), uCentre));
  float pull = max(sponge * 0.08, far * uFar.z);
  if (pull > 0.0) for (int i = 0; i < 9; i++) f[i] = mix(f[i], feq(i, 1.0, uU), pull);
  // Smoke: carried along with the air, released in stripes at the inflow edge.
  float dye = dyeAt(vec2(p) + 0.5 - u) * 0.9995;
  if (p.x < 2) dye = mod(float(p.y), uStripe) < 1.0 ? 1.0 : 0.0;
  o0 = vec4(f[0], f[1], f[2], f[3]);
  o1 = vec4(f[4], f[5], f[6], f[7]);
  o2 = vec4(f[8], dye, length(u), 0.0);
}
`

/** Draw: smoke in grey, swirl (vorticity) tinted red and blue-grey, faded at the edges. */
export const RENDER = `#version 300 es
precision highp float;
precision highp int;
${COMMON}
uniform sampler2D uMask;
uniform float uSpeed;
uniform vec3 uInk;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (texelFetch(uMask, p, 0).r > 0.5) { o = vec4(0.0); return; }
  float dye = texelFetch(t2, p, 0).g;
  vec2 r = velAt(p + ivec2(1, 0)), l = velAt(p - ivec2(1, 0));
  vec2 u = velAt(p + ivec2(0, 1)), d = velAt(p - ivec2(0, 1));
  float curl = ((r.y - l.y) - (u.x - d.x)) / max(uSpeed, 1e-3);
  // Only strong swirl is tinted (eddies, a separated wake): the thin shear of an attached
  // boundary layer stays untinted, so attached flow doesn't look like eddies.
  float w = clamp((abs(curl) - 0.45) * 2.0, 0.0, 1.0) * 0.55;
  vec3 swirl = curl > 0.0 ? vec3(0.545, 0.102, 0.102) : vec3(0.18, 0.24, 0.32);
  float smoke = clamp(dye * 1.3, 0.0, 1.0) * 0.6;
  vec2 g = vec2(p) / vec2(uSize);
  float edge = smoothstep(0.0, 0.08, g.x) * smoothstep(1.0, 0.85, g.x) * smoothstep(0.0, 0.1, g.y) * smoothstep(1.0, 0.9, g.y);
  vec3 ink = uInk;
  float a = 1.0 - (1.0 - w) * (1.0 - smoke);
  vec3 col = (swirl * w * (1.0 - smoke) + ink * smoke) / max(a, 1e-3);
  a *= edge;
  o = vec4(col * a, a);
}
`
