// Map props: bones, scrub, fungi, rocks. Static geometry, roughly one tile across.
import * as THREE from 'three';
import { Sculpt, MAT, noise3 } from '../sdf.js';
import { spike } from './common.js';

const rnd = i => { const v = Math.sin(i * 57.3 + 4.7) * 24634.6345; return v - Math.floor(v); };
const bone = { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, anim: [0, 0, 0] };

function rib() {
  // half-buried ribcage: a knobbed spine with ribs bowing out of both sides
  const s = new Sculpt();
  s.cap([-0.9, 0.04, 0], [0.9, 0.06, 0], 0.1, 0.09, { mat: MAT.boneD });
  for (let i = 0; i < 4; i++) {
    const x = -0.66 + i * 0.44, h = 1.15 - Math.abs(i - 1.3) * 0.22;
    s.ell([x, 0.1, 0], [0.15, 0.14, 0.17], { mat: MAT.bone, k: 0.04 });
    for (const z of [1, -1]) {
      if (i === 3 && z < 0) continue;
      s.tube([[x, 0.08, 0.08 * z], [x + 0.05, h * 0.55, 0.62 * z], [x + 0.14, h, 0.48 * z], [x + 0.22, h * 1.08, 0.16 * z]], [0.1, 0.08, 0.055, 0.008], { ...bone, sides: 6, seg: 10 });
    }
  }
  return s.build({ tris: 1400 });
}

function skull() {
  // weathered ivory skull: heavy brow, deep sockets and nostrils shaded in soft brown
  const s = new Sculpt();
  const ivory = { ...MAT.bone, c: new THREE.Color(0xc4b18a), grain: 0.05 };
  s.ell([-0.14, 0.28, 0], [0.36, 0.3, 0.31], { mat: ivory });
  s.horn([[0.08, 0.27, 0], [0.4, 0.23, 0], [0.72, 0.12, 0]], [0.23, 0.15, 0.1], { mat: ivory, k: 0.1 });
  for (const z of [1, -1]) {
    s.horn([[0.02, 0.5, 0.06 * z], [0.17, 0.52, 0.2 * z], [0.12, 0.38, 0.33 * z]], [0.055, 0.05, 0.04], { mat: ivory, k: 0.05 });
    s.ell([0.25, 0.46, 0.21 * z], [0.17, 0.17, 0.15], { mat: ivory, sub: true, k: 0.035 });
    s.ell([0.68, 0.24, 0.06 * z], [0.09, 0.07, 0.045], { mat: ivory, sub: true, k: 0.02 });
    spike(s, [[-0.24, 0.46, 0.2 * z], [-0.44, 0.66, 0.5 * z], [-0.12, 0.76, 0.62 * z]], 0.1, { mat: ivory, mat2: ivory, sides: 6, seg: 7 });
    for (let i = 0; i < 3; i++) spike(s, [[0.34 + i * 0.13, 0.13, 0.11 * z], [0.36 + i * 0.13, -0.03, 0.12 * z]], 0.028, { mat: ivory, mat2: ivory });
  }
  const holes = [[0.24, 0.43, 0.21, 0.2], [0.68, 0.23, 0.06, 0.11]];
  s.paint = (c, x, y, z) => {
    c.set(0xc4b18a);
    const n = noise3(x * 5, y * 5, z * 5);
    c.multiplyScalar(0.86 + 0.22 * n);
    for (const [hx, hy, hz, r] of holes) {
      const d = Math.hypot(x - hx, y - hy, Math.abs(z) - hz) / r;
      if (d < 1.15) c.lerp(SHADE, Math.min(1, (1.15 - d) / 0.55) );
    }
    c.lerp(SOIL, Math.max(0, Math.min(1, (0.26 - y) / 0.2)) * 0.7);
  };
  return s.build({ tris: 2600, rough: 0.25 });
}
const SHADE = new THREE.Color(0x1c0f08), SOIL = new THREE.Color(0x6e553a);

function thornbush() {
  const s = new Sculpt();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = 0.2 + rnd(i) * 0.3, h = 0.2 + rnd(i + 3) * 0.45;
    const tip = [Math.cos(a) * r * 1.4, h * 0.8, Math.sin(a) * r * 1.4];
    s.tube([[0, -0.02, 0], [Math.cos(a) * r * 0.5, h, Math.sin(a) * r * 0.5], tip], [0.035, 0.022, 0.004], { mat: MAT.thorn, mat2: MAT.wood, sides: 3, seg: 5 });
    s.tube([[Math.cos(a) * r * 0.5, h * 0.9, Math.sin(a) * r * 0.5], [Math.cos(a + 0.7) * r, h * 1.2, Math.sin(a + 0.7) * r]], [0.018, 0.002], { mat: MAT.leaf, sides: 3, seg: 2 });
  }
  return s.build({});
}

function fungus() {
  const s = new Sculpt();
  [[0, 0, 1.1, 0.42], [0.42, 0.22, 0.62, 0.26], [-0.34, 0.3, 0.44, 0.2], [0.1, -0.42, 0.32, 0.17]].forEach(([x, z, h, r], i) => {
    s.horn([[x, -0.05, z], [x * 1.08, h * 0.55, z * 1.1], [x * 1.2, h, z * 1.2]], [r * 0.34, r * 0.2, r * 0.24], { mat: MAT.stem, k: 0.05 });
    s.ell([x * 1.2, h, z * 1.2], [r, r * 0.4, r], { mat: i % 2 ? MAT.fungusG : MAT.fungus, k: 0.04, rot: [z * 0.4, 0, -x * 0.4] });
    s.ell([x * 1.2, h - r * 0.34, z * 1.2], [r * 0.82, r * 0.26, r * 0.82], { mat: MAT.thorn, sub: true, k: 0.03 });
    for (let j = 0; j < 4; j++) s.ball([x * 1.2 + Math.cos(j * 1.9 + i) * r * 0.55, h + r * 0.3, z * 1.2 + Math.sin(j * 1.9 + i) * r * 0.55], r * 0.1, { mat: MAT.stem, k: 0.02 });
  });
  return s.build({ tris: 2200 });
}

function boulder() {
  const s = new Sculpt();
  s.ell([0, 0.22, 0], [0.55, 0.38, 0.46], { mat: MAT.rock });
  s.ell([0.26, 0.34, 0.1], [0.3, 0.3, 0.3], { mat: MAT.rock, k: 0.08, rot: [0.4, 0.5, 0.3] });
  s.ell([-0.3, 0.16, -0.2], [0.32, 0.22, 0.28], { mat: MAT.rock, k: 0.05 });
  for (const [x, y, z, r] of [[0.1, 0.78, -0.2, 0.3], [-0.5, 0.5, 0.25, 0.3], [0.62, 0.4, -0.25, 0.22]]) s.ball([x, y, z], r, { mat: MAT.rock, sub: true, k: 0.04 });
  return s.build({ tris: 1400, rough: 2.6 });
}

function spire() {
  const s = new Sculpt();
  s.horn([[0, -0.1, 0], [0.08, 0.8, 0.02], [-0.04, 1.6, 0], [0.06, 2.1, 0]], [0.45, 0.24, 0.14, 0.02], { mat: MAT.rock, k: 0.05, n: 9 });
  s.horn([[0.3, -0.1, 0.2], [0.46, 0.7, 0.28]], [0.22, 0.04], { mat: MAT.rock, n: 3 });
  for (let i = 0; i < 4; i++) s.ell([0.02, 0.3 + i * 0.4, 0], [0.34 - i * 0.065, 0.07, 0.34 - i * 0.065], { mat: MAT.rock, k: 0.06, rot: [rnd(i) * 0.3, 0, rnd(i + 1) * 0.3] });
  return s.build({ tris: 1600, rough: 2.2 });
}

function deadtree() {
  const s = new Sculpt();
  s.tube([[0, -0.1, 0], [0.06, 0.5, 0.02], [-0.08, 0.95, 0], [0.02, 1.4, 0.05]], [0.17, 0.11, 0.08, 0.04], { mat: MAT.wood, sides: 7, seg: 10 });
  [[0.4, [0.5, 0.85, 0.2], [0.72, 1.28, 0.3]], [0.75, [-0.45, 1.15, -0.2], [-0.7, 1.55, -0.1]], [0.95, [0.2, 1.3, -0.4], [0.25, 1.75, -0.55]], [1.2, [-0.2, 1.5, 0.3], [-0.15, 1.85, 0.5]]].forEach(([y, m, t]) => {
    s.tube([[0, y, 0], m, t], [0.065, 0.04, 0.006], { mat: MAT.wood, sides: 5, seg: 7 });
    s.tube([m, [m[0] * 1.5, m[1] + 0.12, m[2] * 1.6 + 0.1]], [0.025, 0.004], { mat: MAT.wood, sides: 3, seg: 2 });
  });
  for (let i = 0; i < 5; i++) { const a = i * 1.26; s.tube([[0, 0.14, 0], [Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22], [Math.cos(a) * 0.45, -0.05, Math.sin(a) * 0.45]], [0.08, 0.045, 0.01], { mat: MAT.wood, sides: 4, seg: 4 }); }
  return s.build({});
}

function tuft() {
  const s = new Sculpt();
  for (let i = 0; i < 22; i++) {
    const a = i * 2.39, r = rnd(i) * 0.22, h = 0.18 + rnd(i + 7) * 0.26;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    s.tube([[x, -0.02, z], [x * 1.5, h * 0.7, z * 1.5], [x * 2.3 + 0.05, h, z * 2.3]], [0.016, 0.01, 0.002], { mat: MAT.leaf, mat2: MAT.sandB, from: 0.6, sides: 3, seg: 3 });
  }
  return s.build({});
}

function tooth() {
  const s = new Sculpt();
  [[0, 0, 0.8, 0.17], [0.28, 0.2, 0.44, 0.1], [-0.24, -0.14, 0.34, 0.09]].forEach(([x, z, h, r]) => {
    spike(s, [[x, -0.08, z], [x + h * 0.1, h * 0.7, z], [x + h * 0.5, h, z]], r, { ...bone, sides: 8, seg: 9 });
  });
  return s.build({});
}

const shell = (hex, rough = 0.6) => ({ ...MAT.boneD, c: new THREE.Color(hex), rough });

// a gene grown as tall as a tree and turned to stone, snapped off at the top
function coil() {
  const s = new Sculpt(), N = 16, H = 2.5, a = shell(0x5f8f8a), b = shell(0xb7a884), at = (i, off) => { const w = i / N * Math.PI * 3.1 + off, r = 0.36 - i / N * 0.08; return [Math.cos(w) * r + i / N * 0.28, -0.1 + i / N * H, Math.sin(w) * r]; };
  for (const [off, end, m] of [[0, N, a], [Math.PI, N - 3, b]]) s.tube(Array.from({ length: end + 1 }, (_, i) => at(i, off)), [0.13, 0.115, 0.09, 0.05], { mat: m, mat2: m, sides: 6, seg: end * 2, rib: 0.1, anim: [0, 0, 0] });
  for (let i = 1; i < N - 3; i++) if (i !== 6) s.tube([at(i, 0), at(i, Math.PI)], [0.05, 0.04, 0.05], { mat: i % 2 ? a : b, mat2: i % 2 ? b : a, sides: 4, seg: 3, anim: [0, 0, 0] });
  s.ell([0, 0, 0], [0.55, 0.16, 0.5], { mat: shell(0x44585a, 0.85), k: 0.08 });
  return s.build({ tris: 1500 });
}

// a sea fan: ribs spread from one foot
function fan() {
  const s = new Sculpt(), m = shell(0x8a4a5c, 0.7), t = shell(0xe0a48c, 0.6);
  for (let i = 0; i < 9; i++) {
    const w = -1.15 + i * 0.29, h = 1.15 + rnd(i) * 0.4;
    s.tube([[0, 0, 0], [Math.sin(w) * h * 0.4, Math.cos(w) * h * 0.55, rnd(i + 3) * 0.1], [Math.sin(w) * h, Math.cos(w) * h * 0.95 + 0.1, rnd(i + 9) * 0.24 - 0.08]], [0.07, 0.045, 0.02], { mat: m, mat2: t, from: 0.3, sides: 5, seg: 7, knuckle: 2, anim: [0, 0, 0] });
  }
  return s.build({});
}

// something kept: a long body in a shell of ice, leaning on its label
function cocoon() {
  const s = new Sculpt(), ice = shell(0x9fc4dc, 0.12), dark = shell(0x4a2c38, 0.4);
  s.horn([[0, -0.1, 0], [0.1, 0.7, 0.05], [0.34, 1.5, 0.02]], [0.42, 0.46, 0.12], { mat: ice, k: 0.05 });
  s.horn([[-0.34, 0, 0.24], [-0.4, 0.5, 0.3]], [0.2, 0.06], { mat: ice, k: 0.05 });
  for (const z of [1, -1]) s.tube([[-0.02, 0.2, 0.36 * z], [0.18, 0.62, 0.47 * z], [0.24, 1.05, 0.3 * z], [0.38, 1.3, 0.1 * z]], [0.05, 0.075, 0.06, 0.02], { mat: dark, mat2: dark, sides: 5, seg: 9, rib: 0.12, anim: [0, 0, 0] });
  for (let i = 0; i < 4; i++) s.tube([[0.12 + i * 0.05, 0.4 + i * 0.2, 0.44 - i * 0.03], [0.44 - i * 0.01, 0.42 + i * 0.22, 0], [0.12 + i * 0.05, 0.4 + i * 0.2, -0.44 + i * 0.03]], [0.03, 0.045, 0.03], { mat: dark, mat2: dark, sides: 4, seg: 6, anim: [0, 0, 0] });
  return s.build({ tris: 1200 });
}

export const PROP_BUILDERS = { coil, fan, cocoon, rib, skull, thornbush, fungus, boulder, spire, deadtree, tuft, tooth };
