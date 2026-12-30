// Card and page art: living models and glowing DNA, rendered once each and kept as pictures.
import * as THREE from 'three';
import { studioRenderer, modelGroup } from './models.js';

export const GENE = {
  swarm: ['#ff4a30', '#ffb08a'], carapace: ['#e6a23c', '#fff0c4'], venom: ['#9bd62c', '#eeff9e'],
  mind: ['#4aa4ff', '#c9e4ff'], bloom: ['#35d6a2', '#d2ffe9'], helix: ['#d560ff', '#ffd0fa'],
};
const BASES = ['#ff6a4a', '#ffd25e', '#5ad1ff', '#8ff07a'];
const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashOf = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** Follow a centre line and wind two strands around it. path(t) -> Vector3, t in 0..1. */
export function doubleHelix({ path, turns = 4, radius = 0.5, tube = 0.09, color, accent, rungs = 12, glow = 1, minor = 0.62, gap = null, r, up: tilt = [0.12, 1, 0.2], twin = null }) {
  const group = new THREE.Group();
  const N = Math.round(turns * 28);
  const frames = [];
  const up = new THREE.Vector3(...tilt).normalize();
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = path(t), n = path(Math.min(1, t + 0.004)).sub(path(Math.max(0, t - 0.004))).normalize();
    const s = new THREE.Vector3().crossVectors(n, up).normalize(), u = new THREE.Vector3().crossVectors(s, n).normalize();
    frames.push({ c, s, u });
  }
  const point = (i, off) => {
    const f = frames[Math.max(0, Math.min(N, i))], a = (i / N) * turns * TAU + off;
    const open = gap ? 1 + 1.1 * Math.exp(-(((i / N) - gap) ** 2) / 0.008) : 1;
    return f.c.clone().addScaledVector(f.s, Math.cos(a) * radius * open).addScaledVector(f.u, Math.sin(a) * radius * open);
  };
  for (const [off, col] of [[0, color], [TAU * minor * 0.72, twin ?? accent]]) {
    const own = off && twin ? twin : color;
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: Math.floor(N / 2) + 1 }, (_, i) => point(i * 2, off)));
    const deep = new THREE.Color(col).lerp(new THREE.Color(own), 0.55).multiplyScalar(0.42);
    const mat = new THREE.MeshPhysicalMaterial({ color: deep, emissive: own, emissiveIntensity: 0.16 * glow, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 });
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, N * 2, tube, 9), mat));
  }
  const total = Math.round(turns * rungs), half = new THREE.CylinderGeometry(tube * 0.52, tube * 0.52, 1, 7), ball = new THREE.SphereGeometry(tube * 1.42, 12, 10);
  const barMat = new THREE.MeshStandardMaterial({ roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0 });
  // colour carries the glow: lit colours straight from the four letters
  const bars = new THREE.InstancedMesh(half, new THREE.MeshBasicMaterial({ toneMapped: false }), total * 2);
  const balls = new THREE.InstancedMesh(ball, new THREE.MeshPhysicalMaterial({ color: twin ? '#ffffff' : new THREE.Color(color).multiplyScalar(0.5), emissive: color, emissiveIntensity: twin ? 0 : 0.22 * glow, roughness: 0.3, clearcoat: 1 }), total * 2);
  barMat.dispose();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), tint = new THREE.Color();
  for (let k = 0; k < total; k++) {
    const i = Math.round(((k + 0.5) / total) * N), a = point(i, 0), b = point(i, TAU * minor * 0.72);
    const split = gap && Math.abs(i / N - gap) < 0.09 ? 0.3 : 0.5;
    const letter = Math.floor(r() * 4);
    for (const [end, other, w, j] of [[a, b, letter, 0], [b, a, letter ^ 1, 1]]) {
      const mid = end.clone().lerp(other, split), len = mid.distanceTo(end);
      q.setFromUnitVectors(Y, mid.clone().sub(end).normalize());
      m.compose(end.clone().lerp(mid, 0.5), q, new THREE.Vector3(1, len, 1));
      bars.setMatrixAt(k * 2 + j, m);
      bars.setColorAt(k * 2 + j, col.set(BASES[w]).lerp(tint.set(twin ? (j ? twin : color) : w & 1 ? accent : color), 0.68).multiplyScalar((w & 2 ? 0.75 : 0.42) * glow));
      m.compose(end, q, new THREE.Vector3(1, 1, 1));
      balls.setMatrixAt(k * 2 + j, m);
      if (twin) balls.setColorAt(k * 2 + j, col.set(j ? twin : color).multiplyScalar(1.1));
    }
  }
  group.add(bars, balls);
  return group;
}

const line = (a, b, wave = 0, k = 0) => (t) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, Math.sin(t * 5 + k) * wave, Math.cos(t * 4 + k) * wave));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function disposeTree(o) {
  o.traverse((c) => { c.geometry?.dispose(); (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m?.dispose?.()); });
}

/** Render a group to a fresh 2D canvas. */
function shoot(group, { w, h, color, accent, cam = [0, 0, 7.4], look = [0, 0, 0], fov = 30, key = 3.6, exposure = 1.2, rim = 5 }) {
  const { renderer } = studioRenderer();
  renderer.setSize(w, h, false);
  const before = renderer.toneMappingExposure;
  renderer.toneMappingExposure = exposure;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xbfcaff, 0x2a120c, 0.8));
  const k = new THREE.DirectionalLight(0xffe2bd, key); k.position.set(-2.5, 4, 4); scene.add(k);
  const a = new THREE.DirectionalLight(color, rim); a.position.set(4, 1.5, -3); scene.add(a);
  const b = new THREE.DirectionalLight(accent, rim * 0.6); b.position.set(-4, -1, -3); scene.add(b);
  scene.add(group);
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.1, 100);
  camera.position.set(...cam);
  camera.lookAt(...look);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  out.getContext('2d').drawImage(renderer.domElement, 0, 0, w, h);
  scene.remove(group);
  disposeTree(group);
  renderer.toneMappingExposure = before;
  return out;
}

const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r ** (1 / 2.2) * 255)},${Math.round(c.g ** (1 / 2.2) * 255)},${Math.round(c.b ** (1 / 2.2) * 255)},${a})`; };

function backdrop(g, w, h, color, accent, r, { cx = 0.5, cy = 0.46, dark = '#090408' } = {}) {
  g.fillStyle = dark;
  g.fillRect(0, 0, w, h);
  const wash = g.createRadialGradient(w * cx, h * cy, 0, w * cx, h * cy, Math.max(w, h) * 0.75);
  wash.addColorStop(0, rgba(color, 0.42)); wash.addColorStop(0.45, rgba(color, 0.13)); wash.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  // the gel: faint sequencing lanes behind everything
  const lanes = Math.round(w / 34);
  for (let i = 0; i < lanes; i++) for (let y = r() * 14; y < h; y += 7 + r() * 22) {
    g.fillStyle = rgba(accent, 0.02 + r() * 0.055);
    g.fillRect((i + 0.18) * (w / lanes), y, (w / lanes) * 0.64, 1.5 + r() * 3.5);
  }
}
function motes(g, w, h, color, r, n) {
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, s = (0.6 + r() ** 3 * 5) * (h / 420), a = 0.15 + r() * 0.5;
    const d = g.createRadialGradient(x, y, 0, x, y, s * 3);
    d.addColorStop(0, rgba(color, a)); d.addColorStop(0.3, rgba(color, a * 0.35)); d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d;
    g.fillRect(x - s * 3, y - s * 3, s * 6, s * 6);
  }
  g.globalCompositeOperation = 'source-over';
}
/** lay a render down with light spilling from its bright parts */
function lay(g, img, { blur = 0, bloom = 0.8, alpha = 1, size = 1 } = {}) {
  const w = g.canvas.width, h = g.canvas.height, u = (h / 420) * size;
  g.globalAlpha = alpha;
  if (blur) g.filter = `blur(${blur * u}px)`;
  g.drawImage(img, 0, 0, w, h);
  g.filter = 'none';
  if (bloom) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * bloom;
    g.filter = `brightness(.72) contrast(1.9) blur(${11 * u}px)`;
    g.drawImage(img, 0, 0, w, h);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = 1;
}
function vignette(g, w, h, strength = 0.75) {
  const v = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.32, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(4,1,3,${strength})`);
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

const cache = new Map();
const keep = (key, make) => { let v = cache.get(key); if (!v) cache.set(key, v = make()); return v; };
const canvas2d = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };

/** Where the bodies of a card stand, by how many there are. */
const STAND = {
  1: [[0, -0.1, 0, 2.25, 0]],
  2: [[-0.85, -0.3, 0.3, 1.6, 0.25], [1.0, 0.3, -1, 1.5, -0.5]],
  3: [[0, -0.5, 0.7, 1.5, 0], [-1.4, 0.45, -0.9, 1.2, 0.5], [1.4, 0.5, -0.9, 1.2, -0.4]],
  5: [[0, -0.75, 1, 1.35, 0.1], [-1.5, -0.2, 0, 1.05, 0.5], [1.55, -0.1, 0, 1.05, -0.4], [-0.75, 0.85, -1.3, 0.95, 0.3], [0.85, 0.95, -1.3, 0.95, -0.3]],
};

/** Small made things for plates that show no creature: relic(name) -> group about two across. */
const RELIC = {
  eye(M) {
    const g = new THREE.Group(), at = (m, z) => { m.position.z = z; return m; };
    g.add(ballOf(0.92, M.stone), at(ballOf(0.62, M.pale), 0.44), at(ballOf(0.36, M.hot), 0.8));
    const slit = at(ballOf(0.2, M.black), 1.03); slit.scale.set(0.35, 1.2, 0.6); g.add(slit);
    return g;
  },
  lips(M) {
    const g = new THREE.Group();
    const lip = (pts, r) => tubeOf(pts, r, M.black);
    g.add(lip([V(-1, 0, 0), V(-0.55, 0.42, 0.25), V(0, 0.26, 0.4), V(0.55, 0.42, 0.25), V(1, 0, 0)], (t) => 0.05 + 0.2 * Math.sin(t * Math.PI)));
    g.add(lip([V(-1, 0, 0), V(-0.5, -0.38, 0.28), V(0, -0.5, 0.4), V(0.5, -0.38, 0.28), V(1, 0, 0)], (t) => 0.05 + 0.25 * Math.sin(t * Math.PI)));
    for (let i = -3; i <= 3; i++) for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 7), M.pale); c.position.set(i * 0.19, s * (0.17 - Math.abs(i) * 0.012), 0.22); if (s > 0) c.rotation.z = Math.PI; g.add(c); }
    return g;
  },
  tongue(M) {
    const g = new THREE.Group();
    g.add(tubeOf([V(-0.9, 0.75, -0.3), V(-0.45, 0.62, 0.1), V(0.05, 0.1, 0.3), V(0.3, -0.5, 0.3), V(0.85, -0.7, 0.4)], (t) => 0.32 * (1 - t * 0.35) * Math.min(1, (1.02 - t) * 7), M.flesh));
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 28), M.gold); coin.position.set(0.52, -0.22, 0.56); coin.rotation.set(1.1, 0, -0.35); g.add(coin);
    return g;
  },
  fork(M) {
    const g = new THREE.Group();
    g.add(tubeOf([V(-1, 0.5, -0.3), V(-0.5, 0.45, 0), V(0, 0.02, 0.2)], (t) => 0.27 - t * 0.05, M.flesh));
    for (const s of [1, -1]) g.add(tubeOf([V(-0.05, 0.05, 0.18), V(0.35, -0.12 + s * 0.28, 0.3), V(0.75, -0.1 + s * 0.6, 0.35), V(1.05, 0.12 + s * 0.75, 0.2)], (t) => 0.2 * (1 - t * 0.93), M.flesh));
    return g;
  },
  bases(M, r) {
    const g = new THREE.Group();
    for (let i = 0; i < 8; i++) { const a = i * 2.4, q = 0.28 + i * 0.09, b = base(M, i, 0.62); b.position.set(Math.cos(a) * q, Math.sin(a) * q * 0.9, (r() - 0.5) * 0.9); b.rotation.set(r() * 3, r() * 3, r() * 3); g.add(b); }
    return g;
  },
  codon(M) {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) { const b = base(M, i, 1.35); b.position.set((i - 1) * 0.58, (i - 1) * 0.12, 0); b.rotation.z = -0.16; g.add(b); }
    return g;
  },
  bar(M) {
    const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.2, 8, 20), M.gold);
    g.add(b); for (const y of [-0.45, 0, 0.45]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.07, 10, 28), M.gold); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
    g.rotation.z = -0.55;
    return g;
  },
  orb(M) {
    const g = new THREE.Group();
    const a = ballOf(1, M.glass); g.add(a);
    for (let i = 0; i < 9; i++) { const b = ballOf(0.1 + (i % 3) * 0.06, M.hot); b.position.set(Math.cos(i * 2.4) * 0.5, Math.sin(i * 1.7) * 0.5, Math.sin(i * 2.4) * 0.5); g.add(b); }
    return g;
  },
  spur(M) {
    const g = new THREE.Group();
    g.add(tubeOf([V(-0.75, -0.75, 0), V(-0.6, 0.1, 0.1), V(0, 0.62, 0.15), V(0.95, 0.5, 0.2)], (t) => 0.34 * (1 - t * 0.97), M.pale));
    for (const t of [0, 1, 2]) { const k = new THREE.Mesh(new THREE.TorusGeometry(0.33 - t * 0.02, 0.07, 10, 26), M.flesh); k.position.set(-0.74 + t * 0.03, -0.72 + t * 0.2, t * 0.02); k.rotation.x = Math.PI / 2; g.add(k); }
    return g;
  },
};
const ballOf = (r, m) => new THREE.Mesh(new THREE.SphereGeometry(r, 36, 26), m);
function tubeOf(pts, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(pts), N = 60, S = 18, geo = new THREE.TubeGeometry(curve, N, 1, S), p = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= N; i++) { curve.getPointAt(i / N, c); const k = Math.max(0.004, radius(i / N)); for (let j = 0; j <= S; j++) { const n = i * (S + 1) + j; v.fromBufferAttribute(p, n).sub(c).multiplyScalar(k).add(c); p.setXYZ(n, v.x, v.y, v.z); } }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}
/** a loose rung: two letters end to end */
function base(M, i, len) {
  const g = new THREE.Group();
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, len / 2, 6, 14), M.letter(s > 0 ? i % 4 : (i % 4) ^ 1)); m.position.y = s * len * 0.27; g.add(m); }
  return g;
}
export const relicModel = (name, color, accent, size) => relic(name, color, accent, Math.random, size);
function relic(name, color, accent, r, size) {
  const wet = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2, ...o });
  const M = {
    stone: wet('#5b4c55', { roughness: 0.6 }), pale: wet('#e6d6b8'), black: wet('#160d14', { roughness: 0.18 }), flesh: wet('#a83a44'), gold: wet('#e0a030', { metalness: 0.55, roughness: 0.25, emissive: '#6a3c00', emissiveIntensity: 0.5 }),
    hot: wet(color, { emissive: color, emissiveIntensity: 0.25 }), glass: wet(color, { transparent: true, opacity: 0.38, emissive: color, emissiveIntensity: 0.12 }),
    letter: (i) => wet(BASES[i], { emissive: BASES[i], emissiveIntensity: 0.35 }),
  };
  const g = RELIC[name](M, r), out = new THREE.Group();
  g.scale.setScalar(size * 0.5); out.add(g);
  return out;
}

/**
 * A gene plate: a body or organ before a luminous strand.
 *   subject  model kind, or null for the strand alone      count  1, 2, 3 or 5 bodies
 *   form     'cross' | 'ring' | 'open' | 'column'          the strand's shape
 */
export function genePlate({ subject = null, count = 1, color, accent, seed = 1, w = 460, h = 380, form = 'cross', behind = null, team = color, zoom = 1, twin = null }) {
  return keep(['plate', subject, count, color, seed, w, h, form, behind, zoom, twin].join(), () => {
    const r = rng(seed), g = canvas2d(w, h);
    backdrop(g, w, h, color, accent, r);
    if (twin) { const t = g.createLinearGradient(w * 0.45, 0, w, h * 0.3); t.addColorStop(0, 'rgba(0,0,0,0)'); t.addColorStop(1, rgba(twin, 0.4)); g.fillStyle = t; g.fillRect(0, 0, w, h); }
    const side = r() < 0.5 ? 1 : -1, ratio = w / h;
    // far strands, out of focus
    const far = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const y = (r() - 0.5) * 3.4, tilt = (r() - 0.5) * 3;
      far.add(doubleHelix({ path: line(V(-5, y - tilt, -5 - i * 2), V(5, y + tilt, -4 - i * 2), 0.3, i), turns: 5, radius: 0.62, tube: 0.1, color, accent, twin, rungs: 9, glow: 0.55, r }));
    }
    lay(g, shoot(far, { w, h, key: 1.4, rim: 3, color, accent }), { blur: 5, bloom: 0.3, alpha: 0.6 });
    motes(g, w, h, accent, r, 26);
    if (behind) {
      const back = new THREE.Group();
      back.add(modelGroup(behind, { color: team, size: 2.5, yaw: 0.6, organ: true }));
      back.children[0].position.set(0, 0.9, -2.6);
      lay(g, shoot(back, { w, h, color, accent, exposure: 0.75 }), { blur: 2.4, bloom: 0.25, alpha: 0.8 });
    }
    // the strand itself
    const strand = new THREE.Group();
    const lone = !subject;
    if (form === 'ring') {
      strand.add(doubleHelix({ path: (t) => V(Math.cos(t * TAU) * 1.55, Math.sin(t * TAU) * 1.4, Math.sin(t * TAU + 1) * 0.55), turns: 9, radius: 0.25, tube: 0.055, color, accent, twin, rungs: 8, r }));
    } else if (form === 'column') {
      for (const x of [-1.75, 1.75]) strand.add(doubleHelix({ path: line(V(x, -3, -0.9), V(x * 1.05, 3, -1.2), 0.08, x), turns: 4, radius: 0.42, tube: 0.075, color, accent, twin, rungs: 10, r }));
    } else {
      const s = lone ? 1.25 : 1;
      strand.add(doubleHelix({
        path: line(V(-3.4 * side, -1.5 * s, lone ? 0.6 : -1.5), V(3.4 * side, 1.6 * s, lone ? -1.2 : -1.6), 0.14, r() * 5), turns: lone ? 2.9 : 3.8, radius: lone ? 0.82 : 0.62,
        tube: lone ? 0.13 : 0.095, color, accent, twin, rungs: lone ? 11 : 10, gap: form === 'open' ? 0.5 : null, r,
      }));
    }
    lay(g, shoot(strand, { w, h, color, accent, key: 1.5, rim: 3, cam: [0, 0, 7.6 / Math.min(1, ratio + 0.05)] }), { blur: lone || form === 'ring' ? 0 : 0.7, bloom: 0.95 });
    if (subject) {
      // a pool of dark so the body reads against the light
      const bodies = new THREE.Group();
      for (const [x, y, z, size, yaw] of STAND[count] ?? STAND[1]) {
        const b = subject.startsWith('~') ? relic(subject.slice(1), color, accent, r, size * zoom * (form === 'ring' ? 0.86 : 1)) : modelGroup(subject, { color: team, size: size * zoom * (form === 'ring' ? 0.66 : 1), yaw: yaw + (side > 0 ? 0 : 0.35), phase: r() });
        b.position.set(x, y, z);
        bodies.add(b);
      }
      const shot = shoot(bodies, { w, h, color, accent, cam: [0, 0.35, 7.6 / Math.min(1, ratio + 0.05)], exposure: 1.35 });
      g.shadowColor = 'rgba(5,1,3,.95)'; g.shadowBlur = 26 * (h / 380);
      g.drawImage(shot, 0, 0, w, h);
      g.shadowBlur = 0;
      lay(g, shot, { bloom: 0.3 });
    }
    motes(g, w, h, accent, r, 14);
    vignette(g, w, h, 0.6);
    return g.canvas.toDataURL('image/webp', 0.9);
  });
}

/** Wide pictures for the stops between battles. */
const SCENE = {
  titan: { c: '#ff7a3c', a: '#ffd9a0', bodies: [['behemoth', 0.3, -0.35, 0, 2.3, 0.5, 1.35]], strand: 'rise' },
  spores: { c: '#9d7bff', a: '#e6d4ff', bodies: [['fungus*', -2.7, -0.6, -0.6, 1.3], ['fungus*', 2.6, -0.5, -0.9, 1.6], ['mender', 0, -0.5, 0, 1.3], ['fungus*', 1.3, -0.9, 0.7, 0.7]], strand: 'haze' },
  husk: { c: '#8f9bb5', a: '#e4ecff', bodies: [['heart', 0, -0.25, 0, 1.9, 0.5]], strand: 'broken', dull: true },
  egg: { c: '#ffb347', a: '#fff0c0', egg: 1, bodies: [], strand: 'inside' },
  vent: { c: '#d8d23a', a: '#fbffb0', bodies: [['bilevat', 0, -0.4, 0, 1.5, 0.4], ['spire*', -2.8, -0.4, -1, 1.7], ['spire*', 2.9, -0.5, -1.2, 1.5]], strand: 'rise' },
  worm: { c: '#ff5f8f', a: '#ffd0de', bodies: [['weaver', 0, -0.25, 0, 1.7, 0.2]], strand: 'cross' },
  bones: { c: '#e2c48c', a: '#fff4d6', bodies: [['rib*', -2.2, -0.3, -0.4, 1.5], ['skull*', 0, -0.5, 0.4, 1.35], ['rib*', 2.2, -0.3, -0.5, 1.6], ['rib*', 0.4, 0.1, -2, 1.7]], strand: 'haze' },
  pool: { c: '#2fc4d8', a: '#c8fbff', bodies: [['cantor', 0, 0.35, 0, 1.25, 0.3]], strand: 'haze', mirror: true },
  helix: { c: '#d560ff', a: '#ffd0fa', bodies: [['boulder*', -2.6, -1.15, -0.4, 0.9], ['boulder*', 2.4, -1.1, -0.2, 0.7]], strand: 'tower' },
  eye: { c: '#5f8dff', a: '#dce6ff', bodies: [['mindreaver', 0, -0.15, 0, 1.75, 0.1]], strand: 'halo' },
  amber: { c: '#ff9d2e', a: '#ffe2a8', egg: 0.9, bodies: [['skitter', 0, -0.05, 0, 0.72, 0.4]], strand: 'halo' },
  feast: { c: '#e8503a', a: '#ffc3a0', bodies: [['gizzard', 0, -0.35, 0, 1.5, 0.3], ['skitter', -2.2, -0.7, 0.6, 0.7, 0.5], ['skitter', 2.2, -0.7, 0.5, 0.7, -2.4], ['skitter', 1.4, -0.9, 1.2, 0.6, -2.0]], strand: 'haze' },
  rest: { c: '#4a7dc9', a: '#bcd8ff', bodies: [['broodpit', 0, -0.3, 0, 1.6, 0.4]], strand: 'haze' },
  market: { c: '#f0c04a', a: '#fff2c0', bodies: [['ventricle', 0, 0, 0, 1.15, 0.4]], strand: 'halo' },
  splice: { c: '#38dcc0', a: '#d4fff6', bodies: [], strand: 'cut' },
};
export function sceneArt(name, seed = 1, w = 980, h = 340) {
  const S = SCENE[name] ?? SCENE.helix;
  return keep(['scene', name, seed, w, h].join(), () => {
    const r = rng(seed), g = canvas2d(w, h), color = S.c, accent = S.a;
    backdrop(g, w, h, color, accent, r, { cy: 0.4 });
    const cam = [0, 0.25, 7.2], far = new THREE.Group();
    for (let i = 0; i < 3; i++) far.add(doubleHelix({ path: line(V(-9, -1 + i * 1.4, -6 - i), V(9, 1.4 - i, -5 - i), 0.4, i * 2), turns: 8, radius: 0.6, tube: 0.09, color, accent, rungs: 8, glow: 0.5, r }));
    lay(g, shoot(far, { w, h, key: 1.4, rim: 3, color, accent, cam }), { blur: 5, bloom: 0.35, alpha: S.strand === 'haze' ? 0.8 : 0.45 });
    motes(g, w, h, accent, r, 40);
    const s = new THREE.Group(), H = (o) => s.add(doubleHelix({ color, accent, r, ...o }));
    if (S.strand === 'rise') for (const x of [-3.1, 3.3]) H({ path: line(V(x, -3, -1.4), V(x * 0.9, 3, -1.8), 0.15, x), turns: 4, radius: 0.45, tube: 0.075 });
    if (S.strand === 'cross') H({ path: line(V(-5.5, -1.2, -1), V(5.5, 1.3, -1.4), 0.2), turns: 6, radius: 0.6, tube: 0.09 });
    if (S.strand === 'broken') { H({ path: line(V(-6, -0.4, -0.8), V(-2, 0.9, -1), 0.1), turns: 2.6, radius: 0.5, tube: 0.08, glow: 0.7 }); H({ path: line(V(2.1, 0.4, -1), V(6, -0.6, -0.8), 0.1), turns: 2.6, radius: 0.5, tube: 0.08, glow: 0.7 }); }
    if (S.strand === 'tower') H({ path: line(V(-1.3, -3, 0), V(1.1, 3.4, -0.8), 0.12), turns: 2.7, radius: 0.95, tube: 0.15, rungs: 11, gap: 0.78 });
    if (S.strand === 'halo') H({ path: (t) => V(Math.cos(t * TAU) * 2.5, Math.sin(t * TAU) * 1.25 + 0.05, Math.sin(t * TAU) * -1.6 - 0.4), turns: 14, radius: 0.26, tube: 0.05, rungs: 7 });
    if (S.strand === 'cut') H({ path: line(V(-5.2, -0.3, 0), V(5.2, 0.4, -0.4), 0.2), turns: 4.6, radius: 0.85, tube: 0.12, rungs: 11, gap: 0.5 });
    if (s.children.length) lay(g, shoot(s, { w, h, color, accent, cam, key: 1.5, rim: 3 }), { blur: S.bodies.length ? 0.6 : 0, bloom: 0.95 });
    const b = new THREE.Group();
    for (const [kind, x, y, z, size, yaw = r() * 6, roll = 0] of S.bodies) {
      const m = modelGroup(kind, { color, size: size * 1.3, yaw, phase: r() });
      m.position.set(x, y, z);
      m.rotation.z = roll * 0.25;
      b.add(m);
    }
    if (S.strand === 'inside') b.add(doubleHelix({ path: line(V(-0.35, -0.85, 0), V(0.3, 0.85, 0), 0.05), turns: 2.2, radius: 0.34, tube: 0.06, color, accent, r }));
    if (b.children.length) {
      const shot = shoot(b, { w, h, color, accent, cam, exposure: S.dull ? 0.75 : 1.3 });
      if (S.mirror) {
        g.save(); g.globalAlpha = 0.4; g.filter = 'blur(2px)'; g.translate(0, h * 1.32); g.scale(1, -1); g.drawImage(shot, 0, 0, w, h); g.restore();
        g.fillStyle = rgba(accent, 0.35); g.fillRect(w * 0.22, h * 0.735, w * 0.56, 1.5);
      }
      if (S.dull) g.filter = 'saturate(.35)';
      g.shadowColor = 'rgba(5,1,3,.95)'; g.shadowBlur = 24;
      g.drawImage(shot, 0, 0, w, h);
      g.shadowBlur = 0; g.filter = 'none';
      lay(g, shot, { bloom: 0.3 });
    }
    if (S.egg) {
      const cx = w / 2, cy = h * 0.5, ry = h * 0.41 * S.egg, rx = ry * 0.8;
      g.globalCompositeOperation = 'lighter';
      const e = g.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, ry * 0.1, cx, cy, ry);
      e.addColorStop(0, rgba(accent, 0.3)); e.addColorStop(0.6, rgba(color, 0.16)); e.addColorStop(0.93, rgba(color, 0.5)); e.addColorStop(1, rgba(accent, 0.75));
      g.fillStyle = e;
      g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.lineCap = 'round'; g.filter = 'blur(2px)';
      g.beginPath(); g.ellipse(cx, cy, rx * 0.8, ry * 0.84, 0, 3.5, 4.4); g.stroke();
      g.filter = 'none'; g.globalCompositeOperation = 'source-over';
    }
    motes(g, w, h, accent, r, 22);
    vignette(g, w, h, 0.7);
    return g.canvas.toDataURL('image/webp', 0.9);
  });
}
