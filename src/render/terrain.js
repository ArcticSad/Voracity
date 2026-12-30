// Ground mesh + ground shader: biome soil, rock cliffs, pools, ore, creep, decals and fog of war.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getNoiseTextures, vnoise } from './noiseTex.js';
import { getBiome } from './engine.js';
import { Decals } from './decals.js';
import { getAnatomyTextures } from './anatomyTex.js';

const strainMods = import.meta.glob('../config/strains.js', { eager: true });
const STRAINS = Object.values(strainMods)[0]?.STRAINS || {};

// ------------------------------------------------------------------ fog of war (shared)
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1);
blank.needsUpdate = true;
export function createFogUniforms() {
  return { uFowTex: { value: blank }, uFowSize: { value: new THREE.Vector2(1, 1) } };
}
export const sharedFogUniforms = createFogUniforms();
export const FOG_GLSL = `
uniform sampler2D uFowTex; uniform vec2 uFowSize;
float fowN(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1, 0), vec2(127.1, 311.7)), dot(i + vec2(0, 1), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
vec3 applyFow(vec3 c, vec2 p){
  // a ragged, smoky boundary and a mottled murk beyond it
  float a = fowN(p * 0.45), b = fowN(p * 1.3 + 17.0);
  vec2 f = texture2D(uFowTex, (p + (vec2(a, b) - 0.5) * 1.6) / uFowSize).rg;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 dim = mix(c, vec3(lum) * vec3(0.93, 0.97, 1.06), 0.62) * 0.34;
  vec3 dark = vec3(0.0085, 0.0058, 0.0042) * (0.45 + 1.1 * fowN(p * 0.17 + 5.0) * (0.7 + 0.6 * a)) + c * 0.016;
  return mix(mix(dark, dim, f.g), c, f.r);
}`;

/** Make any built-in material (instanced or not) darken under the fog of war. */
export function applyFogOfWar(material, fog = sharedFogUniforms) {
  const prev = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    Object.assign(shader.uniforms, fog);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFowP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 fw = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  fw = instanceMatrix * fw;
#endif
  vFowP = (modelMatrix * fw).xz; }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vFowP;\n${FOG_GLSL}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = applyFow(gl_FragColor.rgb, vFowP);');
  };
  material.customProgramCacheKey = () => `${prevKey()}|fow`;
  material.needsUpdate = true;
  return material;
}

// ------------------------------------------------------------------ helpers
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x, y, s = 0) => vnoise(x, y, 4096, s);
const fbm2 = (x, y, s) => (noise(x, y, s) * 0.57 + noise(x * 2.1, y * 2.1, s + 1) * 0.29 + noise(x * 4.3, y * 4.3, s + 2) * 0.14);

function bilinear(a, W, H, x, y) {
  const gx = clamp(x - 0.5, 0, W - 1), gy = clamp(y - 0.5, 0, H - 1);
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(x0 + 1, W - 1), y1 = Math.min(y0 + 1, H - 1);
  const fx = gx - x0, fy = gy - y0;
  return (a[y0 * W + x0] * (1 - fx) + a[y0 * W + x1] * fx) * (1 - fy) + (a[y1 * W + x0] * (1 - fx) + a[y1 * W + x1] * fx) * fy;
}
function boxBlur(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), n = 2 * r + 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += src[y * W + clamp(x + k, 0, W - 1)];
    tmp[y * W + x] = s / n;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[clamp(y + k, 0, H - 1) * W + x];
    out[y * W + x] = s / n;
  }
  return out;
}
function axis(size, margin) {
  const a = [];
  for (let v = -margin; v < 0; v += 1) a.push(v);
  for (let i = 0; i <= size * 3; i++) a.push(i / 3);
  for (let v = 1; v <= margin; v += 1) a.push(size + v);
  return a;
}
function dataTex(data, W, H) {
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ geometry
function buildGround(map, W, H) {
  const rock = new Float32Array(W * H), pool = new Float32Array(W * H);
  const floor = Float32Array.from(map.height), crest = new Float32Array(W * H);
  const known = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    rock[i] = map.tile[i] === 1 ? 1 : 0;
    pool[i] = map.tile[i] === 2 ? 1 : 0;
    known[i] = map.tile[i] === 0 ? 1 : 0;
    crest[i] = rock[i] ? map.height[i] : 0;
  }
  // open-ground height under rocks and pools, and rock height bled outwards
  for (let pass = 0; pass < 10; pass++) {
    const fill = [];
    for (let i = 0; i < W * H; i++) {
      if (known[i]) continue;
      let s = 0, n = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (known[j]) { s += floor[j]; n++; }
      if (n) fill.push([i, s / n]);
    }
    for (const [i, h] of fill) { floor[i] = h; known[i] = 1; }
  }
  for (let i = 0; i < W * H; i++) if (!known[i]) floor[i] = 0.2;
  for (let pass = 0; pass < 3; pass++) {
    const prev = Float32Array.from(crest);
    for (let i = 0; i < W * H; i++) if (!prev[i]) crest[i] = Math.max(prev[i - 1] || 0, prev[i + 1] || 0, prev[i - W] || 0, prev[i + W] || 0);
  }
  const floorSoft = boxBlur(floor, W, H, 1);
  const deep = boxBlur(rock, W, H, 2);
  const xs = axis(W, 28), ys = axis(H, 28), nx = xs.length, ny = ys.length;
  const pos = new Float32Array(nx * ny * 3), data = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = ys[j], k = j * nx + i;
    const wx = x + (fbm2(x * 0.9, z * 0.9, 3) - 0.5) * 1.1, wz = z + (fbm2(x * 0.9, z * 0.9, 9) - 0.5) * 1.1;
    const out = Math.max(0, -wx, wx - W, -wz, wz - H);
    const rm = Math.max(bilinear(rock, W, H, wx, wz), sstep(0, 2.5, out - fbm2(x * 0.18, z * 0.18, 21) * 3));
    const cliff = sstep(0.3, 0.74, rm);
    const pm = bilinear(pool, W, H, wx, wz);
    const base = bilinear(floorSoft, W, H, x, z);
    let h = base + (fbm2(x * 0.55, z * 0.55, 31) - 0.5) * 0.14 + (fbm2(x * 0.11, z * 0.11, 41) - 0.5) * 0.45;
    if (cliff > 0.001) {
      const massif = bilinear(deep, W, H, wx, wz);
      const authored = bilinear(crest, W, H, wx, wz);
      let top = clamp(authored - base, 0.9, 2.4) * 0.8
        + massif * 0.7 + fbm2(x * 0.45, z * 0.45, 51) * 1.2 + sstep(0, 12, out) * 1.6;
      top *= 0.62 + sstep(0.25, 0.75, fbm2(x * 0.12, z * 0.12, 55)) * 0.95;
      top += sstep(0.66, 0.86, fbm2(x * 0.33, z * 0.33, 57)) * 1.3 * massif;
      top += (1 - Math.abs(fbm2(x * 1.3, z * 1.3, 61) * 2 - 1)) * 0.45;
      const raw = top * cliff;
      const step = 0.48, q = raw / step + fbm2(x * 0.7, z * 0.7, 71) * 0.8;
      const terr = (Math.floor(q) + sstep(0.55, 1.0, q - Math.floor(q))) * step;
      h += raw + (terr - raw) * 0.6;
    }
    const pw = sstep(0.28, 0.72, pm);
    h -= pw * 0.34;
    pos.set([x, h, z], k * 3);
    data[k * 3] = cliff;
    data[k * 3 + 1] = pm;
  }
  // cavity: compare with neighbourhood mean (darkens cliff feet, brightens crests)
  const hs = new Float32Array(nx * ny);
  for (let k = 0; k < nx * ny; k++) hs[k] = pos[k * 3 + 1];
  const blur = boxBlur(hs, nx, ny, 3);
  for (let k = 0; k < nx * ny; k++) data[k * 3 + 2] = clamp(1 + (hs[k] - blur[k]) * (blur[k] > hs[k] ? 0.75 : 0.25), 0.45, 1.15);

  // regular grid inside the map, for height queries
  const i0 = 28, j0 = 28, gw = W * 3 + 1, gh = H * 3 + 1;
  const grid = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) grid[j * gw + i] = hs[(j + j0) * nx + i + i0];
  const heightAt = (x, y) => {
    const gx = clamp(x * 3, 0, gw - 1.001), gy = clamp(y * 3, 0, gh - 1.001);
    const a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, k = b * gw + a;
    return (grid[k] * (1 - fx) + grid[k + 1] * fx) * (1 - fy) + (grid[k + gw] * (1 - fx) + grid[k + gw + 1] * fx) * fy;
  };

  // push cliff faces in and out per stratum so they read as eroded rock
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (data[k * 3] < 0.01) continue;
    const gx = (hs[k + 1] - hs[k - 1]) / (xs[i + 1] - xs[i - 1]), gz = (hs[k + nx] - hs[k - nx]) / (ys[j + 1] - ys[j - 1]);
    const g = Math.hypot(gx, gz);
    if (g < 0.5) continue;
    const y = hs[k];
    const n = (noise(xs[i] * 2.2 + y * 0.6, ys[j] * 2.2, 81) - 0.5) * 0.3 + (noise(y * 4.5, (xs[i] + ys[j]) * 0.3, 83) - 0.5) * 0.35;
    const amt = n * sstep(0.5, 1.5, g);
    pos[k * 3] -= (gx / g) * amt;
    pos[k * 3 + 2] -= (gz / g) * amt;
  }
  const index = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let t = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    // split along the diagonal with the smaller height difference
    if (Math.abs(hs[a] - hs[d]) < Math.abs(hs[b] - hs[c])) index.set([a, c, d, a, d, b], t);
    else index.set([a, c, b, b, c, d], t);
    t += 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aData', new THREE.BufferAttribute(data, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  return { geo, heightAt };
}

// ------------------------------------------------------------------ ground shader
const GROUND_PARS = `
uniform sampler2D uDetail, uNormals, uFlesh, uOre, uCreep, uDecals, uLobes, uMarks;
uniform vec3 uSky, uC1, uC2, uC3, uRockCol, uLiquid, uPal[15];
uniform float uGloss[3]; uniform vec3 uGen[3];
uniform vec4 uBlast;
uniform vec2 uSize; uniform float uTime, uRipple, uCrack, uWet, uTrack, uSalt, uBasalt, uMoss, uIron;
uniform vec3 uHaze;
varying vec3 vWPos; varying vec3 vWNrm; varying vec3 vData;
float gRough; vec3 gNormalW; vec3 gEmit; float gSpecCap;
vec2 rot2(vec2 p){ return vec2(0.8*p.x - 0.6*p.y, 0.6*p.x + 0.8*p.y); }
vec2 unrot2(vec2 p){ return vec2(0.8*p.x + 0.6*p.y, -0.6*p.x + 0.8*p.y); }
`;
const GROUND_MAIN = `
{
  vec2 P = vWPos.xz;
  gSpecCap = 0.22;
  vec3 N = normalize(vWNrm);
  vec4 d1 = texture2D(uDetail, P / 11.0);
  vec4 d2 = texture2D(uDetail, rot2(P) / 3.7 + 0.21);
  vec4 mac = texture2D(uDetail, P / 71.0 + 0.13);
  vec4 mac2 = texture2D(uDetail, rot2(P) / 27.0 + 0.57);
  vec4 n1 = texture2D(uNormals, P / 11.0);
  vec4 n2 = texture2D(uNormals, rot2(P) / 3.7 + 0.21);
  float rk = max(smoothstep(0.16, 0.42, 1.0 - N.y), smoothstep(0.55, 0.95, vData.x) * 0.8);
  float flatG = 1.0 - rk;

  // ---- soil: broad calm colour fields
  vec3 col = mix(uC1, uC2, smoothstep(0.42, 0.62, mac.r + (mac2.r - 0.5) * 0.6));
  col = mix(col, uC3, smoothstep(0.52, 0.70, mac2.r + (d1.r - 0.5) * 0.25) * 0.75);
  col *= 0.9 + 0.2 * d1.r;
  col *= 0.95 + 0.1 * d2.r;
  float stony = smoothstep(0.5, 0.68, mac2.r * 0.55 + d1.r * 0.45 + rk * 0.3);
  float peb = d2.b * mix(0.12, 1.0, stony);
  col = mix(col, mix(uRockCol, uC2, 0.4) * (0.6 + 0.9 * d1.r), peb * 0.8);
  gRough = 0.94 - peb * 0.15;
  vec2 bump = (n1.rg * 2.0 - 1.0) * 0.2 + unrot2(n2.rg * 2.0 - 1.0) * (0.14 + 0.35 * stony);

  // dust: pale smooth sheets
  float dust = smoothstep(0.54, 0.7, texture2D(uDetail, rot2(P) / 43.0 + 0.8).r + (d1.r - 0.5) * 0.3);
  col = mix(col, uC2 * 1.14 + vec3(0.02), dust * 0.6 * flatG);
  bump *= 1.0 - dust * 0.7;

  // hardpan cracks, only in patches
  float hard = smoothstep(0.55, 0.66, mac2.r * 0.5 + mac.r * 0.5 + (d1.r - 0.5) * 0.2) * (1.0 - dust) * flatG;
  float cr = max(d1.g, d1.a * 0.7) * uCrack * hard;
  col *= 1.0 - cr * 0.32;
  col = mix(col, col * 0.93 + 0.012, hard * uCrack);

  // ---- sparse rusty iron seeps in marsh mud
  if (uIron > 0.0) {
    float st = smoothstep(0.64, 0.76, texture2D(uDetail, P / 31.0 + 0.71).r + (d1.r - 0.5) * 0.45 + (d2.r - 0.5) * 0.15) * flatG * uIron;
    col = mix(col, vec3(0.17, 0.045, 0.018) * (0.6 + 0.8 * d2.r), st * 0.65);
  }

  // ---- wind ripples in drifts, each drift with its own direction
  if (uRipple > 0.0) {
    float zone = mac.r + (mac2.r - 0.5) * 0.35;
    float drift = smoothstep(0.47, 0.60, mac2.r + (d1.r - 0.5) * 0.3) * (1.0 - hard) * flatG * (1.0 - peb) * uRipple;
    float wA = 1.0 - smoothstep(0.43, 0.49, zone), wC = smoothstep(0.55, 0.61, zone), wB = 1.0 - wA - wC;
    float warp = (d1.r - 0.5) * 7.0 + (mac2.r - 0.5) * 14.0;
    vec3 ph = vec3(dot(P, vec2(0.95, 0.31)), dot(P, vec2(0.62, 0.78)), dot(P, vec2(0.99, -0.14))) * vec3(8.5, 7.4, 9.6) + warp;
    vec3 sl = cos(ph) + 0.5 * cos(ph * 2.0 + 0.6);
    float aa = clamp(1.6 - fwidth(ph.x) * 0.9, 0.0, 1.0) * drift;
    bump += (vec2(0.95, 0.31) * sl.x * wA + vec2(0.62, 0.78) * sl.y * wB + vec2(0.99, -0.14) * sl.z * wC) * 0.26 * aa;
    col *= 1.0 + dot(sin(ph), vec3(wA, wB, wC)) * 0.07 * aa;
    col = mix(col, col * 1.07, drift);
  }

  // ---- faint double track lines wandering across the flats
  if (flatG > 0.5) {
    vec2 tu = P / 83.0 + 0.37;
    float f0 = texture2D(uDetail, tu).r;
    vec2 gr = vec2(texture2D(uDetail, tu + vec2(0.006, 0.0)).r - f0, texture2D(uDetail, tu + vec2(0.0, 0.006)).r - f0) / (0.006 * 83.0);
    float dist = abs(f0 - 0.5) / max(length(gr), 0.004);
    float tr = smoothstep(0.11, 0.03, abs(dist - 0.32)) * smoothstep(0.42, 0.56, mac2.r) * (0.7 + 0.3 * d2.r);
    col *= 1.0 - tr * 0.26 * uTrack;
    bump *= 1.0 - tr * 0.6;
  }

  // ---- salt crust polygons
  if (uSalt > 0.0) {
    vec4 pa = texture2D(uDetail, P / 13.0 + (d1.r - 0.5) * 0.03);
    float zone = smoothstep(0.40, 0.55, mac2.r + (mac.r - 0.5) * 0.4) * flatG * uSalt;
    col = mix(col, uC2 * 1.12 + 0.03, zone * 0.55);
    col = mix(col, vec3(0.8, 0.77, 0.7), pa.a * zone * 0.8);
    col *= 1.0 - (smoothstep(0.08, 0.45, pa.a) - smoothstep(0.55, 0.95, pa.a)) * zone * 0.24;
    col *= 1.0 - smoothstep(0.75, 1.0, pa.a) * zone * 0.2 * d2.r;
    bump *= 1.0 - zone * 0.6;
  }
  // ---- cracked basalt shelves in ash
  if (uBasalt > 0.0) {
    float zone = smoothstep(0.49, 0.55, mac2.r + (d1.r - 0.5) * 0.3) * flatG * uBasalt;
    vec4 pa = texture2D(uDetail, P / 17.0 + (mac2.r - 0.5) * 0.05);
    col = mix(col, uRockCol * (0.75 + 0.6 * d2.r), zone);
    col *= 1.0 - max(pa.a, d1.g * 0.6) * zone * 0.65;
    gRough = mix(gRough, 0.66, zone);
    bump += (n2.ba * 2.0 - 1.0) * zone * 0.25;
    col = mix(col, col + 0.035, (1.0 - zone) * smoothstep(0.5, 0.8, d2.r) * uBasalt);
  }
  // ---- moss loam and leaf litter
  if (uMoss > 0.0) {
    float m = smoothstep(0.46, 0.58, mac2.r + (d1.r - 0.5) * 0.55 + (d2.r - 0.5) * 0.3) * flatG * uMoss;
    vec4 fm = texture2D(uFlesh, P / 2.6);
    col = mix(col, mix(vec3(0.062, 0.105, 0.022), vec3(0.19, 0.23, 0.052), fm.g * d2.r * 1.5), m * 0.9);
    bump = mix(bump, (fm.ba * 2.0 - 1.0) * 0.28, m);
    float lit = smoothstep(0.62, 0.85, texture2D(uFlesh, rot2(P) / 4.4 + 0.3).r) * smoothstep(0.45, 0.6, d1.r) * flatG * uMoss;
    col = mix(col, vec3(0.3, 0.17, 0.055) * (0.6 + d2.r), lit * 0.7);
  }
  // ---- rock: triplanar fracture normals and strata
  float wx = abs(N.x), wz = abs(N.z), wy = max(N.y, 0.0);
  wx *= wx; wz *= wz; wy *= wy;
  float ws = wx + wy + wz + 1e-4;
  vec3 rn = vec3(0.0);
  if (rk > 0.001) {
    vec2 tx = texture2D(uNormals, vec2(P.y, vWPos.y) / 3.4).ba * 2.0 - 1.0;
    vec2 tz = texture2D(uNormals, vec2(P.x, vWPos.y) / 3.4 + 0.4).ba * 2.0 - 1.0;
    vec2 ty = texture2D(uNormals, P / 4.6).ba * 2.0 - 1.0;
    rn = (vec3(0.0, tx.y, tx.x) * wx + vec3(tz.x, tz.y, 0.0) * wz + vec3(ty.x, 0.0, ty.y) * wy) / ws;
    float warp = (d1.r - 0.5) * 0.5 + (mac2.r - 0.5) * 0.9;
    float s1 = texture2D(uDetail, vec2(vWPos.y * 0.21 + warp * 0.12, (P.x + P.y) * 0.035)).r;
    float s2 = texture2D(uDetail, vec2(vWPos.y * 0.73 + warp * 0.1, (P.x - P.y) * 0.06 + 0.3)).r;
    float fr = texture2D(uDetail, mix(vec2(P.x + P.y, vWPos.y * 1.6), P, wy / ws) / 5.0).g * 0.8;
    vec3 rc = uRockCol * (0.35 + 1.15 * s1) * (0.6 + 0.85 * s2) * (0.7 + 0.6 * d2.r);
    rc = mix(rc, uC2 * 0.75, smoothstep(0.52, 0.66, s2) * 0.45);
    rc = mix(rc, uC2 * 0.8, smoothstep(0.72, 0.95, N.y) * smoothstep(0.4, 0.62, mac2.r) * 0.45);
    rc *= 1.0 - fr * 0.55;
    // close-range grain: pitted facets and hairline fractures on all three planes
    vec4 gx = texture2D(uDetail, vec2(P.y, vWPos.y) / 1.9), gz = texture2D(uDetail, vec2(P.x, vWPos.y) / 1.9 + 0.37), gy = texture2D(uDetail, P / 1.9 + 0.11);
    vec4 gr = (gx * wx + gz * wz + gy * wy) / ws;
    rc *= (0.72 + 0.56 * gr.r) * (1.0 - gr.a * 0.3) * (1.0 - gr.b * 0.22);
    vec2 fx = texture2D(uNormals, vec2(P.y, vWPos.y) / 1.15).ba * 2.0 - 1.0;
    vec2 fz = texture2D(uNormals, vec2(P.x, vWPos.y) / 1.15 + 0.6).ba * 2.0 - 1.0;
    vec2 fy = texture2D(uNormals, rot2(P) / 1.3).ba * 2.0 - 1.0;
    rn += (vec3(0.0, fx.y, fx.x) * wx + vec3(fz.x, fz.y, 0.0) * wz + vec3(fy.x, 0.0, fy.y) * wy) / ws * 0.6;
    rc = mix(rc, col * 0.9, smoothstep(0.78, 0.97, N.y) * smoothstep(0.45, 0.62, mac2.r + d1.r - 0.5));
    col = mix(col, rc, rk);
    gRough = mix(gRough, 0.82, rk);
    bump *= 1.0 - rk * 0.6;
  }
  col *= mix(1.0, vData.z, 0.9);
  float emitAmt = 0.0; gEmit = vec3(0.0);

  // ---- ore deposits
  vec2 ow = (vec2(d2.r, mac2.r) - 0.5) * 1.1 + (d1.rr - 0.5) * vec2(0.5, -0.5);
  vec4 ore = texture2D(uOre, (P + ow) / uSize);
  if (dot(ore, vec4(1.0)) > 0.02) {
    vec4 fl = texture2D(uFlesh, P / 3.1);
    float a = smoothstep(0.18, 0.62, ore.r + (d2.r - 0.5) * 0.55);
    if (a > 0.0) {
      vec3 c = mix(vec3(0.13, 0.004, 0.003), vec3(0.4, 0.022, 0.012), smoothstep(0.35, 0.65, d2.r + fl.g * 0.3 - 0.15));
      c = mix(c, vec3(0.5, 0.075, 0.045), fl.r * 0.55);
      float fat = smoothstep(0.82, 0.96, fl.g) * smoothstep(0.46, 0.6, texture2D(uDetail, P / 2.3).r);
      c = mix(c, vec3(0.85, 0.66, 0.42), fat);
      col = mix(col, c, a * 0.95); gRough = mix(gRough, 0.3, a);
      bump = mix(bump, (fl.ba * 2.0 - 1.0) * 0.6, a);
    }
    a = smoothstep(0.18, 0.62, ore.g + (d1.r - 0.5) * 0.6);
    if (a > 0.0) {
      vec3 c = mix(vec3(0.42, 0.37, 0.27), vec3(0.78, 0.73, 0.58), smoothstep(0.35, 0.65, d2.r)) * (0.75 + 0.5 * d2.a);
      c *= (1.0 - d2.g * 0.45) * 0.82;
      col = mix(col, c, a * 0.85); gRough = mix(gRough, 0.55, a);
    }
    a = smoothstep(0.12, 0.6, ore.b + (d1.r - 0.5) * 0.5);
    if (a > 0.0) {
      float seep = smoothstep(0.62, 0.74, texture2D(uDetail, P / 4.3 + 0.7).r + ore.b * 0.16);
      seep = max(seep, smoothstep(0.35, 0.8, fl.r) * smoothstep(0.35, 0.8, ore.b + d2.r - 0.5));
      col = mix(col, vec3(0.07, 0.032, 0.006), a * 0.85);
      col = mix(col, mix(vec3(0.2, 0.072, 0.003), vec3(0.6, 0.27, 0.01), fl.g), seep * a);
      gRough = mix(gRough, mix(0.3, 0.07, seep), a);
      bump = mix(bump, (fl.ba * 2.0 - 1.0) * 0.12, a);
      gEmit += vec3(0.09, 0.038, 0.0) * seep * a * (0.7 + 0.3 * sin(uTime * 1.3 + mac2.r * 30.0));
    }
    a = smoothstep(0.16, 0.6, ore.a + (d2.r - 0.5) * 0.6);
    if (a > 0.0) {
      vec3 c = mix(vec3(0.2, 0.13, 0.008), vec3(0.54, 0.47, 0.03), smoothstep(0.34, 0.66, d2.r + d1.r - 0.5));
      c *= (1.0 - fl.r * 0.62) * (1.0 - d2.g * 0.6);
      a *= smoothstep(0.2, 0.55, d1.r + ore.a * 0.45);
      col = mix(col, c, a * 0.92); gRough = mix(gRough, 0.7, a);
      bump += unrot2(n2.rg * 2.0 - 1.0) * a * 0.6;
    }
  }

  // ---- pools
  float pm = vData.y + (d1.r - 0.5) * 0.5 + (d2.r - 0.5) * 0.18;
  float shore = smoothstep(0.12, 0.45, pm);
  // standing puddles in wet ground
  float pud = uWet * flatG * smoothstep(0.565, 0.6, texture2D(uDetail, P / 19.0 + 0.4).r + (d1.r - 0.5) * 0.16 + (mac2.r - 0.5) * 0.2);
  col *= 1.0 - 0.3 * uWet * flatG * smoothstep(0.52, 0.6, texture2D(uDetail, P / 19.0 + 0.4).r + (mac2.r - 0.5) * 0.2);
  if (shore > 0.0 || pud > 0.001) {
    float liq = max(smoothstep(0.47, 0.54, pm), pud);
    col *= 1.0 - shore * 0.3;
    gRough = mix(gRough, 0.3, max(shore, pud));
    float depth = max(smoothstep(0.52, 0.92, pm), pud * 0.45);
    vec3 water = mix(mix(col * 0.55, uLiquid * 2.2, 0.55), uLiquid * 0.7, depth);
    float silt = texture2D(uDetail, P / 7.0 + uTime * vec2(0.003, -0.002)).r;
    water *= 0.72 + 0.56 * smoothstep(0.3, 0.7, silt + (mac2.r - 0.5) * 0.4);
    water = mix(water, uC2 * 0.55, (1.0 - depth) * smoothstep(0.45, 0.68, d1.r) * 0.45);
    col = mix(col, water, liq);
    gRough = mix(gRough, 0.12, liq);
    vec2 w1 = texture2D(uNormals, P / 6.0 + uTime * vec2(0.012, 0.007)).rg * 2.0 - 1.0;
    vec2 w2 = texture2D(uNormals, P / 3.3 - uTime * vec2(0.009, 0.014)).rg * 2.0 - 1.0;
    bump = mix(bump, (w1 + w2) * 0.16, liq);
    rk *= 1.0 - liq;
    // sky reflection, painted in because a top-down view gets little fresnel
    vec2 ru = P / 9.0 + bump * 0.9 + uTime * vec2(0.004, 0.0);
    float streak = smoothstep(0.42, 0.68, texture2D(uDetail, ru * vec2(0.6, 1.3)).r);
    gEmit += liq * uSky * (0.035 + 0.17 * streak) * (0.45 + 0.55 * depth);
    float spark = smoothstep(0.62, 0.8, texture2D(uDetail, P / 2.3 + bump * 1.6 + uTime * vec2(0.02, 0.013)).r * texture2D(uDetail, P / 3.1 - uTime * vec2(0.015, 0.01)).r * 2.0);
    gEmit += liq * spark * (0.25 + 0.75 * streak) * vec3(0.42, 0.34, 0.22);
    float foam = smoothstep(0.47, 0.52, pm) * (1.0 - smoothstep(0.52, 0.6, pm));
    col = mix(col, uC2 * 0.8, foam * smoothstep(0.45, 0.65, d2.r) * 0.7);
  }

  // ---- creep: a living hide with large anatomy, one sick colour per mind
  vec4 f1 = texture2D(uFlesh, P / 13.0 + (vec2(mac2.r, d1.r) - 0.5) * 0.3 + (vec2(d2.r, mac.r) - 0.5) * 0.04);
  vec3 cw = texture2D(uCreep, (P + (vec2(d1.r, d2.r) - 0.5) * 1.5) / uSize).rgb;
  float amt = max(cw.r, max(cw.g, cw.b));
  if (amt > 0.01) {
    float e = amt + (d2.r - 0.5) * 0.3 + (f1.r - 0.3) * 0.22;
    float ew = clamp(fwidth(e), 0.07, 0.3);
    float body = smoothstep(0.44 - ew, 0.44 + ew, e);
    float fringe = smoothstep(0.08, 0.40, e) * (1.0 - body);
    int ti = cw.r >= cw.g ? (cw.r >= cw.b ? 0 : 2) : (cw.g >= cw.b ? 1 : 2);
    vec3 tw = cw * cw; tw *= tw; tw /= max(tw.x + tw.y + tw.z, 1e-6);
    vec3 hide = uPal[0] * tw.x + uPal[5] * tw.y + uPal[10] * tw.z, under = uPal[1] * tw.x + uPal[6] * tw.y + uPal[11] * tw.z;
    vec3 lig = uPal[2] * tw.x + uPal[7] * tw.y + uPal[12] * tw.z, pusC = uPal[3] * tw.x + uPal[8] * tw.y + uPal[13] * tw.z;
    vec3 rim = uPal[4] * tw.x + uPal[9] * tw.y + uPal[14] * tw.z;
    float gloss = dot(vec3(uGloss[0], uGloss[1], uGloss[2]), tw);
    float pulse = 0.5 + 0.5 * sin(uTime * 1.5 - f1.g * 2.0 + mac2.r * 24.0);
    vec4 f3 = texture2D(uFlesh, unrot2(P) / 6.1 + 0.41);
    // broad swellings of hide, bruised in places
    vec3 meat = mix(hide, under, smoothstep(0.4, 0.62, texture2D(uDetail, P / 12.0 + 0.27).r + (f3.g - 0.5) * 0.12));
    meat *= 0.82 + 0.36 * d1.r;
    // raised ligaments: a coarse trunk network and finer branches, each with a dark trough beside it
    // ligaments swell and die away instead of closing into tiles
    float swell = smoothstep(0.36, 0.6, texture2D(uDetail, rot2(P) / 10.0 + 0.44).r);
    float trunk = smoothstep(0.35, 0.85, f1.r) * (0.12 + 0.88 * swell);
    float branch = smoothstep(0.55, 0.95, f3.r) * smoothstep(0.42, 0.58, mac2.r + d1.r - 0.5);
    float trough = smoothstep(0.05, 0.3, f1.r) * (1.0 - trunk) * swell;
    // slack folds across the open hide
    float ph = dot(P, vec2(2.3, 1.5)) + texture2D(uDetail, P / 16.0).r * 30.0 + d1.r * 4.0;
    float foldW = (1.0 - swell) * clamp(1.5 - fwidth(ph), 0.0, 1.0);
    meat *= 1.0 - smoothstep(0.2, 1.0, -sin(ph)) * foldW * 0.45;
    meat *= 1.0 - trough * 0.55;
    float vein = max(trunk, branch * 0.7);
    meat = mix(meat, lig * (0.75 + 0.35 * d2.r + 0.15 * pulse), vein * 0.85);
    // close-range anatomy: fat lobules, blisters and scar tissue in separate territories
    vec4 lb = texture2D(uLobes, P / 4.6 + (d1.rr - 0.5) * 0.03);
    vec4 mk = texture2D(uMarks, rot2(P) / 5.3 + (d1.r - 0.5) * 0.02);
    float open_ = body * (1.0 - vein * 0.8);
    float fatZ = smoothstep(0.56, 0.62, texture2D(uDetail, P / 15.0 + 0.63).r + (d2.r - 0.5) * 0.12) * open_;
    float scarZ = smoothstep(0.55, 0.60, texture2D(uDetail, rot2(P) / 17.0 + 0.19).r + (d1.r - 0.5) * 0.2) * open_ * (1.0 - fatZ);
    float blZ = smoothstep(0.46, 0.54, texture2D(uDetail, P / 9.0 + 0.83).r) * open_ * (1.0 - scarZ);
    // leathery grain everywhere
    meat *= 0.78 + 0.22 * smoothstep(0.0, 0.6, lb.b) + (lb.a - 0.5) * 0.12;
    vec3 fatC = mix(lig, pusC, 0.3) * (0.55 + 0.7 * lb.a);
    meat = mix(meat, mix(mix(meat, under, 0.5) * 0.7, fatC, smoothstep(0.1, 0.65, lb.b)), fatZ);
    meat = mix(meat, mix(lig, rim, 0.6) * (0.45 + 0.75 * mk.b), scarZ * 0.8);
    float blD = smoothstep(0.42, 0.58, mk.a) * blZ;
    float blR = smoothstep(0.08, 0.22, mk.a) * (1.0 - smoothstep(0.34, 0.5, mk.a)) * blZ;
    meat *= 1.0 - blR * 0.6;
    meat = mix(meat, mix(under, pusC, smoothstep(0.7, 1.0, mk.a)) * 0.9, blD);
    vec2 anN = (lb.rg * 2.0 - 1.0) * (0.28 + 0.75 * fatZ) * (1.0 - blD) * (1.0 - scarZ * 0.8)
             + unrot2(mk.rg * 2.0 - 1.0) * max(scarZ * 0.7, max(blD, blR));
    float anGloss = max(blD, fatZ * smoothstep(0.5, 0.9, lb.b));
    // torn membrane at the edge: a thin pale skirt full of holes
    float lip = body * (1.0 - smoothstep(0.52, 0.85, e));
    float torn = smoothstep(0.38, 0.55, texture2D(uDetail, P / 2.9 + 0.5).r);
    meat = mix(meat, mix(under * 0.4, mix(meat, rim, 0.45), torn), lip);
    float tendril = fringe * smoothstep(0.45, 0.8, f3.r + f1.r * 0.5);
    col *= 1.0 - 0.55 * smoothstep(0.08, 0.4, e) * (1.0 - body);
    col = mix(col, lig * 0.5, tendril * 0.9);
    meat *= 0.7 + 0.3 * smoothstep(0.48, 0.75, e);
    // on rock the hide thins out into hanging tendons
    float onRock = smoothstep(0.1, 0.5, rk);
    if (onRock > 0.0) {
      float rope = texture2D(uFlesh, vec2((P.x - P.y) / 4.5 + (d1.r - 0.5) * 0.12, vWPos.y / 17.0 + (P.x + P.y) / 90.0)).r;
      float ten = smoothstep(0.5, 0.85, rope);
      vec4 fib = texture2D(uMarks, vec2(vWPos.y / 2.6, (P.x - P.y) / 3.1));
      meat = mix(meat, mix(col * 0.75, lig * (0.45 + 0.55 * fib.b + 0.4 * smoothstep(0.8, 1.0, rope)), ten), onRock);
      anN = mix(anN, (fib.rg * 2.0 - 1.0) * 0.5 * ten, onRock);
      anGloss *= 1.0 - onRock;
    }
    col = mix(col, meat, body);
    float cov = clamp(body + tendril * 0.8, 0.0, 1.0) * (1.0 - onRock * 0.5);
    float slime = smoothstep(0.42, 0.62, texture2D(uDetail, rot2(P) / 8.0 + 0.2).r);
    float far = smoothstep(24.0, 60.0, distance(cameraPosition, vWPos));
    float wetR = max(0.4, mix(gloss + 0.4, gloss + 0.2, slime)) + trough * 0.2;
    gRough = mix(gRough, mix(mix(wetR, 0.34, anGloss), 0.76, far), cov);
    gSpecCap = mix(gSpecCap, mix(0.06, 0.14, anGloss), cov);
    vec2 fb = (f1.ba * 2.0 - 1.0) * 1.25 + (f3.ba * 2.0 - 1.0) * 0.35;
    bump = mix(bump, (fb * (0.3 + 0.55 * swell) + vec2(0.83, 0.55) * cos(ph) * foldW * 0.4) * (1.0 - far * 0.4), body * (1.0 - onRock));
    bump += anN * body * (1.0 - far * 0.35);
    gEmit += lig * (vein * pulse * 0.035 + lip * torn * 0.06) * body;
    // the genome runs under the hide: long luminous double strands with their rungs, surfacing here and there
    {
      vec3 gen = uGen[0] * tw.x + uGen[1] * tw.y + uGen[2] * tw.z;
      vec2 q = rot2(P);
      q.y += sin(q.x * 0.11 + 1.3) * 2.2 + sin(q.x * 0.27 + q.y * 0.05) * 0.7;
      float lane = floor(q.y / 5.2), v = (fract(q.y / 5.2) - 0.5) * 5.2;
      float h = fract(sin(lane * 91.7) * 437.5);
      float u = q.x + h * 37.0, a = u * 2.9, fw = max(fwidth(q.y), 0.012);
      float seen = smoothstep(0.52, 0.66, texture2D(uDetail, vec2(u / 46.0, lane * 0.37)).r + (d2.r - 0.5) * 0.1) * body * (1.0 - onRock);
      if (seen > 0.0) {
        float A = 0.36, s1 = sin(a) * A, s2 = sin(a + 2.3) * A;
        float w1 = 0.036 + 0.02 * cos(a), w2 = 0.036 + 0.02 * cos(a + 2.3);
        // slope of the curve: keeps the strand as thick on its flanks as on its crests
        float n1 = abs(v - s1) / sqrt(1.0 + pow(cos(a) * A * 2.9, 2.0)), n2 = abs(v - s2) / sqrt(1.0 + pow(cos(a + 2.3) * A * 2.9, 2.0));
        float strand = max(1.0 - smoothstep(w1, w1 + fw + 0.015, n1), 1.0 - smoothstep(w2, w2 + fw + 0.015, n2));
        float ru = u * 5.0, rung = (1.0 - smoothstep(0.1, 0.2 + fw * 5.0, abs(fract(ru) - 0.5))) * step(min(s1, s2), v) * step(v, max(s1, s2)) * clamp(1.4 - fw * 9.0, 0.0, 1.0);
        float letter = fract(sin(floor(ru) * 12.99 + lane * 7.1) * 437.5);
        float read = pow(0.5 + 0.5 * sin(u * 0.55 - uTime * 1.3 + h * 6.28), 8.0);
        float halo = exp(-v * v * 3.2);
        col = mix(col, under * 0.35, halo * seen * 0.5);
        vec3 rc = mix(gen, letter < 0.5 ? vec3(1.0, 0.72, 0.3) : vec3(0.45, 0.8, 0.85), 0.45);
        col = mix(col, gen * 0.5, strand * seen);
        gEmit += seen * (gen * (strand * (0.16 + 0.75 * read) + halo * (0.012 + 0.05 * read)) + rc * rung * (1.0 - strand) * (0.12 + 0.5 * read));
      }
    }
    // the hive whose Heart just burst: its hide greys and shrivels outward from the wound
    if (uBlast.w == float(ti)) {
      float w = (1.0 - smoothstep(-2.0, 1.0, distance(P, uBlast.xy) - max(0.0, uBlast.z - 1.2) * 3.2 - (d1.r - 0.5) * 3.0)) * cov;
      col = mix(col, vec3(dot(col, vec3(0.3333))) * vec3(0.5, 0.4, 0.32) * (1.0 - trough * 0.5), w);
      gRough = mix(gRough, 0.92, w);
      gEmit *= 1.0 - w;
    }
    rk *= 1.0 - body * 0.5;
  }
  // ground ring racing out from a burst Heart
  if (uBlast.z >= 0.0 && uBlast.z < 2.2) {
    float x = distance(P, uBlast.xy) - (1.0 - pow(1.0 - uBlast.z / 2.2, 2.0)) * 26.0 + (d1.r - 0.5) * 2.5;
    float fade = 1.0 - uBlast.z / 2.2;
    float crest = exp(-x * x * 1.2) * fade;
    col = mix(col, vec3(0.55, 0.4, 0.26), crest * 0.8);
    col *= 1.0 - exp(-(x + 2.0) * (x + 2.0) * 0.5) * fade * 0.6;
    gEmit += vec3(0.5, 0.2, 0.06) * crest * fade;
  }

  // ---- decals
  if (P.x > 0.0 && P.y > 0.0 && P.x < uSize.x && P.y < uSize.y) {
    vec4 dc = texture2D(uDecals, P / uSize);
    if (dc.a > 0.004) {
      vec3 c = min(dc.rgb / max(dc.a, 0.03), vec3(0.45)); c *= c;
      float da = dc.a * smoothstep(0.004, 0.08, dc.a);
      col = mix(col, c * (0.75 + 0.5 * d2.r), da);
      float wet = smoothstep(1.6, 2.8, max(c.r, c.g) / (c.b + 1e-4)) * smoothstep(0.008, 0.025, max(c.r, c.g));
      gRough = mix(gRough, mix(0.95, 0.42, wet), da);
      gSpecCap = mix(gSpecCap, 0.1, da);
    }
  }

  gRough = clamp(gRough - uWet * (1.0 - step(0.5, uIron) * 0.65) * (1.0 - rk) * smoothstep(0.55, 0.35, mac2.r + d1.r - 0.5) * 0.4, 0.05, 1.0);
  bump *= min(1.0, 0.95 / max(length(bump), 1e-4));
  vec3 nw = N + vec3(bump.x, 0.0, bump.y) * (0.55 + 0.45 * N.y);
  nw += rn * 0.8 * rk;
  nw.y = max(nw.y, N.y * 0.35);
  gNormalW = normalize(nw);
  // specular anti-aliasing: roughen where the normal changes faster than a pixel
  gRough = clamp(gRough + min(0.3, length(fwidth(gNormalW)) * 0.45), 0.05, 1.0);
  diffuseColor.rgb = col;
}`;

function groundMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aData;\nvarying vec3 vWPos; varying vec3 vWNrm; varying vec3 vData;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvData = aData; vWPos = (modelMatrix * vec4(position,1.0)).xyz; vWNrm = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_PARS}\n${FOG_GLSL}`)
      .replace('#include <map_fragment>', GROUND_MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(gSpecCap));\nreflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(gSpecCap));')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNormalW, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
gl_FragColor.rgb = applyFow(gl_FragColor.rgb, vWPos.xz);
{ // the world dissolves into dust haze past the border
  vec2 o = max(-vWPos.xz, vWPos.xz - uSize);
  float od = max(o.x, o.y) + (texture2D(uDetail, vWPos.xz / 23.0).r - 0.5) * 9.0;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, smoothstep(-2.5, 17.0, od));
}`);
  };
  mat.customProgramCacheKey = () => 'voracity-ground';
  return mat;
}

// ------------------------------------------------------------------ ore clusters
function tinted(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i)); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function lumpy(geo, amt, freq, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (noise(x * freq + y * freq * 0.7 + 50, z * freq - y * freq * 0.4 + 50, seed) - 0.5) * amt;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
const lerpCol = (c, a, b, t) => c.set(a).lerp(new THREE.Color(b), clamp(t, 0, 1));
function smoothSphere(r, d) {
  const g = new THREE.SphereGeometry(r, d * 2, d + 2);
  g.deleteAttribute('uv');
  return g;
}
function bloomGeo() {
  const parts = [];
  const bulbs = [[0, 0, 0.19], [0.22, 0.06, 0.12], [-0.17, 0.16, 0.13], [-0.08, -0.22, 0.11], [0.17, -0.18, 0.08]];
  bulbs.forEach(([x, z, r], i) => {
    const g = lumpy(smoothSphere(r, 6), 0.5, 14, i);
    g.scale(1, 0.8, 1).translate(x, r * 0.45, z);
    parts.push(tinted(g, (c, px, py, pz) => {
      lerpCol(c, '#3c0505', '#b8221a', py / (r * 1.2));
      if (noise(px * 31 + 7, (pz + py) * 31 + 7, 44) > 0.77) c.set('#d8b47c');
    }));
    if (i < 3) {
      const nub = smoothSphere(r * 0.22, 3);
      nub.translate(x + r * 0.35, r * 1.12, z - r * 0.2);
      parts.push(tinted(nub, (c) => c.set('#efe0bc')));
    }
  });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3, g = new THREE.ConeGeometry(0.045, 0.36, 5);
    g.translate(0, 0.18, 0).rotateZ(-1.15).rotateY(a);
    g.translate(Math.cos(a) * 0.12, 0.02, -Math.sin(a) * 0.12);
    parts.push(tinted(g, (c, px, py) => lerpCol(c, '#7a1c18', '#ec8a70', py * 5)));
  }
  return mergeGeometries(parts);
}
function crystalGeo() {
  const parts = [];
  [[0, 0, 0.085, 0.62, 0, 0], [0.13, 0.05, 0.06, 0.42, 0.45, -0.3], [-0.12, 0.08, 0.055, 0.36, -0.5, 0.2],
    [-0.03, -0.14, 0.05, 0.34, 0.1, 0.55], [0.1, -0.1, 0.035, 0.22, 0.7, 0.5], [-0.16, -0.06, 0.03, 0.2, -0.75, -0.4]]
    .forEach(([x, z, r, h, tz, tx]) => {
      const body = new THREE.CylinderGeometry(r * 0.85, r, h, 5, 1, true);
      body.translate(0, h / 2, 0);
      const tip = new THREE.ConeGeometry(r * 0.85, r * 2, 5);
      tip.translate(0, h + r, 0);
      for (const g of [body, tip]) {
        g.rotateZ(-tz).rotateX(tx).translate(x, -0.02, z);
        const ng = g.toNonIndexed();
        ng.computeVertexNormals();
        parts.push(tinted(ng, (c, px, py) => lerpCol(c, '#8d7a58', '#f4ecd4', py / (h * 0.8))));
      }
    });
  return mergeGeometries(parts);
}
function seepGeo() {
  const rim = lumpy(new THREE.TorusGeometry(0.3, 0.075, 7, 20), 0.55, 9, 5);
  rim.rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0.025, 0);
  const pool = smoothSphere(0.28, 8);
  lumpy(pool, 0.45, 8, 13).scale(1, 0.09, 1).translate(0, 0.014, 0);
  const b1 = smoothSphere(0.05, 5); b1.translate(0.09, 0.02, -0.06);
  const b2 = smoothSphere(0.03, 4); b2.translate(-0.12, 0.025, 0.08);
  return mergeGeometries([
    tinted(rim, (c, x, y) => lerpCol(c, '#160b04', '#5a3410', y * 9)),
    ...[pool, b1, b2].map((g) => tinted(g, (c, x, y, z) => lerpCol(c, '#e8930f', '#4a2003', Math.hypot(x, z) * 3.4 + (noise(x * 14 + 9, z * 14 + 9, 14) - 0.5) * 0.9))),
  ]);
}
function ventGeo() {
  const parts = [];
  [[0, 0, 0.24, 0.34], [0.27, 0.12, 0.13, 0.18], [-0.2, -0.16, 0.15, 0.2]].forEach(([x, z, r, h], i) => {
    const g = new THREE.CylinderGeometry(r * 0.34, r, h, 11, 4, true);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const a = Math.atan2(p.getZ(k), p.getX(k));
      const m = 1 + (noise(a * 3 + 20, p.getY(k) * 14 + 20, i + 7) - 0.5) * 0.55;
      p.setX(k, p.getX(k) * m); p.setZ(k, p.getZ(k) * m);
    }
    g.translate(0, h / 2 - 0.02, 0).computeVertexNormals();
    const hole = new THREE.CircleGeometry(r * 0.34, 11);
    hole.rotateX(-Math.PI / 2).translate(0, h - 0.045, 0);
    g.translate(x, 0, z); hole.translate(x, 0, z);
    parts.push(tinted(g, (c, px, py) => lerpCol(c, '#6b5208', '#e8d628', py / h * 1.2 - 0.1)));
    parts.push(tinted(hole, (c) => c.set('#140d02')));
  });
  return mergeGeometries(parts);
}

function buildOreClusters(world, heightAt) {
  const { W, H, map } = world;
  const defs = [
    { geo: bloomGeo(), rough: 0.34, density: 0.62 },
    { geo: crystalGeo(), rough: 0.3, density: 0.6, emissive: '#2a2418' },
    { geo: seepGeo(), rough: 0.08, density: 0.38, emissive: '#1c0c00' },
    { geo: ventGeo(), rough: 0.7, density: 0.42, emissive: '#141000' },
  ];
  const lists = [[], [], [], []];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = map.ore[y * W + x];
    if (!o) continue;
    const t = o - 1, d = defs[t];
    if (noise(x * 7.31 + 3, y * 5.77 + 9, 91) > d.density && noise(x * 2.9, y * 3.7, 92) > d.density * 0.6) continue;
    const px = x + 0.5 + (noise(x * 3.3, y * 3.3, 93) - 0.5) * 0.7, pz = y + 0.5 + (noise(x * 4.1, y * 4.1, 94) - 0.5) * 0.7;
    lists[t].push({ x: px, z: pz, y: heightAt(px, pz) - 0.02, s: 0.65 + noise(x * 9.1, y * 8.3, 95) * 0.85, r: noise(x * 6.7, y * 2.3, 96) * 12.6, i: y * W + x });
  }
  const meshes = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  lists.forEach((list, t) => {
    if (!list.length) return;
    const d = defs[t];
    const mat = applyFogOfWar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.rough, emissive: new THREE.Color(d.emissive || '#000000') }));
    const mesh = new THREE.InstancedMesh(d.geo, mat, list.length);
    mesh.castShadow = mesh.receiveShadow = true;
    const set = (k, hidden) => {
      const e = list[k];
      m4.compose(v.set(e.x, e.y, e.z), q.setFromAxisAngle(up, e.r), s.setScalar(hidden ? 0 : e.s));
      mesh.setMatrixAt(k, m4);
    };
    list.forEach((e, k) => { e.hidden = false; set(k, false); });
    mesh.userData = { list, set };
    mesh.frustumCulled = false;
    meshes.push(mesh);
  });
  return meshes;
}

// ------------------------------------------------------------------ public
// linear colours: hide, bruised undertone, ligament, pustule, torn rim; then wet roughness
/** the light a mind's genome gives off: its own hue, always bright enough to read on its hide */
function geneTint(team) {
  const s = team?.strain, c = new THREE.Color(STRAINS[s?.id || s]?.color ?? '#c8503a'), hsl = c.getHSL({});
  return c.setHSL(hsl.h, Math.max(0.75, hsl.s), Math.max(0.5, Math.min(0.58, hsl.l)));
}

const CREEP_PAL = {
  choir: [[0.07, 0.012, 0.009], [0.035, 0.006, 0.014], [0.2, 0.055, 0.035], [0.34, 0.15, 0.08], [0.3, 0.12, 0.09], 0.34],
  bloomkin: [[0.1, 0.038, 0.006], [0.05, 0.012, 0.008], [0.3, 0.13, 0.018], [0.5, 0.32, 0.04], [0.36, 0.2, 0.07], 0.36],
  silence: [[0.038, 0.016, 0.07], [0.016, 0.006, 0.035], [0.14, 0.08, 0.24], [0.3, 0.2, 0.42], [0.26, 0.19, 0.3], 0.28],
  unwritten: [[0.008, 0.062, 0.05], [0.016, 0.01, 0.034], [0.035, 0.19, 0.145], [0.2, 0.46, 0.35], [0.26, 0.3, 0.24], 0.24],
  grafted: [[0.018, 0.03, 0.085], [0.03, 0.01, 0.03], [0.05, 0.1, 0.27], [0.34, 0.3, 0.42], [0.3, 0.14, 0.16], 0.28],
  rot: [[0.017, 0.019, 0.006], [0.045, 0.012, 0.024], [0.13, 0.105, 0.022], [0.36, 0.27, 0.035], [0.17, 0.07, 0.07], 0.22],
  glass: [[0.045, 0.1, 0.14], [0.018, 0.035, 0.07], [0.13, 0.24, 0.3], [0.36, 0.55, 0.6], [0.34, 0.5, 0.55], 0.14],
  pale: [[0.5, 0.42, 0.29], [0.3, 0.13, 0.09], [0.6, 0.5, 0.36], [0.62, 0.4, 0.13], [0.1, 0.035, 0.028], 0.36],
  errant: [[0.07, 0.012, 0.075], [0.03, 0.006, 0.04], [0.22, 0.05, 0.23], [0.1, 0.4, 0.42], [0.34, 0.14, 0.32], 0.26],
  hunger: [[0.018, 0.0015, 0.005], [0.006, 0.001, 0.005], [0.1, 0.006, 0.028], [0.2, 0.015, 0.05], [0.14, 0.01, 0.04], 0.2],
};

export function createTerrain(ctx, world) {
  const { W, H, map } = world;
  const biome = getBiome(world.biome);
  const tex = getNoiseTextures();
  const group = new THREE.Group();

  const { geo, heightAt } = buildGround(map, W, H);
  ctx.heightAt = heightAt;

  // ore mask
  const oreData = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) if (map.ore[i]) oreData[i * 4 + map.ore[i] - 1] = 255;
  const oreTex = dataTex(oreData, W, H);

  const creepData = new Uint8Array(W * H * 4), creepCur = new Float32Array(W * H * 3);
  const creepTex = dataTex(creepData, W, H);
  const fowData = new Uint8Array(W * H * 4), fowCur = new Float32Array(W * H * 2);
  const fowTex = dataTex(fowData, W, H);
  sharedFogUniforms.uFowTex.value = fowTex;
  sharedFogUniforms.uFowSize.value.set(W, H);
  ctx.fogUniforms = sharedFogUniforms;

  const ownDecals = !ctx.decals;
  if (ownDecals) ctx.decals = new Decals(ctx.renderer || ctx.engine.renderer, W, H);

  const color = (c) => new THREE.Color(c);
  const creepPal = (i) => {
    const s = world.teams?.[i]?.strain;
    return CREEP_PAL[s?.id || s] || CREEP_PAL[i === 1 ? 'rot' : 'choir'];
  };
  // very dark palettes are lifted so relief and units still read
  const lift = (c) => {
    const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    // ground is slightly greyed so units, creep and ore stand out from it
    c.lerp(new THREE.Color(l, l, l), 0.22);
    c.g *= 1.07;
    return c.multiplyScalar(clamp(Math.pow(0.2 / Math.max(l, 0.004), 0.55), 0.95, 2.6));
  };
  const g = biome.ground;
  // marsh stays a darker brown mud so it reads wet, not pink
  const mud = (c) => (biome.id === 'redmarsh' ? c.multiply(new THREE.Color().setRGB(0.62, 0.68, 0.66))
    : biome.id === 'boneflats' ? c.multiply(new THREE.Color().setRGB(0.77, 0.74, 0.69)) : c);
  const uniforms = {
    uDetail: { value: tex.detail }, uNormals: { value: tex.normals }, uFlesh: { value: tex.flesh },
    uOre: { value: oreTex }, uCreep: { value: creepTex }, uLobes: { value: getAnatomyTextures().lobes }, uMarks: { value: getAnatomyTextures().marks }, uDecals: { value: ctx.decals.texture },
    uSky: { value: color(biome.sky) }, uC1: { value: mud(lift(color(g[0]))) }, uC2: { value: mud(lift(color(g[1]))) }, uC3: { value: mud(lift(color(g[2]))) }, uRockCol: { value: lift(color(biome.rock)) },
    uLiquid: { value: color({ redmarsh: '#35524f', fungal: '#2c3a18', caldera: '#3a2410', boneflats: '#35524e', reef: '#1d5a5c', archive: '#3f7390' }[biome.id] || '#2e4a44') },
    uPal: { value: [0, 1, 2].flatMap((i) => creepPal(i).slice(0, 5).map((c) => new THREE.Color().setRGB(...c))) },
    uGen: { value: [0, 1, 2].map((i) => geneTint(world.teams?.[i])) },
    uGloss: { value: [0, 1, 2].map((i) => creepPal(i)[5]) },
    uBlast: { value: new THREE.Vector4(0, 0, -1, -1) },
    uSize: { value: new THREE.Vector2(W, H) }, uTime: { value: 0 },
    uRipple: { value: biome.ripples || biome.id === 'dunes' ? 1 : biome.id === 'reef' ? 0.6 : biome.id === 'caldera' ? 0.3 : 0 },
    uTrack: { value: biome.id === 'fungal' ? 0.5 : 1 },
    uSalt: { value: biome.id === 'boneflats' ? 1 : biome.id === 'archive' ? 0.7 : 0 },
    uBasalt: { value: biome.id === 'caldera' ? 1 : 0 },
    uMoss: { value: biome.id === 'fungal' ? 1 : 0 },
    uHaze: { value: color(biome.fog).multiplyScalar(0.55) },
    uIron: { value: biome.id === 'redmarsh' ? 1 : 0 },
    uCrack: { value: { boneflats: 0.8, caldera: 0.7, dunes: 0.8, redmarsh: 0.4, fungal: 0.2, reef: 0.5, archive: 0.9 }[biome.id] ?? 0.6 },
    uWet: { value: biome.wet || biome.id === 'redmarsh' ? 1 : 0 },
    ...sharedFogUniforms,
  };
  const ground = new THREE.Mesh(geo, groundMaterial(uniforms));
  ground.receiveShadow = ground.castShadow = true;
  ground.name = 'ground';
  group.add(ground);
  const clusters = buildOreClusters(world, heightAt);
  if (clusters.length) group.add(...clusters);
  ctx.scene.add(group);

  function updateCreep(k) {
    const owner = world.creep, amt = world.creepAmt;
    if (!owner) return;
    let changed = false;
    for (let i = 0; i < W * H; i++) {
      const o = owner[i] - 1, a = o >= 0 ? (amt ? amt[i] : 1) : 0;
      for (let t = 0; t < 3; t++) {
        const j = i * 3 + t, cur = creepCur[j], target = t === o ? a : 0;
        if (cur === target) continue;
        let n = cur + (target - cur) * k;
        if (Math.abs(target - n) < 0.004) n = target;
        creepCur[j] = n;
        creepData[i * 4 + t] = n * 255 + 0.5;
        changed = true;
      }
    }
    if (changed) creepTex.needsUpdate = true;
  }
  const fowT = [new Float32Array(W * H), new Float32Array(W * H)];
  function updateFog(k) {
    const vis = world.vis?.[ctx.localTeam || 0];
    for (let i = 0; i < W * H; i++) {
      fowT[0][i] = !vis || vis[i] === 2 ? 1 : 0;
      fowT[1][i] = !vis || vis[i] >= 1 ? 1 : 0;
    }
    const soft = [boxBlur(fowT[0], W, H, 1), boxBlur(fowT[1], W, H, 1)];
    let changed = false;
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 2; c++) {
      const j = i * 2 + c, cur = fowCur[j], target = soft[c][i];
      if (Math.abs(cur - target) < 0.001) continue;
      let n = cur + (target - cur) * k;
      if (Math.abs(target - n) < 0.005) n = target;
      fowCur[j] = n;
      fowData[i * 4 + c] = n * 255 + 0.5;
      changed = true;
    }
    if (changed) fowTex.needsUpdate = true;
  }

  let creepClock = 0, fogClock = 0, oreClock = 0;
  updateCreep(1);
  updateFog(1);

  return {
    /** a Heart burst at x,z: ground ring, then the dead mind's creep withers outward */
    blast(x, z) {
      const c = world.creep?.[(z | 0) * W + (x | 0)];
      uniforms.uBlast.value.set(x, z, 0, c ? c - 1 : -1);
    },
    mesh: group,
    ground,
    heightAt,
    biome,
    fogUniforms: sharedFogUniforms,
    update(w, dt = 1 / 60) {
      if (w) world = w;
      uniforms.uTime.value += dt;
      if (uniforms.uBlast.value.z >= 0) uniforms.uBlast.value.z += dt;
      creepClock += dt; fogClock += dt; oreClock += dt;
      if (creepClock >= 0.2) { updateCreep(1 - Math.exp(-creepClock * 3)); creepClock = 0; }
      if (fogClock >= 0.1) { updateFog(1 - Math.exp(-fogClock * 7)); fogClock = 0; }
      if (oreClock >= 0.3 && world.occ) {
        oreClock = 0;
        for (const mesh of clusters) {
          const { list, set } = mesh.userData;
          let dirty = false;
          list.forEach((e, k) => {
            const hide = world.occ[e.i] !== 0;
            if (hide !== e.hidden) { e.hidden = hide; set(k, hide); dirty = true; }
          });
          if (dirty) mesh.instanceMatrix.needsUpdate = true;
        }
      }
      ctx.decals?.update(dt);
      if (ctx.decals) uniforms.uDecals.value = ctx.decals.texture;
    },
    dispose() {
      ctx.scene.remove(group);
      geo.dispose();
      ground.material.dispose();
      for (const m of clusters) { m.geometry.dispose(); m.material.dispose(); m.dispose(); }
      oreTex.dispose(); creepTex.dispose(); fowTex.dispose();
      sharedFogUniforms.uFowTex.value = blank;
      sharedFogUniforms.uFowSize.value.set(1, 1);
      if (ownDecals) { ctx.decals?.dispose(); ctx.decals = null; }
    },
  };
}
