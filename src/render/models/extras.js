// Small shared shapes: birth sac, vein plug, matter lumps, and vein dressing (irregular girth, rootlets).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sculpt, MAT, noise3 } from '../sdf.js';

/** a lumpy bud of six petals, radius 1; aAnim = (petal azimuth, -1 = petal flag, height 0..1, team) */
export function sacGeometry() {
  const PETALS = 6, AZ = 7, EL = 9;
  const position = [], color = [], anim = [], surf = [], reg = [], index = [];
  const skin = new THREE.Color(0x8a4038), inner = new THREE.Color(0x4a0e0c), vein = new THREE.Color(0x3a1018), pale = new THREE.Color(0xb8806a), c = new THREE.Color();
  for (let p = 0; p < PETALS; p++) {
    const mid = (p + 0.5) / PETALS * Math.PI * 2;
    for (const layer of [0, 1]) {
      const base = position.length / 3;
      for (let j = 0; j <= EL; j++) for (let i = 0; i <= AZ; i++) {
        const t = j / EL, u = i / AZ - 0.5;
        const a = mid + u * Math.PI * 2 / PETALS * (1 + 0.02 * t);
        const el = t * Math.PI * 0.5;
        const lump = 1 + (noise3(Math.cos(a) * 2.3 + 5, t * 4, Math.sin(a) * 2.3) - 0.5) * 0.34;
        const r = Math.cos(el) * (1 + 0.2 * Math.sin(t * Math.PI)) * lump * (layer ? 0.86 : 1);
        position.push(Math.cos(a) * r, Math.sin(el) * 1.25 * (layer ? 0.86 : 1) + Math.max(0, t - 0.85) * 1.2 - 0.04, Math.sin(a) * r);
        const v = noise3(Math.cos(a) * 6, t * 9, Math.sin(a) * 6);
        if (layer) c.copy(inner).lerp(pale, t * 0.25);
        else {
          c.copy(skin).lerp(pale, Math.max(0, v - 0.5) * 1.6);
          if (Math.abs(v - 0.5) < 0.07) c.lerp(vein, 0.75);
          if (Math.abs(u) > 0.42) c.lerp(vein, 0.6);
          c.multiplyScalar(0.55 + 0.55 * Math.min(1, t * 2));
        }
        color.push(c.r, c.g, c.b);
        anim.push(mid, -1, t, 0);
        surf.push(layer ? 0.75 : 0.4, 0);
        reg.push(0, 0, layer ? 0 : 0.2);
      }
      for (let j = 0; j < EL; j++) for (let i = 0; i < AZ; i++) {
        const q = base + j * (AZ + 1) + i, n = q + AZ + 1;
        if (layer) index.push(q, q + 1, n, q + 1, n + 1, n);
        else index.push(q, n, q + 1, q + 1, n, n + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  const set = (name, data, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  set('position', position, 3); set('color', color, 3); set('aAnim', anim, 4); set('aSurf', surf, 2); set('aReg', reg, 3);
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** sucker joint from a vein's tile edge into whatever organ sits beyond it (+X) */
export function plugGeometry() {
  const s = new Sculpt();
  s.tube([[0.38, 0.05, 0], [0.62, 0.075, 0], [0.82, 0.13, 0], [0.98, 0.18, 0]], [0.165, 0.15, 0.17, 0.2], { mat: MAT.pale, sides: 10, seg: 9, rib: 0.11 });
  s.tube([[0.72, 0.1, 0], [0.82, 0.13, 0], [0.91, 0.16, 0]], [0.17, 0.25, 0.19], { mat: MAT.fleshT, sides: 10, seg: 5, rib: 0.1 });
  for (const z of [1, -1]) {
    s.tube([[0.8, 0.14, 0.18 * z], [0.95, 0.08, 0.32 * z], [1.08, -0.02, 0.36 * z]], [0.06, 0.038, 0.006], { mat: MAT.flesh, sides: 5, seg: 6 });
  }
  const g = s.build({ tris: 500 });
  along(g, p => p.x);
  return g;
}

const along = (g, f) => {
  const P = g.attributes.position, A = g.attributes.aAnim, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) A.setXYZ(i, f(v.fromBufferAttribute(P, i)), 0, 0);
};

/**
 * Vary the girth of a vein piece (ends stay standard so pieces join), grow rootlets off it, and store in
 * aAnim.x how far along the piece each vertex lies (0 entry, 1 exit) for the travelling bulge.
 */
export function dressVein(g, shape) {
  const P = g.attributes.position, p = new THREE.Vector3();
  const corner = shape === 'corner';
  const sOf = v => corner ? THREE.MathUtils.clamp(Math.atan2(v.x + 0.5, 0.5 - v.z) / (Math.PI / 2), 0, 1) : v.x + 0.5;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    const s = THREE.MathUtils.clamp(sOf(p), 0, 1);
    const window = Math.sin(Math.PI * s);
    const k = 1 + window * (noise3(p.x * 6 + 3, p.z * 6, corner ? 2 : 0) - 0.42) * 0.55;
    // distance from the centre line decides the direction to swell in
    if (corner) {
      const dx = p.x + 0.5, dz = p.z - 0.5, r = Math.hypot(dx, dz) || 1;
      const cr = 0.5 + (r - 0.5) * k;
      p.x = -0.5 + dx / r * cr; p.z = 0.5 + dz / r * cr;
    } else p.z *= k;
    p.y = 0.05 + (p.y - 0.05) * k;
    P.setXYZ(i, p.x, p.y, p.z);
  }
  along(g, sOf);
  addRootlets(g, shape, sOf);
  // how far each point lies to the right of the flow: lets the shader wind strands round the hose
  const A = g.attributes.aAnim, Q = g.attributes.position;
  for (let i = 0; i < Q.count; i++) A.setY(i, corner ? 0.5 - Math.hypot(Q.getX(i) + 0.5, Q.getZ(i) - 0.5) : Q.getZ(i));
  g.computeBoundingSphere();
}

// thin tapered roots, appended to both levels' index ranges (they only exist in the near one)
function addRootlets(g, shape, sOf) {
  const roots = shape === 'stub' ? [[-0.3, 1]] : [[-0.22, 1], [0.2, -1]];
  const s = new Sculpt();
  for (const [x, side] of roots) {
    let bx = x, bz = 0, nx = 0, nz = side;
    if (shape === 'corner') {
      const a = (x + 0.5) * Math.PI / 2;
      bx = -0.5 + Math.sin(a) * 0.5; bz = 0.5 - Math.cos(a) * 0.5;
      nx = Math.sin(a) * side; nz = -Math.cos(a) * side;
    }
    const at = (d, y, skew) => [bx + nx * d - nz * skew, y, bz + nz * d + nx * skew];
    s.tube([at(0.08, 0.05, 0), at(0.2, 0.012, 0.09), at(0.32, -0.002, 0.04), at(0.46, -0.035, 0.16)], [0.055, 0.032, 0.02, 0.004], { mat: MAT.flesh, mat2: MAT.chitin, sides: 4, seg: 6 });
  }
  const extra = s.build({});
  along(extra, sOf);
  const nv = g.attributes.position.count, ne = extra.attributes.position.count;
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], b = extra.attributes[name];
    const data = new Float32Array((nv + ne) * a.itemSize);
    data.set(a.array); data.set(b.array, nv * a.itemSize);
    g.setAttribute(name, new THREE.BufferAttribute(data, a.itemSize));
  }
  const [[, hn], [ls, ln]] = g.userData.ranges;
  const old = g.index.array, ex = extra.index.array;
  const index = new Uint32Array(old.length + ex.length);
  index.set(old.subarray(0, hn));
  for (let i = 0; i < ex.length; i++) index[hn + i] = ex[i] + nv;
  index.set(old.subarray(ls, ls + ln), hn + ex.length);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData = { ranges: [[0, hn + ex.length], [hn + ex.length, ln]] };
  g.setDrawRange(0, hn + ex.length);
}

/** a soft irregular gobbet of matter, radius about 1 */
export function lumpGeometry() {
  const ico = new THREE.IcosahedronGeometry(1, 2);
  ico.deleteAttribute('uv');
  ico.deleteAttribute('normal');
  const g = mergeVertices(ico);
  const P = g.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    const k = 0.66 + noise3(p.x * 1.7 + 4, p.y * 1.7, p.z * 1.7) * 0.7 + (noise3(p.x * 4, p.y * 4 + 2, p.z * 4) - 0.5) * 0.25;
    P.setXYZ(i, p.x * k, p.y * k, p.z * k);
  }
  g.computeVertexNormals();
  return g;
}
