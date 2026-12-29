// Procedural particle atlas (4x4). R,G = normal xy (0.5 = flat), B = detail/heat noise, A = density.
import * as THREE from 'three';

const CELL = 256, N = 4;
export const F = { SMOKE: 0, SMOKE_N: 4, FIRE: 4, FIRE_N: 2, SPARK: 6, DROP: 7, DUST: 8, DUST_N: 2, RING: 10, GLOW: 11, SPLAT: 12, WISP: 13, CHUNK: 14, DOT: 15 };

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct = 4) {
  let t = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2.03; }
  return t / (1 - Math.pow(0.5, oct));
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// cauliflower: union of spheres; returns height + density fields
function puff(seed, opts) {
  const { n = 46, spread = 0.55, rmin = 0.14, rmax = 0.34, edge = 0.09, rough = 0.16 } = opts;
  let s = seed * 101 + 3;
  const rnd = () => hash(s++, seed, 991);
  const balls = [[0, 0, 0.46, 0]];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * spread;
    const r = (rmin + (rmax - rmin) * rnd()) * (1.1 - d * 0.6);
    balls.push([Math.cos(a) * d, Math.sin(a) * d, r, (0.45 - d * d) * rnd() * 0.8]);
  }
  const h = new Float32Array(CELL * CELL), al = new Float32Array(CELL * CELL), det = new Float32Array(CELL * CELL);
  for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
    let x = (px + 0.5) / CELL * 2 - 1, y = (py + 0.5) / CELL * 2 - 1;
    const wx = (fbm(x * 4, y * 4, seed + 5) - 0.5) * rough, wy = (fbm(x * 4, y * 4, seed + 9) - 0.5) * rough;
    x += wx; y += wy;
    let z = 0, cover = -1;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i], dx = x - b[0], dy = y - b[1], d2 = dx * dx + dy * dy, r = b[2];
      if (d2 < r * r) z = Math.max(z, b[3] + Math.sqrt(r * r - d2));
      cover = Math.max(cover, r - Math.sqrt(d2));
    }
    const fine = fbm(x * 9, y * 9, seed + 31, 5);
    const k = py * CELL + px;
    h[k] = z + (fine - 0.5) * 0.11;
    const rr = Math.hypot(x, y);
    al[k] = sm(-0.02, edge, cover + (fine - 0.55) * 0.14) * (1 - sm(0.82, 0.98, rr));
    det[k] = fbm(x * 5 + 7, y * 5, seed + 77, 5);
  }
  return { h, al, det };
}

function field(fn) {
  const h = new Float32Array(CELL * CELL), al = new Float32Array(CELL * CELL), det = new Float32Array(CELL * CELL);
  for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
    const x = (px + 0.5) / CELL * 2 - 1, y = (py + 0.5) / CELL * 2 - 1;
    const [a, d, z] = fn(x, y);
    const k = py * CELL + px;
    al[k] = a; det[k] = d; h[k] = z || 0;
  }
  return { h, al, det };
}

function makeCell(i) {
  if (i < 4) return puff(i + 1, { edge: 0.4, rough: 0.42 });
  if (i < 6) return puff(i + 20, { n: 60, spread: 0.6, rmin: 0.08, rmax: 0.26, edge: 0.16, rough: 0.32 });
  if (i === F.SPARK) return field((x, y) => { const a = Math.exp(-(y * y) * 40) * Math.max(0, 1 - x * x); return [a, 1, 0]; });
  if (i === F.DROP) return field((x, y) => {
    const r = Math.hypot(x, y) / 0.8;
    return [sm(1.05, 0.82, r), 0.5 + 0.5 * sm(0.45, 0.0, Math.hypot(x + 0.2, y - 0.25)), r < 1 ? Math.sqrt(1 - r * r) * 0.8 : 0];
  });
  if (i === F.DUST || i === F.DUST + 1) {
    const p = puff(i + 40, { n: 34, spread: 0.6, edge: 0.22, rough: 0.45 });
    for (let k = 0; k < p.al.length; k++) p.al[k] *= sm(0.2, 0.75, p.det[k]) * 0.9 + 0.1;
    return p;
  }
  if (i === F.RING) return field((x, y) => {
    const n = fbm(x * 6, y * 6, 3), r = Math.hypot(x, y) + (n - 0.5) * 0.14;
    return [Math.exp(-((r - 0.76) ** 2) * 140) * (0.4 + n) * sm(1, 0.92, r), n, 0];
  });
  if (i === F.GLOW) return field((x, y) => { const r = Math.min(1, Math.hypot(x, y)); return [(1 - r) ** 2.2, 1, 0]; });
  if (i === F.SPLAT) return field((x, y) => {
    const a = Math.atan2(y, x), r = Math.hypot(x, y);
    const lim = 0.3 + 0.55 * fbm(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5, 8) ** 2 * 1.4;
    const n = fbm(x * 8, y * 8, 12);
    return [sm(lim + 0.05, lim - 0.08, r) * (n > 0.34 ? 1 : 0.3), n, (1 - r) * 0.4];
  });
  if (i === F.WISP) return field((x, y) => {
    const n = fbm(x * 2.6 + fbm(x * 3, y * 3, 4) * 2.5, y * 2.6, 21, 5);
    return [sm(0.4, 0.8, n) * Math.max(0, 1 - Math.hypot(x, y)) * 1.4, n, n * 0.25];
  });
  if (i === F.CHUNK) return field((x, y) => {
    let a = 0, z = 0;
    for (let k = 0; k < 26; k++) {
      const an = hash(k, 1, 5) * 6.283, d = Math.sqrt(hash(k, 2, 5)) * 0.82, r = 0.03 + hash(k, 3, 5) * 0.1 * (1 - d);
      const q = Math.hypot(x - Math.cos(an) * d, y - Math.sin(an) * d);
      if (q < r) { a = 1; z = Math.max(z, Math.sqrt(r * r - q * q)); }
    }
    return [a, 0.5, z];
  });
  return field((x, y) => [sm(0.95, 0.6, Math.hypot(x, y)), 1, 0]);
}

export function createAtlas() {
  const W = CELL * N, data = new Uint8Array(W * W * 4);
  for (let i = 0; i < 16; i++) {
    const { h, al, det } = makeCell(i);
    const ox = (i % N) * CELL, oy = Math.floor(i / N) * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
      const k = y * CELL + x;
      const l = h[k - (x > 1 ? 2 : 0)], r = h[k + (x < CELL - 2 ? 2 : 0)];
      const d = h[k - (y > 1 ? 2 * CELL : 0)], u = h[k + (y < CELL - 2 ? 2 * CELL : 0)];
      let nx = (l - r) * CELL / 8 * 0.9, ny = (d - u) * CELL / 8 * 0.9;
      const len = Math.hypot(nx, ny, 1);
      nx /= len; ny /= len;
      const o = ((oy + y) * W + ox + x) * 4;
      data[o] = (nx * 0.5 + 0.5) * 255;
      data[o + 1] = (ny * 0.5 + 0.5) * 255;
      data[o + 2] = Math.min(1, det[k]) * 255;
      data[o + 3] = Math.min(1, al[k]) * 255;
    }
  }
  const tex = new THREE.DataTexture(data, W, W, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
