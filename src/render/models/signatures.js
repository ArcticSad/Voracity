// Signature creatures, one per playable strain. Same kit and conventions as units.js.
import { Sculpt, MAT } from '../sdf.js';
import { limb, spike, plates, hide } from './common.js';

const B = [0, 0, 1];

// Tall ribbed singer: a column of ribs, swelling throat sacs and a crown of pipes (a crescent from above).
function cantor() {
  const s = new Sculpt();
  s.ell([-0.14, 0.72, 0], [0.2, 0.2, 0.18], { mat: MAT.flesh, anim: B });
  s.horn([[-0.12, 0.76, 0], [-0.06, 1.14, 0], [0.08, 1.42, 0]], [0.16, 0.13, 0.11], { mat: MAT.fleshT, k: 0.08, anim: B });
  // open ribs hugging the column
  for (let i = 0; i < 5; i++) {
    const y = 0.78 + i * 0.14, x = -0.12 + i * i * 0.01 + i * 0.02, w = 0.31 - Math.abs(i - 1.6) * 0.035;
    s.tube([[x - 0.13, y + 0.06, 0.02], [x - 0.04, y + 0.04, w * 0.86], [x + 0.15, y - 0.03, w * 0.8], [x + 0.23, y - 0.09, 0.07]], [0.04, 0.036, 0.03, 0.008],
      { mat: MAT.bone, mat2: MAT.boneD, from: 0.7, sides: 5, seg: 8, mirror: true, anim: [i * 0.7, 0, 1] });
  }
  // resonating throat sacs
  s.ell([0.24, 1.2, 0], [0.2, 0.22, 0.19], { mat: MAT.sac, k: 0.03, anim: [2, 0, 1.6] });
  s.ell([0.12, 1.24, 0.22], [0.14, 0.17, 0.12], { mat: MAT.sac, k: 0.03, mirror: true, anim: [0.6, 0, 1.6] });
  // skull and flared singing mouth
  s.horn([[0.08, 1.44, 0], [0.2, 1.58, 0], [0.36, 1.56, 0]], [0.11, 0.09, 0.12], { mat: MAT.chitin, k: 0.05, anim: B });
  s.ball([0.46, 1.55, 0], 0.085, { mat: MAT.black, sub: true, k: 0.02 });
  s.ball([0.38, 1.55, 0], 0.05, { mat: MAT.gland, k: 0.008, anim: B });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    spike(s, [[0.4, 1.55 + c * 0.1, n * 0.11], [0.49, 1.55 + c * 0.15, n * 0.17], [0.56, 1.55 + c * 0.13, n * 0.15]], 0.028);
  }
  // crown of pipes fanned behind the head
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.42, c = Math.cos(a), n = Math.sin(a), h = 1.92 - Math.abs(i) * 0.09;
    s.tube([[0.04, 1.42, n * 0.08], [-0.12 * c - 0.04, 1.64, n * 0.36], [-0.3 * c - 0.04, h, n * 0.54]], [0.045, 0.038, 0.055],
      { mat: MAT.chitinT, mat2: MAT.bone, from: 0.72, sides: 6, seg: 6, anim: [i, 0, 1] });
    s.ball([-0.3 * c - 0.04, h + 0.02, n * 0.54], 0.028, { mat: MAT.black, k: 0.006, anim: [i, 0, 1] });
  }
  plates(s, [[-0.22, 0.9, 0, 0.11, 0.08, 0.16], [-0.2, 1.06, 0, 0.1, 0.08, 0.13], [-0.16, 1.22, 0, 0.09, 0.07, 0.11]], { tilt: 1.1 });
  // little clasping arms
  limb(s, [[0.02, 1.0, 0.15], [0.22, 0.82, 0.3], [0.38, 0.96, 0.14]], [0.04, 0.03, 0.012], { w: -0.7, spur: false });
  // four stilt legs
  limb(s, [[0.0, 0.66, 0.14], [0.3, 0.8, 0.36], [0.34, 0.34, 0.4], [0.46, 0.0, 0.44]], [0.085, 0.055, 0.035, 0.008], { phase: 0 });
  limb(s, [[-0.22, 0.66, 0.14], [-0.48, 0.82, 0.34], [-0.52, 0.34, 0.36], [-0.62, 0.0, 0.42]], [0.09, 0.06, 0.035, 0.008], { phase: Math.PI });
  s.tube([[-0.28, 0.66, 0], [-0.52, 0.48, 0], [-0.72, 0.52, 0]], [0.09, 0.05, 0.008], { mat: MAT.flesh, mat2: MAT.chitin, sides: 6, seg: 7, rib: 0.14, anim: B });
  s.paint = hide(1, 0.2, 1.5);
  return s.build({ tris: 6000, rough: 0.24 });
}

/** one mushroom of the Sower's garden */
function cap(s, x, z, y0, h, r, mat, i) {
  const lean = [x * 0.18, z * 0.22];
  s.tube([[x, y0, z], [x + lean[0] * 0.4, y0 + h * 0.6, z + lean[1] * 0.4], [x + lean[0], y0 + h, z + lean[1]]], [r * 0.36, r * 0.26, r * 0.22],
    { mat: MAT.stem, sides: 5, seg: 4, anim: [i, 0, 1] });
  s.ell([x + lean[0], y0 + h + r * 0.14, z + lean[1]], [r, r * 0.46, r], { mat, k: 0.012, anim: [i, 0, 1], rot: [z * 0.7, 0, -x * 0.5] });
  s.ell([x + lean[0] * 1.1, y0 + h + r * 0.55, z + lean[1] * 1.1], [r * 0.22, r * 0.12, r * 0.22], { mat: MAT.stem, k: 0.01, anim: [i, 0, 1] });
}

const GARDEN = [[-0.05, 0, 0.26, 0.26, MAT.fungus], [-0.42, 0.2, 0.18, 0.2, MAT.fungusG], [0.24, -0.24, 0.14, 0.17, MAT.fungusG],
  [-0.38, -0.27, 0.24, 0.17, MAT.fungus], [0.22, 0.27, 0.2, 0.14, MAT.fungus], [-0.66, -0.02, 0.1, 0.13, MAT.fungus]];

function sowerBody(s, sink) {
  s.ell([-0.16, 0.5 - sink, 0], [0.66, 0.24, 0.52], { mat: MAT.flesh, anim: B });
  // broad shell carrying the soil
  s.ell([-0.18, 0.66 - sink, 0], [0.7, 0.19, 0.57], { mat: MAT.chitinT, k: 0.03, anim: B });
  s.ell([-0.2, 0.78 - sink, 0], [0.55, 0.11, 0.43], { mat: MAT.wood, k: 0.06, anim: B });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
    s.ell([-0.18 + c * 0.66, 0.66 - sink, n * 0.54], [0.11, 0.08, 0.1], { mat: MAT.rim, k: 0.02, anim: B, rot: [n * 0.5, -a, -c * 0.4] });
  }
  s.horn([[0.4, 0.52 - sink, 0], [0.62, 0.46 - sink, 0], [0.8, 0.34 - sink * 0.6, 0]], [0.17, 0.13, 0.08], { mat: MAT.chitin, k: 0.06, anim: B });
  s.ell([0.66, 0.56 - sink, 0], [0.16, 0.07, 0.17], { mat: MAT.bone, k: 0.02, rot: [0, 0, -0.45], anim: B });
  s.ell([0.76, 0.44 - sink, 0.1], [0.028, 0.028, 0.028], { mat: MAT.eye, k: 0.008, mirror: true, anim: B });
  spike(s, [[0.76, 0.34 - sink * 0.6, 0.08], [0.94, 0.22, 0.2], [1.0, 0.1, 0.12]], 0.035, { mirror: true });
}

function sower() {
  const s = new Sculpt();
  sowerBody(s, 0);
  GARDEN.forEach(([x, z, h, r, mat], i) => cap(s, x, z, 0.8, h, r, mat, i));
  // hanging mycelium that seeds the ground
  for (const [x, z] of [[-0.66, 0.24], [-0.35, 0.5], [0.1, 0.48], [-0.82, 0.05]]) {
    s.tube([[x, 0.6, z], [x - 0.05, 0.36, z * 1.14], [x - 0.14, 0.04, z * 1.2]], [0.022, 0.014, 0.006], { mat: MAT.pale, mat2: MAT.gland, sides: 4, seg: 5, mirror: true, anim: [x * 4, 0.3, 1] });
  }
  for (const [x, ph, fx] of [[0.3, 0, 0.52], [-0.12, Math.PI, -0.1], [-0.52, 0, -0.74]]) {
    limb(s, [[x, 0.48, 0.34], [(x + fx) / 2, 0.46, 0.66], [fx, 0.02, 0.72]], [0.13, 0.1, 0.075], { phase: ph, mat: MAT.flesh, mat2: MAT.chitin, sides: 7 });
    spike(s, [[fx, 0.07, 0.72], [fx + 0.14, 0.0, 0.77]], 0.04, { mirror: true, anim: [ph, 1, 0] });
  }
  s.paint = hide(1.1, 0.2, 0.9);
  return s.build({ tris: 6500, rough: 0.28 });
}

// Rooted: settled onto its belly, legs unwound into roots, the garden grown tall and glowing.
function sower_rooted() {
  const s = new Sculpt();
  sowerBody(s, 0.2);
  GARDEN.forEach(([x, z, h, r, mat], i) => cap(s, x, z, 0.6, h * 2.1, r * 1.3, mat, i));
  for (const [x, z] of [[0.1, 0.13], [-0.25, -0.1], [-0.5, 0.06], [0.36, 0.04]]) {
    s.tube([[x, 0.62, z], [x + 0.03, 0.92, z * 1.5]], [0.025, 0.015], { mat: MAT.pale, sides: 4, seg: 3, anim: [x * 6, 0, 1] });
    s.ball([x + 0.03, 0.95, z * 1.5], 0.055, { mat: MAT.gel, k: 0.008, anim: [x * 6, 0, 1.5] });
  }
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.35, c = Math.cos(a), n = Math.sin(a), L = 1.3 + (i % 3) * 0.18, w = i % 2 ? 0.2 : -0.2;
    const at = (t, y, side = 0) => [-0.14 + c * L * t - n * side, y, n * L * t + c * side];
    s.tube([at(0.4, 0.34), at(0.62, 0.3, w), at(0.82, 0.07), at(1, 0.04, -w * 0.6)], [0.13, 0.095, 0.058, 0.012], { mat: MAT.wood, mat2: MAT.pale, from: 0.55, sides: 6, seg: 10, rib: 0.12, anim: [i, 0, 0.4] });
    if (i % 2) s.ell(at(0.86, 0.1), [0.09, 0.05, 0.09], { mat: MAT.fungusG, k: 0.01 });
  }
  s.paint = hide(1.1, 0.2, 0.9);
  return s.build({ tris: 7500, rough: 0.28 });
}

// Lean faceless stalker: a smooth eyeless wedge of a head, two long blades and swept-back vanes.
function hollow() {
  const s = new Sculpt();
  s.ell([-0.16, 0.56, 0], [0.26, 0.1, 0.1], { mat: MAT.plate, rot: [0, 0, 0.12], anim: B });
  s.horn([[0.02, 0.58, 0], [0.22, 0.72, 0], [0.38, 0.72, 0]], [0.09, 0.05, 0.045], { mat: MAT.chitin, k: 0.05, anim: B });
  s.horn([[0.3, 0.74, 0], [0.5, 0.74, 0], [0.74, 0.62, 0]], [0.085, 0.085, 0.015], { mat: MAT.pale, k: 0.025, anim: B });
  s.ell([0.42, 0.79, 0], [0.19, 0.045, 0.07], { mat: MAT.pale, k: 0.04, rot: [0, 0, -0.2], anim: B });
  plates(s, [[0.04, 0.66, 0, 0.1, 0.05, 0.09], [-0.14, 0.64, 0, 0.11, 0.05, 0.085], [-0.3, 0.6, 0, 0.09, 0.04, 0.07]], { mat: MAT.plate });
  // long vanes swept back from the shoulders: the arrow shape seen from above
  for (const [z, l, y] of [[0.3, 0.98, 0.9], [0.5, 0.68, 0.74]]) {
    s.tube([[0.04, 0.66, 0.06], [-0.34, y, z * 0.65], [-l, y - 0.08, z]], [0.038, 0.03, 0.003], { mat: MAT.chitin, mat2: MAT.boneD, from: 0.6, flat: 0.4, sides: 5, seg: 8, mirror: true, anim: [1, 0, 1], animTip: [1, 0.3, 1] });
  }
  s.tube([[-0.38, 0.55, 0], [-0.7, 0.48, 0], [-1.0, 0.58, 0], [-1.2, 0.72, 0]], [0.055, 0.032, 0.02, 0.003], { mat: MAT.chitin, mat2: MAT.plate, sides: 5, seg: 12, anim: B, animTip: [2, 0.3, 1] });
  // blade arms
  limb(s, [[0.1, 0.6, 0.1], [0.04, 0.66, 0.34], [0.34, 0.48, 0.36]], [0.05, 0.036, 0.03], { w: -0.8, mat: MAT.plate, spur: false });
  s.tube([[0.34, 0.48, 0.36], [0.66, 0.46, 0.34], [0.92, 0.3, 0.24], [1.04, 0.1, 0.16]], [0.03, 0.05, 0.028, 0.002],
    { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, flat: 0.45, sides: 4, seg: 9, mirror: true, anim: [0, -0.7, 0], animTip: [0, -1.2, 0] });
  limb(s, [[-0.3, 0.54, 0.1], [-0.02, 0.4, 0.24], [-0.34, 0.22, 0.24], [-0.18, 0.0, 0.26]], [0.07, 0.045, 0.028, 0.01], { phase: 0, mat: MAT.plate });
  limb(s, [[-0.06, 0.56, 0.09], [0.16, 0.46, 0.27], [0.08, 0.22, 0.3], [0.24, 0.0, 0.3]], [0.04, 0.03, 0.022, 0.006], { phase: Math.PI, mat: MAT.plate });
  s.paint = hide(0.8, 0.3, 0.8);
  return s.build({ tris: 4200, rough: 0.2 });
}

// Unfinished on purpose: two strands wound down its back for a spine, one arm grown far past the other, a face of eyes.
function changeling() {
  const s = new Sculpt();
  s.ell([-0.36, 0.6, 0], [0.24, 0.2, 0.21], { mat: MAT.flesh, anim: B });
  s.ell([0.2, 0.72, 0], [0.26, 0.22, 0.24], { mat: MAT.flesh, k: 0.05, anim: B });
  s.horn([[-0.4, 0.6, 0], [-0.08, 0.64, 0], [0.2, 0.72, 0]], [0.15, 0.1, 0.14], { mat: MAT.fleshT, k: 0.07, anim: B });
  // the double strand, standing clear of the back so it reads from above
  const N = 26, at = (t, off) => { const a = t * Math.PI * 4.6 + off, r = 0.17 * Math.min(1, Math.sin(t * Math.PI) * 2.2 + 0.25); return [-0.98 + t * 1.42, 0.7 + Math.sin(t * Math.PI) * 0.24 + Math.sin(a) * r * 0.8, Math.cos(a) * r * 1.35]; };
  for (const [off, mat] of [[0, MAT.gel], [2.5, MAT.pale]]) s.tube(Array.from({ length: N }, (_, i) => at(i / (N - 1), off)), [0.012, 0.045, 0.05, 0.045, 0.018], { mat, sides: 6, seg: 52, k: 0.004, anim: [1, 0, 1.2] });
  for (let i = 2; i < 17; i++) { const t = i / 18; s.tube([at(t, 0), at(t, 2.5)], [0.02, 0.02], { mat: i % 2 ? MAT.gel : MAT.bone, sides: 4, seg: 2, k: 0.003, anim: [1, 0, 1.2] }); }
  // a blank mask set with too many eyes
  s.horn([[0.36, 0.76, 0], [0.56, 0.8, 0], [0.74, 0.68, 0]], [0.15, 0.16, 0.05], { mat: MAT.chitin, k: 0.05, anim: B });
  s.ell([0.6, 0.86, 0], [0.18, 0.08, 0.15], { mat: MAT.pale, k: 0.02, rot: [0, 0, -0.5], anim: B });
  for (const [x, y, z, r] of [[0.7, 0.87, 0.05, 0.034], [0.63, 0.92, 0.1, 0.026], [0.74, 0.8, 0.11, 0.022], [0.55, 0.95, 0.03, 0.02]]) s.ball([x, y, z], r, { mat: MAT.eye, k: 0.005, mirror: true, anim: B });
  spike(s, [[0.7, 0.66, 0.08], [0.86, 0.56, 0.12], [0.9, 0.44, 0.05]], 0.035, { mirror: true });
  // the great arm: a scythe still growing plates; the small one has only just begun
  s.tube([[0.24, 0.78, 0.2], [0.16, 0.98, 0.5], [0.42, 0.74, 0.7]], [0.12, 0.09, 0.07], { mat: MAT.flesh, mat2: MAT.chitin, sides: 7, seg: 9, rib: 0.1, anim: [0, -0.8, 0] });
  s.tube([[0.42, 0.74, 0.7], [0.82, 0.74, 0.68], [1.1, 0.5, 0.46], [1.2, 0.2, 0.26]], [0.07, 0.105, 0.05, 0.003], { mat: MAT.boneD, mat2: MAT.bone, from: 0.35, flat: 0.45, sides: 5, seg: 12, anim: [0, -0.8, 0], animTip: [0, -1.3, 0] });
  for (let i = 0; i < 3; i++) s.ell([0.18 + i * 0.13, 0.99 - i * 0.09, 0.46 + i * 0.1], [0.1, 0.05, 0.1], { mat: MAT.plate, k: 0.012, rot: [0.5, 0, -0.5], anim: [0, -0.8, 0] });
  s.tube([[0.28, 0.74, -0.2], [0.44, 0.7, -0.38], [0.66, 0.6, -0.32], [0.76, 0.48, -0.24]], [0.07, 0.045, 0.03, 0.004], { mat: MAT.flesh, mat2: MAT.pale, sides: 6, seg: 9, anim: [0, -0.6, 0] });
  // legs, and buds of legs it has not needed yet
  limb(s, [[0.14, 0.62, 0.14], [0.3, 0.6, 0.38], [0.2, 0.28, 0.42], [0.36, 0.0, 0.44]], [0.11, 0.07, 0.045, 0.012], { phase: 0 });
  limb(s, [[-0.4, 0.58, 0.14], [-0.56, 0.68, 0.38], [-0.54, 0.28, 0.4], [-0.68, 0.0, 0.46]], [0.12, 0.08, 0.045, 0.012], { phase: Math.PI });
  for (const [x, z] of [[-0.12, 0.17], [-0.24, 0.2], [0.02, 0.2]]) s.ell([x, 0.56, z], [0.05, 0.07, 0.05], { mat: MAT.sac, k: 0.02, mirror: true, anim: B });
  s.paint = hide(1, 0.24, 1.2);
  return s.build({ tris: 6500, rough: 0.22 });
}

// A seamstress: a stooped body under a bundle of other people's parts, two long needles, thread between them.
function stitcher() {
  const s = new Sculpt();
  s.ell([-0.2, 0.62, 0], [0.32, 0.2, 0.24], { mat: MAT.flesh, anim: B });
  s.horn([[-0.05, 0.66, 0], [0.26, 0.84, 0], [0.5, 0.72, 0]], [0.18, 0.13, 0.1], { mat: MAT.fleshT, k: 0.06, anim: B });
  // the bundle: a sac, a plate, somebody's ribs, a skull, none of them matching
  s.ell([-0.42, 0.92, 0.08], [0.26, 0.22, 0.22], { mat: MAT.sac, k: 0.03, anim: [1, 0, 1] });
  s.ell([-0.16, 0.98, -0.14], [0.22, 0.15, 0.2], { mat: MAT.plate, k: 0.02, rot: [0.4, 0, 0.3], anim: [1, 0, 1] });
  s.ell([-0.6, 0.82, -0.16], [0.17, 0.17, 0.17], { mat: MAT.flesh, k: 0.03, anim: [1, 0, 1] });
  s.ell([-0.2, 1.08, 0.12], [0.14, 0.11, 0.11], { mat: MAT.bone, k: 0.01, anim: [1, 0, 1] });
  for (const z of [0.08, 0.17]) s.ball([-0.08, 1.1, z], 0.028, { mat: MAT.eye, k: 0.004, anim: [1, 0, 1] });
  for (let i = 0; i < 4; i++) s.tube([[-0.68 + i * 0.13, 0.7, 0.26], [-0.72 + i * 0.13, 1.0, 0.3], [-0.62 + i * 0.13, 1.17, 0.06]], [0.035, 0.032, 0.008], { mat: MAT.bone, mat2: MAT.boneD, from: 0.7, sides: 5, seg: 7, anim: [1, 0, 1] });
  // thread wound round all of it
  for (let i = 0; i < 4; i++) { const x = -0.62 + i * 0.17; s.tube(Array.from({ length: 9 }, (_, k) => { const a = k / 8 * Math.PI * 1.7 - 0.6; return [x + k * 0.012, 0.86 + Math.sin(a) * 0.29, Math.cos(a) * 0.31]; }), [0.014, 0.018, 0.014], { mat: MAT.gel, sides: 4, seg: 16, k: 0.003, anim: [1, 0, 1] }); }
  // a narrow face with one good eye
  s.horn([[0.46, 0.74, 0], [0.64, 0.7, 0], [0.84, 0.54, 0]], [0.12, 0.11, 0.02], { mat: MAT.chitin, k: 0.04, anim: B });
  s.ball([0.62, 0.79, 0.07], 0.05, { mat: MAT.eye, k: 0.005, anim: B }); s.ball([0.62, 0.78, -0.08], 0.024, { mat: MAT.eye, k: 0.005, anim: B });
  // the needles
  for (const z of [1, -1]) {
    s.tube([[0.22, 0.76, 0.15 * z], [0.3, 1.12, 0.42 * z], [0.66, 1.2, 0.46 * z]], [0.085, 0.065, 0.05], { mat: MAT.flesh, mat2: MAT.chitin, sides: 6, seg: 9, rib: 0.08, anim: [0, -0.8, 0] });
    s.tube([[0.66, 1.2, 0.46 * z], [1.0, 0.82, 0.32 * z], [1.24, 0.16, 0.14 * z]], [0.055, 0.036, 0.003], { mat: MAT.boneD, mat2: MAT.bone, from: 0.2, sides: 5, seg: 10, anim: [0, -0.8, 0], animTip: [0, -1.3, 0] });
  }
  s.tube([[1.0, 0.82, 0.32], [0.96, 0.6, 0], [1.0, 0.82, -0.32]], [0.012, 0.014, 0.012], { mat: MAT.gel, sides: 4, seg: 10, k: 0.003, anim: [0, -0.8, 0] });
  limb(s, [[0.1, 0.6, 0.15], [0.24, 0.62, 0.4], [0.18, 0.28, 0.46], [0.32, 0.0, 0.5]], [0.1, 0.065, 0.042, 0.012], { phase: 0 });
  limb(s, [[-0.36, 0.58, 0.16], [-0.5, 0.68, 0.42], [-0.5, 0.28, 0.46], [-0.64, 0.0, 0.52]], [0.11, 0.075, 0.045, 0.012], { phase: Math.PI });
  s.paint = hide(1, 0.24, 1.2);
  return s.build({ tris: 6500, rough: 0.22 });
}

export const SIGNATURE_BUILDERS = { cantor, sower, sower_rooted, hollow, changeling, stitcher };
