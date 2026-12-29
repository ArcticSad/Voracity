// SDF kit + surface nets mesher + swept tube builder. All creature/organ geometry is made here.
import * as THREE from 'three';

// ---------- noise ----------
const hash = (x, y, z) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), fx), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), fx), fy),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), fx), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}
export const fbm = (x, y, z) => noise3(x, y, z) * 0.62 + noise3(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.38;

// ---------- materials ----------
// c: linear-ish sRGB hex, rough, glow, team (0..1 mix of team colour), grain (colour noise amount)
const M = (hex, rough, glow = 0, team = 0, grain = 0.22) => ({ c: new THREE.Color(hex), rough, glow, team, grain, reg: [0, 0, 0] });
export const MAT = {
  chitin: M(0x35282a, 0.46, 0, 0.3), chitinT: M(0x55403a, 0.4, 0, 1.0), plate: M(0x161114, 0.4, 0, 0.12),
  flesh: M(0x8a4a40, 0.6, 0, 0.06, 0.38), raw: M(0xa8483c, 0.42), fleshT: M(0x96665a, 0.55, 0, 0.22, 0.38),
  rim: M(0x9c7a62, 0.45, 0, 0.3), pale: M(0xb08876, 0.55, 0, 0.05), bone: M(0xd8ccae, 0.62, 0, 0, 0.18), boneD: M(0x9a8768, 0.65), claw: M(0x241c18, 0.25),
  tooth: M(0xe8ddc0, 0.4), membrane: M(0x8a5044, 0.2, 0.02, 0.5, 0.3), sac: M(0x7a6a28, 0.14, 0.12, 0, 0.4),
  acid: M(0x8a761f, 0.1, 0.4), gel: M(0x6c8a84, 0.15, 0.3), ember: M(0xb0661c, 0.2, 0.5), strand: M(0x9c6468, 0.22, 0.2),
  eye: M(0xffb040, 0.15, 1.2, 0, 0), gland: M(0xa88450, 0.2, 0.22), brain: M(0x946a62, 0.4, 0.02, 0.15),
  sand: M(0xb8965c, 0.6, 0, 0, 0.3), sandD: M(0x6e5434, 0.5), sandB: M(0xd8c49a, 0.65),
  wood: M(0x584534, 0.85), rock: M(0x77695a, 0.9, 0, 0, 0.35), fungus: M(0xb5793a, 0.7), fungusG: M(0x8f9442, 0.6),
  stem: M(0xc9b994, 0.7), leaf: M(0x6e6a30, 0.8), thorn: M(0x4a3428, 0.7), black: M(0x140d0d, 0.3),
};

// surface type drives the shader's procedural detail: [chitin, bone, membrane]; none set = flesh
for (const [i, names] of [['chitin', 'chitinT', 'plate', 'claw', 'black', 'thorn', 'rim'], ['bone', 'boneD', 'tooth', 'wood', 'rock', 'sandB'], ['membrane', 'sac', 'acid', 'gel', 'strand', 'gland', 'eye', 'ember']].entries())
  for (const n of names) MAT[n].reg[i] = 1;

// ---------- SDF primitives ----------
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function sdEllipsoid(x, y, z, rx, ry, rz) {
  const k0 = len3(x / rx, y / ry, z / rz);
  const k1 = len3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
// tapered capsule (round cone, approximate but well behaved)
function segFn(a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    let t = (px * bx + py * by + pz * bz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  };
}

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function curvePts(ctrl, n) {
  const c = new THREE.CatmullRomCurve3(ctrl.map(p => V(p[0], p[1], p[2])), false, 'centripetal');
  return c.getPoints(n).map(v => [v.x, v.y, v.z]);
}
const lerp = (a, b, t) => a + (b - a) * t;
const profile = (r, t) => {
  if (typeof r === 'function') return r(t);
  const n = r.length - 1, i = Math.min(n - 1, Math.floor(t * n));
  return lerp(r[i], r[i + 1], t * n - i);
};
const mz = p => [p[0], p[1], -p[2]];

/**
 * Collects SDF primitives (blended body) and swept tubes (limbs, spines, tendrils) then builds one geometry.
 * Options: { mat, k (blend), sub, anim:[phase,leg,bob], mirror, rot:[rx,ry,rz] }
 * mirror adds a z-flipped copy whose phase is shifted by PI.
 */
export class Sculpt {
  constructor() { this.prims = []; this.tubes = []; this.bumps = null; this.paint = null; }

  _add(f, min, max, o) {
    this.prims.push({ f, min, max, k: o.k ?? 0.08, sub: !!o.sub, mat: o.mat || MAT.flesh, anim: o.anim || [0, 0, 0] });
  }
  _mirrorOpts(o) {
    const a = o.anim || [0, 0, 0];
    return { ...o, mirror: false, anim: [a[0] + Math.PI, a[1], a[2]] };
  }

  /** ellipsoid at c with radii r, optional euler rotation */
  ell(c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    const [cx, cy, cz] = c, [rx, ry, rz] = r;
    let f, R = Math.max(rx, ry, rz), ex = rx, ey = ry, ez = rz;
    if (o.rot) {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2])).elements;
      f = (x, y, z) => {
        const px = x - cx, py = y - cy, pz = z - cz;
        return sdEllipsoid(m[0] * px + m[1] * py + m[2] * pz, m[4] * px + m[5] * py + m[6] * pz, m[8] * px + m[9] * py + m[10] * pz, rx, ry, rz);
      };
      ex = ey = ez = R;
    } else f = (x, y, z) => sdEllipsoid(x - cx, y - cy, z - cz, rx, ry, rz);
    this._add(f, [cx - ex, cy - ey, cz - ez], [cx + ex, cy + ey, cz + ez], o);
    if (o.mirror) {
      const rot = o.rot && [-o.rot[0], -o.rot[1], o.rot[2]];
      this.ell(mz(c), r, { ...this._mirrorOpts(o), rot });
    }
    return this;
  }
  ball(c, r, o) { return this.ell(c, r, o); }

  /** tapered capsule */
  cap(a, b, ra, rb = ra, o = {}) {
    const R = Math.max(ra, rb);
    this._add(segFn(a, b, ra, rb),
      [Math.min(a[0], b[0]) - R, Math.min(a[1], b[1]) - R, Math.min(a[2], b[2]) - R],
      [Math.max(a[0], b[0]) + R, Math.max(a[1], b[1]) + R, Math.max(a[2], b[2]) + R], o);
    if (o.mirror) this.cap(mz(a), mz(b), ra, rb, this._mirrorOpts(o));
    return this;
  }
  /** blended curved body tube: ctrl points + radius profile */
  horn(ctrl, radii, o = {}) {
    const n = o.n || 6, pts = curvePts(ctrl, n);
    for (let i = 0; i < n; i++) this.cap(pts[i], pts[i + 1], profile(radii, i / n), profile(radii, (i + 1) / n), o);
    return this;
  }

  /**
   * Swept tube mesh (not blended): legs, claws, spines, tendrils, ribs.
   * ctrl points, radii array/function, o: {mat, mat2 (tip colour), from (where mat2 starts), sides, seg,
   * anim, animTip, rib (ring ridges), flat (z/y squash), mirror, knuckle}
   */
  tube(ctrl, radii, o = {}) {
    this.tubes.push({ ctrl, radii, o });
    if (o.mirror) {
      const a = o.anim || [0, 0, 0], t = o.animTip;
      this.tube(ctrl.map(mz), radii, { ...this._mirrorOpts(o), animTip: t && [t[0] + Math.PI, t[1], t[2]] });
    }
    return this;
  }

  build({ tris = 3000, res = 0, rough = 0 } = {}) {
    const tubes = this.tubes.map(t => buildTube(t));
    const tubeTris = tubes.reduce((s, t) => s + t.index.length / 3, 0);
    let body = null;
    if (this.prims.length) {
      const budget = Math.max(600, tris - tubeTris);
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const p of this.prims) if (!p.sub) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.min[i]); hi[i] = Math.max(hi[i], p.max[i]); }
      const long = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      // coarse pass to estimate surface area, then pick a cell size that meets the triangle budget
      const h0 = long / 28;
      const est = surfaceNets(this.prims, lo, hi, h0).index.length / 3 || 1;
      let h = h0 * Math.sqrt(est / (budget * 0.96));
      h = Math.min(long / 24, Math.max(long / (res || 84), h));
      body = surfaceNets(this.prims, lo, hi, h);
      for (let i = 0; i < 2 && body.index.length / 3 > budget * 1.08; i++) {
        h *= Math.sqrt(body.index.length / 3 / budget);
        body = surfaceNets(this.prims, lo, hi, h);
      }
      shade(body, this.prims, long, rough);
    }
    return merge(body ? [body, ...tubes] : tubes, this.paint);
  }
}

// ---------- surface nets ----------
const BS = 4;
function evalList(list, x, y, z) {
  let d = 1e3;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], v = p.f(x, y, z), k = p.k;
    if (p.sub) {
      const h = Math.max(0, Math.min(1, 0.5 - 0.5 * (d + v) / k));
      d = d + (-v - d) * h + k * h * (1 - h);
    } else {
      const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (d - v) / k));
      d = d + (v - d) * h - k * h * (1 - h);
    }
  }
  return d;
}

function surfaceNets(prims, lo, hi, h) {
  const ox = lo[0] - h * 1.5, oy = lo[1] - h * 1.5, oz = lo[2] - h * 1.5;
  const nx = Math.ceil((hi[0] - ox) / h) + 2, ny = Math.ceil((hi[1] - oy) / h) + 2, nz = Math.ceil((hi[2] - oz) / h) + 2;
  const bx = Math.ceil(nx / BS), by = Math.ceil(ny / BS), bz = Math.ceil(nz / BS);
  const blocks = new Array(bx * by * bz);
  for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) {
    const a = [ox + i * BS * h, oy + j * BS * h, oz + k * BS * h];
    const list = [];
    for (const p of prims) {
      const m = p.k + h * 2;
      if (p.min[0] - m <= a[0] + BS * h && p.max[0] + m >= a[0] &&
        p.min[1] - m <= a[1] + BS * h && p.max[1] + m >= a[1] &&
        p.min[2] - m <= a[2] + BS * h && p.max[2] + m >= a[2]) list.push(p);
    }
    blocks[i + bx * (j + by * k)] = list;
  }
  const blockAt = (x, y, z) => {
    const c = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / (BS * h))));
    return blocks[c(x, ox, bx) + bx * (c(y, oy, by) + by * c(z, oz, bz))];
  };
  const sx = nx + 1, sy = ny + 1, sz = nz + 1;
  const d = new Float32Array(sx * sy * sz);
  for (let k = 0; k < sz; k++) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    const list = blocks[Math.min(bx - 1, (i / BS) | 0) + bx * (Math.min(by - 1, (j / BS) | 0) + by * Math.min(bz - 1, (k / BS) | 0))];
    // the outer shell is forced outside so the mesh is always closed
    d[i + sx * (j + sy * k)] = (i === 0 || j === 0 || k === 0 || i === nx || j === ny || k === nz) ? 1 : list.length ? evalList(list, ox + i * h, oy + j * h, oz + k * h) : 1e3;
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const off = [0, 1, sx, sx + 1, sx * sy, sx * sy + 1, sx * sy + sx, sx * sy + sx + 1];
  const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const v = new Float64Array(8);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const base = i + sx * (j + sy * k);
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = d[base + off[c]]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (let e = 0; e < 24; e += 2) {
      const a = EDGES[e], b = EDGES[e + 1];
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      px += (a & 1) + ((b & 1) - (a & 1)) * t;
      py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      n++;
    }
    vid[i + nx * (j + ny * k)] = pos.length / 3;
    pos.push(ox + (i + px / n) * h, oy + (j + py / n) * h, oz + (k + pz / n) * h);
  }
  const index = [];
  const strd = [1, nx, nx * ny];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = i + sx * (j + sy * k), c = [i, j, k];
    const inside = d[s] < 0;
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, w = (a + 2) % 3;
      if (!c[u] || !c[w]) continue;
      const step = a === 0 ? 1 : a === 1 ? sx : sx * sy;
      if ((d[s + step] < 0) === inside) continue;
      const q = i + nx * (j + ny * k);
      const q0 = vid[q - strd[u] - strd[w]], q1 = vid[q - strd[w]], q2 = vid[q], q3 = vid[q - strd[u]];
      if (q0 < 0 || q1 < 0 || q2 < 0 || q3 < 0) continue;
      if (inside) index.push(q0, q1, q2, q0, q2, q3); else index.push(q0, q2, q1, q0, q3, q2);
    }
  }
  return { position: pos, index, h, blockAt };
}

// normals from SDF gradient, region colours, anim weights, cavity AO
function shade(mesh, prims, size, rough) {
  const P = mesh.position, n = P.length / 3, h = mesh.h;
  const normal = new Float32Array(n * 3), color = new Float32Array(n * 3), anim = new Float32Array(n * 4), surf = new Float32Array(n * 2), reg = new Float32Array(n * 3);
  const adds = prims.filter(p => !p.sub), subs = prims.filter(p => p.sub);
  const e = h * 0.35, soft = Math.max(0.012, h * 0.45), aoStep = Math.max(h * 1.6, size * 0.035);
  const ds = new Float64Array(64), ps = new Array(64);
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const list = mesh.blockAt(x, y, z);
    const f = (a, b, c) => evalList(list, a, b, c);
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    let l = len3(gx, gy, gz) || 1;
    gx /= l; gy /= l; gz /= l;
    const d0 = Math.max(-h * 0.5, Math.min(h * 0.5, f(x, y, z)));
    x -= gx * d0; y -= gy * d0; z -= gz * d0;
    // nearest primitive for colour (a subtraction that owns the surface paints it)
    let dmin = 1e9, cnt = 0;
    for (const p of list) {
      if (p.sub) continue;
      const v = p.f(x, y, z);
      if (cnt < 64) { ds[cnt] = v; ps[cnt] = p; cnt++; }
      if (v < dmin) dmin = v;
    }
    let g0 = 0, g1 = 0, g2 = 0, cr = 0, cg = 0, cb = 0, ro = 0, gl = 0, tm = 0, gr = 0, a0 = 0, a1 = 0, a2 = 0, W = 0, best = null, bestW = 0;
    for (let j = 0; j < cnt; j++) {
      const w = Math.exp(-(ds[j] - dmin) / soft);
      if (w < 0.01) continue;
      const p = ps[j], m = p.mat;
      g0 += m.reg[0] * w; g1 += m.reg[1] * w; g2 += m.reg[2] * w;
      cr += m.c.r * w; cg += m.c.g * w; cb += m.c.b * w; ro += m.rough * w; gl += m.glow * w; tm += m.team * w; gr += m.grain * w;
      a1 += p.anim[1] * w; a2 += p.anim[2] * w; W += w;
      if (w > bestW && p.anim[1] !== 0) { bestW = w; best = p; }
    }
    W = W || 1;
    g0 /= W; g1 /= W; g2 /= W;
    cr /= W; cg /= W; cb /= W; ro /= W; gl /= W; tm /= W; gr /= W; a1 /= W; a2 /= W;
    if (best) a0 = best.anim[0];
    for (const p of subs) {
      if (p.f(x, y, z) < h * 1.2) { const m = p.mat; cr = m.c.r; cg = m.c.g; cb = m.c.b; ro = m.rough; gl = m.glow; tm = m.team; g0 = m.reg[0]; g1 = m.reg[1]; g2 = m.reg[2]; }
    }
    let occ = 0;
    for (let s = 1; s <= 3; s++) {
      const t = aoStep * s;
      const qx = x + gx * t, qy = y + gy * t, qz = z + gz * t;
      occ += Math.max(0, t - evalList(mesh.blockAt(qx, qy, qz), qx, qy, qz)) / t / s;
    }
    const ao = Math.max(0.22, 1 - occ * 0.72);
    const s = 1 / size;
    const no = 1 + (fbm(x * s * 16, y * s * 16, z * s * 16) - 0.5) * gr * 2.2 + (noise3(x * s * 47, y * s * 47, z * s * 47) - 0.5) * gr;
    const k = ao * no;
    color[i * 3] = cr * k; color[i * 3 + 1] = cg * k; color[i * 3 + 2] = cb * k;
    // leathery / ridged displacement applied after meshing, with a perturbed normal to match
    if (rough) {
      const q = s * 26, a = rough * size * 0.014;
      const dn = fbm(x * q, y * q, z * q) - 0.5;
      const ee = 0.25;
      const nx_ = fbm(x * q + ee, y * q, z * q) - 0.5 - dn, ny_ = fbm(x * q, y * q + ee, z * q) - 0.5 - dn, nz_ = fbm(x * q, y * q, z * q + ee) - 0.5 - dn;
      const sl = rough * 1.5;
      x += gx * dn * a; y += gy * dn * a; z += gz * dn * a;
      gx -= nx_ * sl; gy -= ny_ * sl; gz -= nz_ * sl;
      l = len3(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    }
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    normal[i * 3] = gx; normal[i * 3 + 1] = gy; normal[i * 3 + 2] = gz;
    anim[i * 4] = a0; anim[i * 4 + 1] = a1; anim[i * 4 + 2] = a2; anim[i * 4 + 3] = tm;
    surf[i * 2] = ro; surf[i * 2 + 1] = gl;
    reg[i * 3] = g0; reg[i * 3 + 1] = g1; reg[i * 3 + 2] = g2;
  }
  mesh.normal = normal; mesh.color = color; mesh.anim = anim; mesh.surf = surf; mesh.reg = reg;
}

// ---------- swept tubes ----------
function buildTube({ ctrl, radii, o }) {
  const seg = o.seg || Math.max(3, (ctrl.length - 1) * 3), sides = o.sides || 5;
  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => V(p[0], p[1], p[2])), false, 'centripetal', 0.5);
  const frames = curve.computeFrenetFrames(seg, false);
  const mat = o.mat || MAT.chitin, mat2 = o.mat2 || mat, from = o.from ?? 0.6;
  const a = o.anim || [0, 0, 0], at = o.animTip || a;
  const position = [], normal = [], color = [], anim = [], surf = [], index = [], reg = [];
  const col = new THREE.Color();
  const size = curve.getLength() || 1;
  const push = (p, n, t, shadeK) => {
    position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z);
    const u = Math.max(0, Math.min(1, (t - from) / 0.18 + 0.5));
    const m = u > 0.5 ? mat2 : mat;
    col.copy(mat.c).lerp(mat2.c, u);
    const no = 1 + (fbm(p.x * 13, p.y * 13, p.z * 13) - 0.5) * m.grain * 2.2;
    const k = no * shadeK * (0.6 + 0.4 * Math.min(1, t / 0.22));
    color.push(col.r * k, col.g * k, col.b * k);
    // weights ease in along the limb so the root stays welded to the body
    const w = Math.pow(t, o.ease ?? 0.8);
    anim.push(a[0], a[1] + (at[1] - a[1]) * w, a[2] + (at[2] - a[2]) * w, m.team);
    surf.push(m.rough, m.glow);
    for (let i = 0; i < 3; i++) reg.push(mat.reg[i] + (mat2.reg[i] - mat.reg[i]) * u);
  };
  const p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
  const rings = seg + 1;
  for (let i = 0; i < rings; i++) {
    const t = i / seg;
    curve.getPointAt(t, p);
    let r = profile(radii, t);
    if (o.rib) r *= i % 2 ? 1 + o.rib : 1 - o.rib * 0.5;
    if (o.knuckle && (i % o.knuckle) === 0 && i && i < seg) r *= 1.35;
    for (let s = 0; s < sides; s++) {
      const ang = s / sides * Math.PI * 2;
      n.copy(frames.normals[i]).multiplyScalar(Math.cos(ang)).addScaledVector(frames.binormals[i], Math.sin(ang));
      if (o.flat) { n.y *= o.flat; }
      q.copy(p).addScaledVector(n, r);
      n.normalize();
      push(q, n, t, 0.85 + 0.2 * Math.max(-0.6, n.y) + (o.rib && !(i % 2) ? -0.15 : 0));
    }
  }
  for (let i = 0; i < seg; i++) for (let s = 0; s < sides; s++) {
    const a0 = i * sides + s, a1 = i * sides + (s + 1) % sides, b0 = a0 + sides, b1 = a1 + sides;
    index.push(a0, a1, b0, a1, b1, b0);
  }
  for (const end of [0, 1]) {
    const tan = frames.tangents[end ? seg : 0].clone().multiplyScalar(end ? 1 : -1);
    curve.getPointAt(end, p);
    p.addScaledVector(tan, profile(radii, end) * 0.9);
    const c = position.length / 3;
    push(p, tan, end, 0.95);
    const base = end ? seg * sides : 0;
    for (let s = 0; s < sides; s++) {
      const x = base + s, y = base + (s + 1) % sides;
      if (end) index.push(x, y, c); else index.push(y, x, c);
    }
  }
  return { position, normal, color, anim, surf, reg, index, size };
}

function merge(parts, paint) {
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.position.length / 3; ni += p.index.length; }
  const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), color = new Float32Array(nv * 3);
  const anim = new Float32Array(nv * 4), surf = new Float32Array(nv * 2), index = new Uint32Array(ni), reg = new Float32Array(nv * 3);
  let v = 0, i = 0;
  for (const p of parts) {
    position.set(p.position, v * 3); normal.set(p.normal, v * 3); color.set(p.color, v * 3);
    anim.set(p.anim, v * 4); surf.set(p.surf, v * 2); reg.set(p.reg, v * 3);
    for (let j = 0; j < p.index.length; j++) index[i++] = p.index[j] + v;
    v += p.position.length / 3;
  }
  if (paint) {
    const c = new THREE.Color();
    for (let j = 0; j < nv; j++) {
      c.fromArray(color, j * 3);
      paint(c, position[j * 3], position[j * 3 + 1], position[j * 3 + 2], normal[j * 3], normal[j * 3 + 1], normal[j * 3 + 2], surf, j);
      c.toArray(color, j * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aAnim', new THREE.BufferAttribute(anim, 4));
  g.setAttribute('aSurf', new THREE.BufferAttribute(surf, 2));
  g.setAttribute('aReg', new THREE.BufferAttribute(reg, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
