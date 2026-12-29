// Map props: bones, scrub, fungi, rocks. Static geometry, roughly one tile across.
import { Sculpt, MAT } from '../sdf.js';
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
  const s = new Sculpt();
  s.ell([-0.1, 0.28, 0], [0.34, 0.3, 0.3], { mat: MAT.bone });
  s.horn([[0.1, 0.24, 0], [0.4, 0.2, 0], [0.66, 0.1, 0]], [0.22, 0.14, 0.09], { mat: MAT.bone, k: 0.08 });
  s.ball([0.12, 0.36, 0.22], 0.11, { mat: MAT.black, sub: true, k: 0.02 });
  s.ball([0.12, 0.36, -0.22], 0.11, { mat: MAT.black, sub: true, k: 0.02 });
  s.ball([0.56, 0.22, 0], 0.05, { mat: MAT.black, sub: true, k: 0.02 });
  for (const z of [1, -1]) {
    spike(s, [[-0.2, 0.45, 0.2 * z], [-0.4, 0.68, 0.5 * z], [-0.1, 0.82, 0.6 * z]], 0.1, { ...bone, sides: 6, seg: 7 });
    for (let i = 0; i < 3; i++) spike(s, [[0.3 + i * 0.14, 0.13, 0.12 * z], [0.33 + i * 0.14, -0.04, 0.13 * z]], 0.03, { mat: MAT.tooth, mat2: MAT.tooth });
  }
  return s.build({ tris: 1800, rough: 0.6 });
}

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

export const PROP_BUILDERS = { rib, skull, thornbush, fungus, boulder, spire, deadtree, tuft, tooth };
