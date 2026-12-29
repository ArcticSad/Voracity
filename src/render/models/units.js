// Creature anatomy. All face +X, stand on y=0, sized in tiles.
import { Sculpt, MAT } from '../sdf.js';
import { limb, spike, plates, eyes, hide } from './common.js';
import { SIGNATURE_BUILDERS } from './signatures.js';

const B = [0, 0, 1]; // body anim: bobs

function skitter() {
  const s = new Sculpt();
  s.ell([-0.2, 0.29, 0], [0.22, 0.12, 0.13], { mat: MAT.flesh, rot: [0, 0, -0.2], anim: B });
  s.ell([0.04, 0.29, 0], [0.17, 0.11, 0.14], { mat: MAT.chitin, k: 0.07, anim: B });
  s.horn([[0.12, 0.3, 0], [0.24, 0.34, 0], [0.37, 0.29, 0]], [0.09, 0.075, 0.03], { mat: MAT.chitin, k: 0.05, anim: B });
  plates(s, [[0.07, 0.37, 0, 0.12, 0.06, 0.13], [-0.08, 0.375, 0, 0.12, 0.062, 0.125], [-0.22, 0.37, 0, 0.11, 0.058, 0.11], [-0.34, 0.34, 0, 0.09, 0.048, 0.08]]);
  s.ell([0.29, 0.36, 0], [0.12, 0.05, 0.085], { mat: MAT.chitinT, k: 0.015, rot: [0, 0, -0.25], anim: B });
  eyes(s, [0.34, 0.345, 0.062], 0.022);
  spike(s, [[0.33, 0.27, 0.04], [0.45, 0.22, 0.08], [0.48, 0.2, 0.015]], 0.022, { mirror: true });
  spike(s, [[-0.38, 0.33, 0], [-0.55, 0.36, 0], [-0.68, 0.3, 0]], 0.04, { mat: MAT.chitin });
  // running legs
  limb(s, [[0.02, 0.27, 0.11], [0.12, 0.38, 0.3], [0.16, 0.14, 0.38], [0.25, 0.0, 0.42]], [0.045, 0.035, 0.026, 0.006], { phase: 0 });
  limb(s, [[-0.13, 0.27, 0.11], [-0.27, 0.46, 0.3], [-0.42, 0.18, 0.37], [-0.4, 0.0, 0.45]], [0.055, 0.04, 0.028, 0.006], { phase: Math.PI });
  // scythe forelimbs, raised
  limb(s, [[0.13, 0.31, 0.1], [0.16, 0.52, 0.24], [0.36, 0.58, 0.25]], [0.045, 0.035, 0.03], { w: -0.7, spur: false });
  s.tube([[0.35, 0.58, 0.25], [0.54, 0.54, 0.24], [0.66, 0.36, 0.17], [0.68, 0.2, 0.12]], [0.032, 0.05, 0.028, 0.003],
    { mat: MAT.boneD, mat2: MAT.bone, from: 0.5, sides: 4, seg: 7, mirror: true, anim: [0, -0.7, 0], animTip: [0, -1.2, 0] });
  s.paint = hide(0.6, 0.3, 0.4);
  return s.build({ tris: 2500, rough: 0.35 });
}

function quill() {
  const s = new Sculpt();
  s.ell([-0.16, 0.34, 0], [0.19, 0.16, 0.15], { mat: MAT.flesh, rot: [0, 0, 0.4], anim: B });
  s.ell([-0.02, 0.47, 0], [0.19, 0.19, 0.18], { mat: MAT.fleshT, k: 0.1, anim: B });
  s.horn([[0.08, 0.53, 0], [0.22, 0.66, 0], [0.33, 0.62, 0]], [0.09, 0.065, 0.07], { mat: MAT.chitin, k: 0.05, anim: B });
  s.ell([0.4, 0.6, 0], [0.11, 0.055, 0.065], { mat: MAT.chitinT, k: 0.04, rot: [0, 0, -0.35], anim: B });
  eyes(s, [0.42, 0.615, 0.052], 0.022);
  spike(s, [[0.45, 0.56, 0.02], [0.55, 0.47, 0.035]], 0.018, { mirror: true });
  plates(s, [[0.04, 0.62, 0, 0.12, 0.08, 0.14], [-0.12, 0.55, 0, 0.12, 0.08, 0.13], [-0.25, 0.44, 0, 0.1, 0.07, 0.11]], { tilt: 0.8 });
  // fan of quills
  for (const [ang, x, y, len] of [[0, -0.02, 0.62, 0.52], [1, -0.12, 0.57, 0.62], [2, -0.22, 0.48, 0.5]]) {
    for (const side of [-1, 0, 1]) {
      const spread = side * (0.26 + ang * 0.05);
      const L = len * (side ? 0.88 : 1);
      spike(s, [[x, y, side * 0.07], [x - L * 0.42, y + L * 0.62, spread * 0.8], [x - L * 0.85, y + L * 0.74, spread * 1.25]], 0.028,
        { mat: MAT.boneD, mat2: MAT.bone, from: 0.55, sides: 4, seg: 4 });
    }
  }
  s.tube([[-0.28, 0.3, 0], [-0.5, 0.2, 0], [-0.68, 0.24, 0]], [0.08, 0.045, 0.008], { mat: MAT.flesh, mat2: MAT.chitin, sides: 6, seg: 6, anim: B });
  limb(s, [[-0.12, 0.34, 0.13], [0.07, 0.25, 0.23], [-0.17, 0.11, 0.22], [0.02, 0.01, 0.23]], [0.085, 0.06, 0.038, 0.02], { phase: 0, mat: MAT.flesh });
  limb(s, [[0.06, 0.45, 0.15], [0.16, 0.3, 0.25], [0.34, 0.33, 0.17]], [0.045, 0.034, 0.012], { phase: Math.PI, w: -0.8, spur: false });
  for (const dz of [-0.07, 0.06]) spike(s, [[-0.01, 0.025, 0.23 + dz * 0.3], [0.16, 0.0, 0.23 + dz]], 0.025, { mirror: true, anim: [0, 1, 0] });
  s.paint = hide(0.7, 0.25, 0.65);
  return s.build({ tris: 2500, rough: 0.35 });
}

function ravager() {
  const s = new Sculpt();
  s.ell([0.12, 0.62, 0], [0.4, 0.34, 0.36], { mat: MAT.fleshT, anim: B });
  s.ell([-0.36, 0.52, 0], [0.34, 0.26, 0.28], { mat: MAT.flesh, k: 0.16, anim: B });
  s.horn([[0.4, 0.62, 0], [0.58, 0.55, 0], [0.74, 0.45, 0]], [0.22, 0.17, 0.12], { mat: MAT.chitin, k: 0.07, anim: B });
  // ram crest: a shield over the skull
  s.ell([0.7, 0.6, 0], [0.13, 0.22, 0.3], { mat: MAT.chitinT, k: 0.02, rot: [0, 0, 0.55], anim: B });
  s.ell([0.79, 0.67, 0], [0.085, 0.2, 0.07], { mat: MAT.bone, k: 0.012, rot: [0, 0, 0.55], anim: B });
  s.ell([0.7, 0.74, 0.17], [0.07, 0.12, 0.055], { mat: MAT.boneD, k: 0.012, mirror: true, rot: [-0.4, 0, 0.55], anim: B });
  s.ell([0.76, 0.51, 0.15], [0.07, 0.05, 0.06], { mat: MAT.black, sub: true, k: 0.015, mirror: true });
  plates(s, [[0.26, 0.9, 0, 0.21, 0.11, 0.33], [0.02, 0.93, 0, 0.21, 0.12, 0.34], [-0.21, 0.84, 0, 0.19, 0.1, 0.29], [-0.42, 0.73, 0, 0.18, 0.09, 0.25], [-0.6, 0.62, 0, 0.14, 0.075, 0.18]], { k: 0.015 });
  s.ell([0.22, 0.72, 0.31], [0.2, 0.2, 0.11], { mat: MAT.chitinT, k: 0.02, mirror: true, anim: B, rot: [0.3, 0, 0.4] });
  eyes(s, [0.75, 0.51, 0.13], 0.042);
  for (let i = 0; i < 5; i++) spike(s, [[0.3 - i * 0.22, 0.98 - i * i * 0.014, 0], [0.18 - i * 0.23, 1.18 - i * 0.07, 0]], 0.05);
  spike(s, [[0.68, 0.38, 0.13], [0.88, 0.24, 0.24], [1.04, 0.32, 0.2], [1.08, 0.48, 0.14]], 0.065, { mirror: true, seg: 8, sides: 6 });
  spike(s, [[0.72, 0.62, 0.24], [0.8, 0.8, 0.36], [0.98, 0.84, 0.3]], 0.055, { mirror: true });
  limb(s, [[0.24, 0.58, 0.28], [0.18, 0.37, 0.48], [0.32, 0.14, 0.45], [0.4, 0.02, 0.45]], [0.16, 0.12, 0.085, 0.09], { phase: 0, mat: MAT.flesh, sides: 7 });
  limb(s, [[-0.36, 0.5, 0.2], [-0.24, 0.34, 0.36], [-0.52, 0.19, 0.35], [-0.42, 0.02, 0.36]], [0.14, 0.095, 0.06, 0.065], { phase: Math.PI, mat: MAT.flesh, sides: 7 });
  for (const dz of [-0.09, 0, 0.09]) {
    spike(s, [[0.41, 0.05, 0.45 + dz * 0.6], [0.57, 0.0, 0.45 + dz]], 0.035, { mirror: true, anim: [0, 1, 0] });
    spike(s, [[-0.42, 0.05, 0.36 + dz * 0.5], [-0.28, 0.0, 0.36 + dz]], 0.028, { mirror: true, anim: [Math.PI, 1, 0] });
  }
  s.paint = hide(1, 0.3, 0.9);
  return s.build({ tris: 5000, rough: 0.24 });
}

function bombard() {
  const s = new Sculpt();
  s.ell([-0.22, 0.66, 0], [0.44, 0.38, 0.4], { mat: MAT.sac, anim: B });
  s.ell([-0.34, 0.84, 0.16], [0.2, 0.18, 0.18], { mat: MAT.sac, k: 0.06, mirror: true, anim: [1, 0, 1.6] });
  s.ell([0.18, 0.42, 0], [0.34, 0.2, 0.28], { mat: MAT.fleshT, k: 0.09, anim: B });
  s.ell([0.46, 0.38, 0], [0.17, 0.13, 0.16], { mat: MAT.chitin, k: 0.05, anim: B });
  plates(s, [[0.4, 0.5, 0, 0.13, 0.07, 0.17], [0.22, 0.58, 0, 0.13, 0.08, 0.22]], { tilt: -0.2 });
  eyes(s, [0.59, 0.42, 0.085], 0.024);
  // mortar orifice angled forward
  s.horn([[0.02, 0.62, 0], [0.12, 0.9, 0], [0.3, 1.1, 0]], [0.19, 0.13, 0.15], { mat: MAT.flesh, k: 0.05, anim: B });
  s.ball([0.34, 1.15, 0], 0.11, { mat: MAT.black, sub: true, k: 0.02 });
  s.ball([0.3, 1.09, 0], 0.07, { mat: MAT.acid, k: 0.008, anim: B });
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, x = 0.31 + Math.cos(a) * 0.09, z = Math.sin(a) * 0.14;
    spike(s, [[x, 1.11 - Math.cos(a) * 0.06, z], [x + 0.07 + Math.cos(a) * 0.05, 1.23 - Math.cos(a) * 0.08, z * 1.25]], 0.032);
  }
  // veins over the sac
  for (const [x, z] of [[-0.02, 0.3], [-0.24, 0.39], [-0.48, 0.3]]) {
    s.tube([[x + 0.1, 0.38, z * 0.7], [x, 0.66, z * 1.04], [x - 0.04, 0.92, z * 0.68], [x - 0.02, 1.04, 0]], [0.038, 0.03, 0.025, 0.02],
      { mat: MAT.chitin, sides: 4, seg: 9, mirror: true, anim: B });
  }
  s.tube([[-0.58, 0.55, 0], [-0.76, 0.34, 0], [-0.82, 0.16, 0]], [0.09, 0.05, 0.01], { mat: MAT.flesh, sides: 6, anim: B });
  limb(s, [[0.24, 0.38, 0.22], [0.34, 0.33, 0.46], [0.46, 0.02, 0.52]], [0.11, 0.085, 0.04], { phase: 0 });
  limb(s, [[-0.02, 0.34, 0.26], [0, 0.36, 0.56], [0.02, 0.02, 0.62]], [0.11, 0.08, 0.04], { phase: Math.PI });
  limb(s, [[-0.3, 0.34, 0.24], [-0.46, 0.36, 0.5], [-0.56, 0.02, 0.52]], [0.11, 0.08, 0.04], { phase: 0 });
  s.paint = hide(1, 0.18, 0.8);
  return s.build({ tris: 5000, rough: 0.24 });
}

function stinger() {
  const s = new Sculpt();
  s.ell([0, 0.3, 0], [0.32, 0.11, 0.17], { mat: MAT.chitin, anim: B });
  s.ell([0.27, 0.31, 0], [0.15, 0.08, 0.12], { mat: MAT.chitinT, k: 0.05, anim: B });
  s.ell([-0.2, 0.28, 0], [0.2, 0.08, 0.1], { mat: MAT.flesh, k: 0.08, anim: B });
  plates(s, [[0.12, 0.38, 0, 0.13, 0.06, 0.12], [-0.06, 0.385, 0, 0.13, 0.055, 0.11], [-0.22, 0.35, 0, 0.11, 0.045, 0.08]]);
  eyes(s, [0.37, 0.34, 0.075], 0.028);
  spike(s, [[0.35, 0.31, 0.09], [0.52, 0.28, 0.14], [0.6, 0.24, 0.07]], 0.032, { mirror: true });
  // scalloped wings: membrane from flattened tubes, bone leading edge
  const fl = w => [0, w, 0];
  const N = 6;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const root = [0.15 - t * 0.36, 0.33, 0.12];
    const tip = [0.02 - t * 0.55 - (1 - t) * (1 - t) * 0.12, 0.34 - t * 0.05, 0.86 - t * t * 0.56];
    const mid = [(root[0] + tip[0]) / 2 + 0.11, 0.42 - t * 0.04, (root[2] + tip[2]) / 2];
    s.tube([root, mid, tip], [0.075, 0.1, 0.006], { mat: MAT.membrane, sides: 6, seg: 6, flat: 0.16, mirror: true, anim: fl(0), animTip: fl(1 - t * 0.45), ease: 1.3 });
    s.tube([root, [mid[0], mid[1] + 0.012, mid[2]], tip], [0.02, 0.014, 0.003], { mat: MAT.boneD, sides: 3, seg: 6, mirror: true, anim: fl(0), animTip: fl(1 - t * 0.45), ease: 1.3 });
  }
  s.tube([[0.18, 0.34, 0.1], [0.3, 0.45, 0.38], [0.18, 0.43, 0.66], [-0.1, 0.35, 0.94]], [0.055, 0.038, 0.026, 0.004],
    { mat: MAT.chitinT, mat2: MAT.bone, from: 0.7, sides: 5, seg: 10, mirror: true, anim: fl(0), animTip: fl(1.1), ease: 1.3 });
  // hooked tail
  s.tube([[-0.34, 0.28, 0], [-0.64, 0.24, 0], [-0.86, 0.32, 0], [-0.88, 0.52, 0], [-0.72, 0.58, 0]], [0.075, 0.045, 0.028, 0.026, 0.022],
    { mat: MAT.flesh, mat2: MAT.chitin, sides: 6, seg: 14, rib: 0.14, anim: [0, 0, 0.5], animTip: [1.6, 0.25, 0.5] });
  spike(s, [[-0.73, 0.58, 0], [-0.6, 0.55, 0], [-0.54, 0.43, 0]], 0.045, { anim: [1.6, 0.25, 0.5] });
  s.ball([-0.74, 0.58, 0], 0.05, { mat: MAT.acid, k: 0.01, anim: [1.6, 0.25, 0.5] });
  s.paint = hide(0.8, 0.3, 0.35);
  return s.build({ tris: 4800, rough: 0.25 });
}

function weaver() {
  const s = new Sculpt();
  s.ell([-0.08, 0.86, 0], [0.24, 0.13, 0.14], { mat: MAT.chitin, rot: [0, 0, 0.25], anim: B });
  s.horn([[0.08, 0.9, 0], [0.26, 1.06, 0], [0.4, 0.98, 0]], [0.08, 0.05, 0.055], { mat: MAT.pale, k: 0.05, anim: B });
  s.ell([0.46, 0.95, 0], [0.11, 0.05, 0.06], { mat: MAT.chitinT, k: 0.04, rot: [0, 0, -0.5], anim: B });
  eyes(s, [0.47, 0.97, 0.048], 0.022);
  s.ell([-0.3, 0.82, 0], [0.17, 0.15, 0.15], { mat: MAT.gel, k: 0.06, anim: [2, 0, 1.4] });
  plates(s, [[0.04, 0.98, 0, 0.11, 0.06, 0.12], [-0.11, 0.96, 0, 0.11, 0.06, 0.12]], { tilt: 0.35 });
  // gland veil: drooping translucent frills and threads
  for (let i = 0; i < 4; i++) {
    const x = 0.1 - i * 0.14;
    s.tube([[x, 0.94, 0.08], [x - 0.08, 1.06, 0.24], [x - 0.18, 0.82, 0.34], [x - 0.24, 0.52, 0.34]], [0.03, 0.085, 0.07, 0.004],
      { mat: MAT.membrane, mat2: MAT.gel, from: 0.75, flat: 0.25, sides: 6, seg: 8, mirror: true, anim: [i * 1.3, 0, 1], animTip: [i * 1.3, 0.35, 1] });
    s.tube([[x - 0.02, 0.8, 0.05], [x - 0.06, 0.62, 0.09], [x - 0.05, 0.46, 0.06]], [0.012, 0.008, 0.022],
      { mat: MAT.pale, mat2: MAT.gland, from: 0.8, sides: 4, seg: 4, mirror: true, anim: [i, 0, 1], animTip: [i, 0.3, 1] });
  }
  for (const [x0, k, f, ph] of [[0.1, [0.42, 1.32, 0.4], [0.62, 0.0, 0.48], 0], [-0.02, [0.0, 1.42, 0.52], [0.02, 0.0, 0.72], Math.PI], [-0.16, [-0.48, 1.24, 0.42], [-0.64, 0.0, 0.5], 0.5]]) {
    limb(s, [[x0, 0.88, 0.09], k, [(k[0] + f[0]) / 2 * 1.15, 0.55, (k[2] + f[2]) / 2 + 0.12], f], [0.05, 0.036, 0.022, 0.006], { phase: ph, mat: MAT.pale, mat2: MAT.chitin, sides: 5 });
  }
  s.paint = hide(0.8, 0.2, 1.1);
  return s.build({ tris: 5000, rough: 0.24 });
}

function behemoth() {
  const s = new Sculpt();
  s.ell([0.2, 1.5, 0], [0.7, 0.62, 0.7], { mat: MAT.fleshT, rot: [0, 0, 0.3], anim: B });
  s.ell([-0.55, 1.05, 0], [0.55, 0.45, 0.44], { mat: MAT.flesh, k: 0.3, anim: B });
  s.ell([0.4, 1.66, 0.6], [0.4, 0.4, 0.34], { mat: MAT.flesh, k: 0.15, mirror: true, anim: B });
  s.horn([[0.7, 1.5, 0], [1.0, 1.34, 0], [1.24, 1.2, 0]], [0.32, 0.24, 0.16], { mat: MAT.chitin, k: 0.1, anim: B });
  s.ell([1.14, 1.42, 0], [0.26, 0.14, 0.27], { mat: MAT.bone, k: 0.03, rot: [0, 0, -0.5], anim: B });
  s.horn([[0.95, 1.16, 0], [1.16, 0.98, 0], [1.34, 1.02, 0]], [0.14, 0.1, 0.05], { mat: MAT.flesh, k: 0.05, anim: B });
  eyes(s, [1.29, 1.3, 0.13], 0.05);
  plates(s, [[0.56, 2.06, 0, 0.32, 0.18, 0.55], [0.18, 2.16, 0, 0.34, 0.2, 0.62], [-0.2, 1.93, 0, 0.32, 0.18, 0.54], [-0.54, 1.56, 0, 0.3, 0.16, 0.46], [-0.82, 1.28, 0, 0.26, 0.14, 0.34]], { mat: MAT.bone, tilt: 0.55, k: 0.02 });
  s.ell([0.5, 2.0, 0.66], [0.34, 0.2, 0.28], { mat: MAT.chitinT, k: 0.025, mirror: true, rot: [0.5, 0, 0.3], anim: B });
  s.ell([0.18, 1.86, 0.74], [0.3, 0.17, 0.24], { mat: MAT.chitinT, k: 0.025, mirror: true, rot: [0.7, 0, 0.3], anim: B });
  for (let i = 0; i < 5; i++) spike(s, [[0.45 - i * 0.34, 2.28 - i * i * 0.04 - i * 0.06, 0], [0.22 - i * 0.36, 2.62 - i * 0.2, 0]], 0.11, { sides: 6 });
  for (const [x, y, z] of [[0.6, 2.1, 0.72], [0.3, 2.02, 0.86]]) spike(s, [[x, y, z], [x - 0.04, y + 0.3, z + 0.18], [x - 0.3, y + 0.46, z + 0.2]], 0.11, { mirror: true, sides: 6, seg: 6 });
  spike(s, [[1.14, 1.06, 0.18], [1.46, 0.86, 0.34], [1.7, 1.1, 0.28]], 0.09, { mirror: true, seg: 8, sides: 6 });
  spike(s, [[1.1, 1.5, 0.22], [1.26, 1.78, 0.42], [1.58, 1.82, 0.34]], 0.09, { mirror: true, seg: 8, sides: 6 });
  // knuckle-walking arms with huge claws
  limb(s, [[0.45, 1.6, 0.66], [0.45, 0.95, 1.06], [1.0, 0.42, 0.92]], [0.34, 0.24, 0.26], { phase: 0, mat: MAT.flesh, mat2: MAT.chitin, sides: 9, spur: true, w: 0.7 });
  s.ell([0.62, 0.78, 1.03], [0.33, 0.27, 0.23], { mat: MAT.chitinT, k: 0.02, mirror: true, anim: [0, 0.4, 0], rot: [0, 0, -0.75] });
  for (const dz of [-0.2, 0.01, 0.22]) spike(s, [[1.0, 0.46, 0.92 + dz * 0.6], [1.42, 0.42, 0.92 + dz], [1.62, 0.02, 0.92 + dz * 1.2]], 0.11, { mirror: true, sides: 6, seg: 6, anim: [0, 0.7, 0] });
  limb(s, [[-0.6, 1.0, 0.32], [-0.32, 0.64, 0.62], [-0.85, 0.36, 0.62], [-0.62, 0.05, 0.64]], [0.27, 0.19, 0.11, 0.14], { phase: Math.PI, mat: MAT.flesh, sides: 8 });
  for (const dz of [-0.14, 0.02, 0.16]) spike(s, [[-0.62, 0.1, 0.64 + dz * 0.5], [-0.36, 0.0, 0.64 + dz]], 0.06, { mirror: true, anim: [Math.PI, 1, 0] });
  s.tube([[-1.0, 1.06, 0], [-1.45, 0.72, 0], [-1.75, 0.6, 0]], [0.2, 0.11, 0.03], { mat: MAT.chitin, sides: 7, seg: 8, rib: 0.12, anim: B });
  s.paint = hide(2, 0.28, 2);
  return s.build({ tris: 11800, rough: 0.5 });
}

function mindreaver() {
  const s = new Sculpt();
  s.ell([-0.16, 1.05, 0], [0.34, 0.3, 0.28], { mat: MAT.chitin, rot: [0, 0, 0.5], anim: B });
  s.horn([[0.0, 1.14, 0], [0.34, 1.42, 0], [0.24, 1.84, 0], [0.42, 2.06, 0]], [0.17, 0.09, 0.08, 0.11], { mat: MAT.pale, k: 0.05, n: 12, anim: B });
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    s.ell([0.19 + Math.sin(t * 3.4) * 0.2, 1.2 + t * 0.74, 0], [0.07, 0.05, 0.11], { mat: MAT.chitinT, k: 0.012, anim: B, rot: [0, 0, 0.5 - t] });
  }
  // brain crown: paired lobes with fissures
  s.ell([0.38, 2.24, 0.14], [0.3, 0.2, 0.15], { mat: MAT.brain, k: 0.02, mirror: true, anim: B, rot: [0.3, 0, 0.15] });
  for (let i = 0; i < 4; i++) {
    const x = 0.2 + i * 0.13, h = 2.4 - (i - 1.3) * (i - 1.3) * 0.028;
    s.tube([[x, h - 0.19, 0.27], [x + 0.05, h, 0.18], [x - 0.02, h + 0.04, 0.06]], [0.028, 0.05, 0.035], { mat: MAT.brain, sides: 5, seg: 7, mirror: true, anim: B });
  }
  s.ell([0.58, 2.06, 0], [0.16, 0.1, 0.13], { mat: MAT.bone, k: 0.04, rot: [0, 0, -0.4], anim: B });
  eyes(s, [0.69, 2.08, 0.075], 0.038);
  for (const [z, x] of [[0.16, 0.18], [0.25, 0.34], [0.22, 0.5]]) spike(s, [[x, 2.28, z], [x - 0.16, 2.6, z * 1.9], [x - 0.4, 2.68, z * 2.3]], 0.05, { mirror: true });
  for (const [z, l] of [[0.03, 0.8], [0.09, 0.62]]) s.tube([[0.66, 1.98, z], [0.76, 1.6, z * 2], [0.62, 2.0 - l, z * 2.4]], [0.04, 0.026, 0.008], { mat: MAT.pale, mat2: MAT.gel, mirror: true, seg: 7, sides: 5, anim: B, animTip: [z * 30, 0.6, 1] });
  // trailing tendrils
  const T = [[0.1, 0.16, 0.0], [-0.1, 0.26, 1.2], [-0.32, 0.2, 2.4], [-0.45, 0.08, 3.6], [0.0, 0.08, 4.8]];
  for (const [x, z, ph] of T) {
    s.tube([[x, 0.95, z], [x - 0.12, 0.56, z * 1.9], [x - 0.42, 0.3, z * 2.1], [x - 0.62, 0.1, z * 1.6], [x - 0.86, 0.14, z * 1.8]], [0.1, 0.065, 0.045, 0.028, 0.006],
      { mat: MAT.flesh, mat2: MAT.chitin, mirror: true, seg: 12, sides: 6, rib: 0.1, anim: [ph, 0, 1], animTip: [ph, 1, 0] });
  }
  // scythe arms
  limb(s, [[0.02, 1.2, 0.24], [0.1, 1.55, 0.66], [0.58, 1.3, 0.72]], [0.1, 0.07, 0.055], { w: -0.6, mat: MAT.chitin });
  s.tube([[0.56, 1.3, 0.72], [0.92, 1.22, 0.66], [1.08, 0.92, 0.5], [1.1, 0.62, 0.4]], [0.055, 0.09, 0.05, 0.004],
    { mat: MAT.boneD, mat2: MAT.bone, sides: 4, seg: 9, mirror: true, anim: [0, -0.6, 0], animTip: [0, -1.1, 0] });
  s.paint = hide(1.4, 0.2, 2.2);
  return s.build({ tris: 11800 });
}

// ---------- native fauna: a different lineage, sandy hide, quadrupeds with sail spines ----------
function fauna(spec) {
  const s = new Sculpt();
  const { k, neck, frill, sail, jaw, tris } = spec;
  const P = p => p.map(v => v * k);
  s.horn([P([-0.4, 0.44, 0]), P([0, 0.54, 0]), P([0.22, 0.52, 0])], [0.14 * k, 0.21 * k, 0.17 * k], { mat: MAT.sand, anim: B });
  s.horn([P([0.22, 0.52, 0]), P([0.4, 0.52 + neck * 0.6, 0]), P([0.56, 0.52 + neck, 0])], [0.13 * k, 0.09 * k, 0.09 * k], { mat: MAT.sand, k: 0.08 * k, anim: B });
  s.horn([P([0.54, 0.54 + neck, 0]), P([0.7, 0.5 + neck, 0]), P([0.86, 0.44 + neck, 0])], [0.12 * k, 0.085 * k, 0.04 * k], { mat: MAT.sandB, k: 0.04 * k, anim: B });
  s.horn([P([0.58, 0.45 + neck, 0]), P([0.8, 0.34 + neck, 0])], [0.06 * k, 0.025 * k], { mat: MAT.sandD, k: 0.02 * k, anim: B, n: 2 });
  eyes(s, P([0.66, 0.57 + neck, 0.085]), 0.026 * k);
  for (let i = 0; i < jaw; i++) spike(s, [P([0.64 + i * 0.07, 0.45 + neck, 0.07]), P([0.67 + i * 0.07, 0.37 + neck, 0.085])], 0.018 * k, { mirror: true, mat: MAT.tooth, mat2: MAT.tooth, sides: 4, seg: 2 });
  for (let i = 0; i < sail; i++) {
    const t = i / (sail - 1), x = 0.22 - t * 0.62, h = Math.sin(0.5 + t * 2.3) * 0.3 * spec.sailH + 0.05;
    spike(s, [P([x, 0.66, 0]), P([x - 0.07, 0.68 + h * 0.75, 0]), P([x - 0.18, 0.66 + h, 0])], 0.028 * k, { mat: MAT.sandD, mat2: MAT.sandB, sides: 4 });
  }
  for (let i = 0; i < frill; i++) {
    const a = -1.3 + i / Math.max(1, frill - 1) * 2.6;
    spike(s, [P([0.54, 0.54 + neck + Math.cos(a) * 0.07, Math.sin(a) * 0.09]), P([0.38, 0.56 + neck + Math.cos(a) * 0.3, Math.sin(a) * 0.32])], 0.05 * k, { mat: MAT.sandD, mat2: MAT.sandB });
  }
  s.tube([P([-0.45, 0.46, 0]), P([-0.72, 0.36, 0]), P([-0.96, 0.4, 0]), P([-1.12, 0.52, 0])], [0.13 * k, 0.07 * k, 0.04 * k, 0.008 * k], { mat: MAT.sand, mat2: MAT.sandD, seg: 9, sides: 6, anim: B });
  limb(s, [P([0.14, 0.5, 0.14]), P([0.06, 0.3, 0.29]), P([0.2, 0.12, 0.28]), P([0.27, 0.02, 0.29])], [0.1 * k, 0.065 * k, 0.04 * k, 0.04 * k], { phase: 0, mat: MAT.sand, mat2: MAT.sandD, spur: false });
  limb(s, [P([-0.32, 0.46, 0.12]), P([-0.2, 0.3, 0.27]), P([-0.48, 0.18, 0.26]), P([-0.36, 0.02, 0.27])], [0.11 * k, 0.065 * k, 0.035 * k, 0.04 * k], { phase: Math.PI, mat: MAT.sand, mat2: MAT.sandD, spur: false });
  for (const dz of [-0.07, 0.06]) {
    spike(s, [P([0.27, 0.035, 0.29]), P([0.41, 0, 0.29 + dz])], 0.022 * k, { mirror: true, anim: [0, 1, 0] });
    spike(s, [P([-0.36, 0.035, 0.27]), P([-0.23, 0, 0.27 + dz])], 0.022 * k, { mirror: true, anim: [Math.PI, 1, 0] });
  }
  if (spec.tusks) spike(s, [P([0.74, 0.44 + neck, 0.08]), P([0.98, 0.4 + neck, 0.24]), P([1.08, 0.58 + neck, 0.2])], 0.05 * k, { mirror: true });
  s.paint = hide(k, 0.55, 0.8 * k);
  return s.build({ tris });
}

export const UNIT_BUILDERS = {
  skitter, quill, ravager, bombard, stinger, weaver, behemoth, mindreaver,
  ...SIGNATURE_BUILDERS,
  prowler: () => fauna({ k: 0.95, neck: 0.04, frill: 0, sail: 7, sailH: 1, jaw: 3, tris: 4200 }),
  spitjaw: () => fauna({ k: 0.95, neck: 0.34, frill: 7, sail: 4, sailH: 0.5, jaw: 2, tris: 4200 }),
  alpha: () => fauna({ k: 2.0, neck: 0.1, frill: 5, sail: 8, sailH: 1.5, jaw: 4, tusks: true, tris: 9000 }),
};
