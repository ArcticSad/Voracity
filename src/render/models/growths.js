// What a lineage does to a body: at three evolutions every creature grows its mark, at six the mark is large.
// The growths join the creature's own mesh, each welded to the skin under it, so they walk and strike with it.
import * as THREE from 'three';
import { MAT } from '../sdf.js';
import { traitsOf, lineages } from '../../config/boons.js';

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const tone = (hex, rough, glow, base = MAT.sac) => ({ ...base, c: new THREE.Color(hex), rough, glow, team: 0 });
const LOOK = {
  carapace: [MAT.bone, tone('#e6a23c', 0.35, 0.35, MAT.bone)], venom: [MAT.sac, tone('#6f9c14', 0.1, 0.35)], swarm: [MAT.claw, tone('#ff4a30', 0.4, 0.8, MAT.claw)],
  mind: [MAT.fleshT, tone('#1766c8', 0.05, 0.7)], bloom: [tone('#3d2430', 0.6, 0, MAT.stem), tone('#129a72', 0.45, 0.45)], helix: [MAT.strand, tone('#d560ff', 0.2, 1.3)],
};

/** The two strongest marks a set of evolutions has earned, as a key: 'carapace2+mind1', or ''. */
export function markOf(ids = []) {
  const tier = {}, n = lineages(ids);
  for (const t of traitsOf(ids)) tier[t.family] = t.tier;
  return Object.keys(tier).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1)).slice(0, 2).sort().map((f) => f + tier[f]).join('+');
}

/** Places on the skin: along the spine and down one flank (mirrored by the caller). */
function skin(g) {
  const p = g.attributes.position, nr = g.attributes.normal, an = g.attributes.aAnim, rg = g.attributes.aReg, last = g.userData.nHi ?? p.count;
  let x0 = 9, x1 = -9;
  for (let i = 0; i < last; i++) if (an.getY(i) < 0.12 && an.getY(i) > -0.12) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); }
  const long = x1 - x0;
  const pick = (t, score) => {
    const x = x0 + long * t;
    let best = -1, top = -1e9;
    for (let i = 0; i < last; i++) {
      if (Math.abs(p.getX(i) - x) > long * 0.05 || Math.abs(an.getY(i)) > 0.2 || rg.getY(i) > 0.3) continue; // never on a limb or a spine
      const s = score(i);
      if (s > top) { top = s; best = i; }
    }
    if (best < 0) return null;
    return { at: new THREE.Vector3().fromBufferAttribute(p, best), n: new THREE.Vector3().fromBufferAttribute(nr, best).normalize(), anim: [an.getX(best), an.getY(best), an.getZ(best)] };
  };
  return {
    size: Math.min(1.5, long * 0.5),
    spine: (t) => { const s = pick(t, (i) => p.getY(i) - Math.abs(p.getZ(i)) * 2.5); if (s) { s.at.z = 0; s.n.z = 0; s.n.addScaledVector(UP, 0.6).normalize(); } return s; },
    flank: (t) => pick(t, (i) => (nr.getY(i) < 0.1 || p.getZ(i) < 0.02 ? -9 : -Math.abs(nr.getY(i) - 0.62) + p.getY(i) * 0.3)),
  };
}

function kit() {
  const a = { position: [], normal: [], color: [], aAnim: [], aSurf: [], aReg: [] }, index = [];
  const vert = (v, n, m, m2, u, anim) => {
    a.position.push(v.x, v.y, v.z); a.normal.push(n.x, n.y, n.z);
    const c = m.c.clone().lerp(m2.c, u);
    a.color.push(c.r, c.g, c.b); a.aAnim.push(...anim, 0);
    a.aSurf.push(m.rough + (m2.rough - m.rough) * u, m.glow + (m2.glow - m.glow) * u);
    for (let i = 0; i < 3; i++) a.aReg.push(m.reg[i] + (m2.reg[i] - m.reg[i]) * u);
  };
  /** a tube through points with a radius at each, coloured from one material to the other */
  const tube = (pts, radii, [m, m2], anim, sides = 5) => {
    const base = a.position.length / 3, side = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
    pts.forEach((p, i) => {
      dir.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      side.set(0.31, 0.2, 0.93).cross(dir).normalize(); up.copy(dir).cross(side);
      for (let s = 0; s < sides; s++) {
        const w = s / sides * TAU;
        n.copy(side).multiplyScalar(Math.cos(w)).addScaledVector(up, Math.sin(w));
        vert(v.copy(p).addScaledVector(n, radii[i]), n, m, m2, i / (pts.length - 1), Array.isArray(anim[0]) ? anim[i] : anim);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < sides; s++) {
      const p = base + i * sides + s, q = base + i * sides + (s + 1) % sides;
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  };
  const ball = (c, r, [m, m2], anim) => {
    const g = new THREE.IcosahedronGeometry(1, 1), base = a.position.length / 3, n = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < g.attributes.position.count; i++) {
      n.fromBufferAttribute(g.attributes.position, i);
      vert(v.copy(c).addScaledVector(n, r), n, m, m2, 0.5 + 0.5 * n.y, anim); index.push(base + i);
    }
    g.dispose();
  };
  return { a, index, tube, ball };
}

const along = (s, k, lean = 0, side = 0) => s.at.clone().addScaledVector(s.n, k).add(new THREE.Vector3(lean, 0, side));
const mirrored = (s) => ({ at: s.at.clone().setZ(-s.at.z), n: s.n.clone().setZ(-s.n.z), anim: s.anim });
const pair = (s) => (s ? [s, mirrored(s)] : []);

const GROW = {
  // a row of bone blades down the back
  carapace(k, on, S, big, mat) {
    const n = big ? 6 : 4;
    for (let i = 0; i < n; i++) {
      const s = on.spine(0.14 + 0.56 * i / (n - 1)), h = S * (big ? 0.5 : 0.3) * (0.65 + 0.35 * Math.sin((i + 0.6) / n * Math.PI));
      if (s) k.tube([along(s, -0.05 * S), along(s, h * 0.55, -h * 0.12), along(s, h, -h * 0.5)], [h * 0.26, h * 0.17, 0.004], mat, s.anim, 5);
    }
  },
  // swollen sacs on the hips
  venom(k, on, S, big, mat) {
    for (const [t, r] of big ? [[0.14, 0.13], [0.27, 0.18], [0.42, 0.14], [0.55, 0.09]] : [[0.2, 0.11], [0.35, 0.13]]) for (const s of pair(on.flank(t))) k.ball(along(s, r * S * 0.1), r * S, mat, s.anim);
  },
  // red bristles everywhere
  swarm(k, on, S, big, mat) {
    const n = big ? 9 : 6, len = S * (big ? 0.5 : 0.34);
    for (let i = 0; i < n; i++) {
      const t = 0.1 + 0.66 * i / (n - 1), f = on.flank(t), c = on.spine(t);
      for (const s of [...pair(f), ...(c ? [c] : [])]) k.tube([along(s, -0.03 * S), along(s, len * 0.6, -len * 0.25), along(s, len, -len * 0.75)], [S * 0.035, S * 0.022, 0.003], mat, s.anim, 3);
    }
  },
  // eyes on stalks above the head
  mind(k, on, S, big, mat) {
    for (const [t, h, r] of big ? [[0.8, 0.42, 0.075], [0.66, 0.56, 0.095], [0.5, 0.42, 0.065]] : [[0.72, 0.4, 0.075]]) for (const s of pair(on.flank(t))) {
      const side = Math.sign(s.at.z) * S * 0.1, tip = s.at.clone().add(new THREE.Vector3(S * 0.08, h * S, side));
      k.tube([along(s, -0.04 * S), s.at.clone().add(new THREE.Vector3(-S * 0.06, h * S * 0.55, side * 1.4)), tip], [S * 0.05, S * 0.03, S * 0.025], [mat[0], mat[1]], s.anim, 4);
      k.ball(tip, r * S, [mat[1], mat[1]], s.anim);
    }
  },
  // rosettes of fronds
  bloom(k, on, S, big, mat) {
    const at = big ? [0.2, 0.42, 0.62] : [0.32], leaves = big ? 6 : 5, len = S * (big ? 0.27 : 0.25);
    for (const t of at) for (const s of [on.spine(t), ...(big ? pair(on.flank(t + 0.08)) : [])].filter(Boolean)) {
      const x = new THREE.Vector3(1, 0, 0).cross(s.n).normalize(), y = s.n.clone().cross(x);
      for (let i = 0; i < leaves; i++) {
        const w = i / leaves * TAU + t * 5, out = x.clone().multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w));
        k.tube([along(s, -0.02 * S), along(s, len * 0.5).addScaledVector(out, len * 0.45), along(s, len * 0.45).addScaledVector(out, len)], [S * 0.03, S * 0.075, 0.004], mat, s.anim, 4);
      }
      k.ball(along(s, len * 0.25), S * 0.07, [mat[1], mat[1]], s.anim);
    }
  },
  // a double strand wound along the back
  helix(k, on, S, big, mat) {
    const N = 18, turns = big ? 2.5 : 1.75, r = S * (big ? 0.21 : 0.14), path = [];
    for (let i = 0; i <= 6; i++) { const s = on.spine(0.1 + 0.66 * i / 6); if (s) path.push(s); }
    if (path.length < 3) return;
    const curve = new THREE.CatmullRomCurve3(path.map((s) => along(s, r * 0.9))), animAt = (u) => path[Math.min(path.length - 1, Math.round(u * (path.length - 1)))].anim;
    const strand = (off) => Array.from({ length: N + 1 }, (_, i) => { const w = i / N * turns * TAU + off; return curve.getPointAt(i / N).add(new THREE.Vector3(0, Math.sin(w) * r, Math.cos(w) * r)); });
    const A = strand(0), B = strand(Math.PI), anims = A.map((_, i) => animAt(i / N)), thick = S * (big ? 0.034 : 0.026);
    for (const line of [A, B]) k.tube(line, line.map((_, i) => thick * (i === 0 || i === N ? 0.3 : 1)), [mat[1], mat[1]], anims, 4);
    for (let i = 1; i < N; i += 2) k.tube([A[i], B[i]], [thick * 0.6, thick * 0.6], [MAT.bone, MAT.bone], anims[i], 3);
  },
};

/** The creature's geometry with the growths of a mark joined to both levels of detail. */
export function withGrowths(geometry, mark) {
  if (!mark) return geometry;
  const on = skin(geometry), k = kit();
  for (const part of mark.split('+')) { const f = part.slice(0, -1); GROW[f](k, on, on.size, part.endsWith('2'), LOOK[f]); }
  const g = new THREE.BufferGeometry(), nv = geometry.attributes.position.count;
  for (const [name, x] of Object.entries(geometry.attributes)) {
    const data = new x.array.constructor(x.array.length + k.a[name].length);
    data.set(x.array); data.set(k.a[name], x.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(data, x.itemSize, x.normalized));
  }
  const old = geometry.index.array, extra = k.index.map((i) => i + nv), [hi, lo] = geometry.userData.ranges ?? [[0, old.length], [0, 0]];
  const index = new Uint32Array(old.length + extra.length * 2);
  index.set(old.subarray(hi[0], hi[0] + hi[1])); index.set(extra, hi[1]);
  index.set(old.subarray(lo[0], lo[0] + lo[1]), hi[1] + extra.length); index.set(extra, hi[1] + extra.length + lo[1]);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.userData.ranges = [[0, hi[1] + extra.length], [hi[1] + extra.length, lo[1] + extra.length]];
  g.setDrawRange(...g.userData.ranges[0]);
  return g;
}
