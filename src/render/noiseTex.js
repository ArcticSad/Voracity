// Tiling procedural noise textures generated once at boot.
import * as THREE from 'three';

const hash = (x, y, s) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t) => t * t * (3 - 2 * t);

/** periodic value noise, period p lattice cells */
export function vnoise(x, y, p, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
/** u,v in [0,1) */
export function fbm(u, v, base, oct, s = 0) {
  let a = 0.5, f = base, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * vnoise(u * f, v * f, f, s + i); n += a; a *= 0.55; f *= 2; }
  return sum / n;
}
/** periodic worley: returns [f1, f2, id] in cell units */
const W = [0, 0, 0];
export function worley(u, v, p, s = 0) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % p) + p) % p, cy = (((yi + j) % p) + p) % p;
    const px = xi + i + hash(cx, cy, s), py = yi + j + hash(cx, cy, s + 1);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = hash(cx, cy, s + 2); } else if (d < f2) f2 = d;
  }
  W[0] = f1; W[1] = f2; W[2] = id;
  return W;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function makeTex(data, n) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
function normalFrom(h, n, x, y, k) {
  const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * k;
  const dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * k;
  const l = Math.hypot(dx, dy, 1);
  return [-dx / l, -dy / l];
}

let cache = null;
/** detail: R fbm, G cracks, B pebbles, A grain. normals: RG soil, BA rock. flesh: R veins, G bumps, BA normal */
export function getNoiseTextures() {
  if (cache) return cache;
  const n = 512, N = n * n;
  const detail = new Uint8Array(N * 4), normals = new Uint8Array(N * 4), flesh = new Uint8Array(N * 4);
  const soil = new Float32Array(N), rock = new Float32Array(N), skin = new Float32Array(N);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = x / n, v = y / n;
    const f = fbm(u, v, 4, 6, 1);
    const wu = u + (fbm(u, v, 8, 3, 20) - 0.5) * 0.09, wv = v + (fbm(u, v, 8, 3, 30) - 0.5) * 0.09;
    let w = worley(wu, wv, 7, 40);
    const crack = (1 - sstep(0.0, 0.07, w[1] - w[0])) * sstep(0.35, 0.62, fbm(u, v, 5, 3, 50));
    w = worley(wu, wv, 36, 60);
    let peb = w[2] > 0.55 ? sstep(0.46, 0.2, w[0]) : 0;
    let pebH = peb > 0 ? Math.sqrt(Math.max(0, 1 - (w[0] / 0.46) ** 2)) * (0.4 + w[2]) : 0;
    w = worley(wu, wv, 90, 70);
    if (w[2] > 0.7) { const p2 = sstep(0.48, 0.2, w[0]); peb = Math.max(peb, p2 * 0.75); pebH = Math.max(pebH, p2 * 0.35); }
    const grain = hash(x, y, 99);
    w = worley(wu, wv, 9, 45);
    const poly = 1 - sstep(0.015, 0.085, w[1] - w[0]);
    detail.set([f * 255, crack * 255, peb * 255, poly * 255], i * 4);
    soil[i] = f * 0.45 + fbm(u, v, 48, 2, 5) * 0.09 + pebH * 0.4 - crack * 0.16 + grain * 0.022;
    // rock: ridged fracture blocks
    w = worley(wu, wv, 6, 80);
    const b1 = sstep(0.0, 0.22, w[1] - w[0]) * 0.7 + w[2] * 0.6;
    w = worley(wu, wv, 19, 90);
    const b2 = sstep(0.0, 0.18, w[1] - w[0]) * 0.25 + w[2] * 0.2;
    rock[i] = b1 + b2 + Math.abs(fbm(u, v, 8, 5, 95) - 0.5) * 1.6;
    // flesh
    const fu = u + (fbm(u, v, 6, 4, 110) - 0.5) * 0.16, fv = v + (fbm(u, v, 6, 4, 120) - 0.5) * 0.16;
    w = worley(fu, fv, 5, 130);
    const vein1 = 1 - sstep(0.02, 0.16, w[1] - w[0]);
    w = worley(fu + 0.31, fv + 0.17, 13, 140);
    const vein2 = (1 - sstep(0.0, 0.13, w[1] - w[0])) * 0.6;
    const vein = Math.max(vein1, vein2);
    w = worley(fu, fv, 26, 150);
    const cell = Math.sqrt(Math.max(0, 1 - w[0] * w[0] * 1.6));
    skin[i] = vein1 * 1.0 + vein2 * 0.55 + cell * 0.28 + fbm(u, v, 12, 4, 160) * 0.5;
    flesh[i * 4] = vein * 255;
    flesh[i * 4 + 1] = cell * 255;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const s = normalFrom(soil, n, x, y, 5.0), r = normalFrom(rock, n, x, y, 6.0), f = normalFrom(skin, n, x, y, 4.5);
    normals[i * 4] = (s[0] * 0.5 + 0.5) * 255; normals[i * 4 + 1] = (s[1] * 0.5 + 0.5) * 255;
    normals[i * 4 + 2] = (r[0] * 0.5 + 0.5) * 255; normals[i * 4 + 3] = (r[1] * 0.5 + 0.5) * 255;
    flesh[i * 4 + 2] = (f[0] * 0.5 + 0.5) * 255; flesh[i * 4 + 3] = (f[1] * 0.5 + 0.5) * 255;
  }
  cache = { detail: makeTex(detail, n), normals: makeTex(normals, n), flesh: makeTex(flesh, n) };
  return cache;
}
