// Organ anatomy (buildings). Centred at origin, footprint size x size tiles, sits on y=0.
// aAnim.y = sway weight, aAnim.z = breathing weight, aAnim.x = phase.
import { Sculpt, MAT } from '../sdf.js';
import { spike, hide } from './common.js';

const B = [0, 0, 1], TAU = Math.PI * 2;
const rnd = i => { const v = Math.sin(i * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v); };
const polar = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
const ring = (n, fn, off = 0) => { for (let i = 0; i < n; i++) fn((i + off) / n * TAU, i); };

/** creeping root tendrils and an uneven flesh skirt so organs grow out of the creep */
function roots(s, R, n = 9, { pad = true, mat = MAT.flesh } = {}) {
  if (pad) {
    s.ell([0, -0.04, 0], [R * 0.86, R * 0.15, R * 0.86], { mat, k: 0.18 * R });
    ring(n, (a, i) => s.ell(polar(a + rnd(i + 2) * 0.4, R * (0.74 + rnd(i) * 0.18), -0.035),
      [R * (0.24 + rnd(i + 7) * 0.14), R * 0.085, R * (0.2 + rnd(i + 3) * 0.12)], { mat, k: 0.16 * R }), 0.65);
  }
  ring(n, (a, i) => {
    const b = a + (rnd(i) - 0.5) * 0.6, c = a + (rnd(i + 9) - 0.5) * 0.9, L = R * (1.02 + rnd(i + 5) * 0.3);
    s.tube([polar(a, R * 0.45, R * 0.13), polar(b, R * 0.8, R * 0.07), polar(c, L, 0.012), polar(c + (rnd(i + 1) - 0.5) * 0.3, L * 1.14, -0.04)],
      [R * 0.085, R * 0.055, R * 0.026, R * 0.004], { mat, mat2: MAT.chitin, sides: 5, seg: 8, rib: 0.14 });
    // side rootlet
    s.tube([polar(b, R * 0.8, R * 0.05), polar(b + 0.3, R * 1.0, 0.0), polar(b + 0.42, R * 1.14, -0.03)],
      [R * 0.03, R * 0.018, R * 0.003], { mat: MAT.chitin, sides: 3, seg: 3 });
  }, 0.3);
}

function heart() {
  const s = new Sculpt();
  roots(s, 2.45, 14);
  s.ell([-0.1, 1.15, 0.05], [1.15, 1.2, 1.05], { mat: MAT.raw, k: 0.3, rot: [0, 0, 0.25], anim: B });
  s.ell([0.42, 1.55, -0.38], [0.75, 0.72, 0.68], { mat: MAT.flesh, k: 0.18, anim: [2.1, 0, 1] });
  s.ell([-0.5, 1.7, 0.42], [0.66, 0.62, 0.6], { mat: MAT.fleshT, k: 0.18, anim: [4.2, 0, 1] });
  // arteries leaving the crown
  for (const [p, a] of [[[[-0.2, 1.9, 0.0], [-0.1, 2.75, -0.05], [-0.7, 2.95, -0.2], [-1.2, 2.3, -0.4]], 0.27], [[[0.4, 1.9, -0.3], [0.7, 2.6, -0.5], [1.3, 2.35, -0.9]], 0.2], [[[-0.3, 2.0, 0.5], [-0.2, 2.6, 0.85], [0.35, 2.45, 1.2]], 0.17]]) {
    s.tube(p, [a, a * 0.85, a * 0.8], { mat: MAT.raw, mat2: MAT.membrane, sides: 9, seg: 12, rib: 0.08, anim: B });
    s.tube([p[p.length - 1], polar(Math.atan2(p.at(-1)[2], p.at(-1)[0]), 1.85, 1.2), polar(Math.atan2(p.at(-1)[2], p.at(-1)[0]) + 0.2, 2.2, 0.1)], [a * 0.8, a * 0.6, a * 0.5], { mat: MAT.membrane, sides: 8, seg: 10, rib: 0.1, anim: [1, 0, 0.6] });
  }
  // surface veins
  ring(9, (a, i) => s.tube([polar(a, 1.0, 0.25), polar(a + 0.25, 1.22, 0.95 + rnd(i) * 0.3), polar(a + 0.05, 0.9, 1.7 + rnd(i + 3) * 0.3), polar(a + 0.3, 0.35, 2.25)],
    [0.09, 0.07, 0.04, 0.015], { mat: MAT.chitin, mat2: MAT.flesh, sides: 5, seg: 10, anim: B }));
  // cage of ribs
  ring(7, (a, i) => {
    const h = 2.1 + rnd(i + 2) * 0.55;
    s.tube([polar(a, 2.05, -0.05), polar(a, 2.15, h * 0.55), polar(a + 0.07, 1.6, h), polar(a + 0.12, 0.95, h * 1.06)], [0.23, 0.17, 0.11, 0.008],
      { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, sides: 8, seg: 12, knuckle: 4, anim: [i, 0.04, 0] });
    s.ell(polar(a, 2.03, 0.12), [0.34, 0.3, 0.34], { mat: MAT.chitinT, k: 0.06 });
  }, 0.4);
  ring(6, (a, i) => s.ball(polar(a, 1.55, 0.36), 0.16 + rnd(i) * 0.07, { mat: MAT.gland, k: 0.04, anim: [i, 0, 1] }), 0.1);
  s.paint = hide(2.2, 0.15, 2);
  return s.build({ tris: 12000, rough: 0.35 });
}

function ventricle() {
  const s = new Sculpt();
  roots(s, 0.98, 7);
  // one muscular chamber, wrung by bands
  s.ell([0, 0.5, 0], [0.62, 0.54, 0.58], { mat: MAT.raw, anim: B });
  s.ell([0.18, 0.78, -0.14], [0.36, 0.34, 0.34], { mat: MAT.flesh, k: 0.1, anim: [2.1, 0, 1] });
  ring(3, (a, i) => s.tube([polar(a, 0.64, 0.14), polar(a + 0.5, 0.66, 0.6), polar(a + 1.1, 0.4, 0.98), polar(a + 1.7, 0.12, 1.06)],
    [0.08, 0.07, 0.045, 0.015], { mat: MAT.chitin, mat2: MAT.flesh, sides: 5, seg: 10, anim: B }));
  // thick arteries looping out into the ground
  ring(3, (a, i) => s.tube([polar(a, 0.2, 0.9), polar(a + 0.1, 0.55, 1.22 - i * 0.08), polar(a + 0.2, 0.86, 0.8), polar(a + 0.25, 0.94, -0.02)],
    [0.15, 0.13, 0.11, 0.13], { mat: MAT.raw, mat2: MAT.membrane, sides: 9, seg: 16, rib: 0.1, anim: [i * 2, 0, 0.8], animTip: [i * 2, 0, 0] }), 0.2);
  // bone clasps holding the chamber down
  ring(4, (a, i) => {
    s.tube([polar(a, 0.96, -0.04), polar(a, 0.94, 0.55), polar(a + 0.08, 0.66, 0.96), polar(a + 0.12, 0.36, 0.98)], [0.12, 0.09, 0.055, 0.006],
      { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, sides: 7, seg: 10, knuckle: 3, anim: [i, 0.04, 0] });
    s.ell(polar(a, 0.92, 0.1), [0.16, 0.15, 0.16], { mat: MAT.chitinT, k: 0.04 });
  }, 0.5);
  s.ball([0.1, 1.04, 0.08], 0.13, { mat: MAT.gland, k: 0.03, anim: [1, 0, 1.4] });
  s.paint = hide(1.2, 0.18, 1);
  return s.build({ tris: 6000, rough: 0.35 });
}

function gnawer() {
  const s = new Sculpt();
  roots(s, 0.98, 6, { mat: MAT.fleshT });
  s.ell([-0.18, 0.42, 0], [0.56, 0.42, 0.56], { mat: MAT.fleshT, anim: B });
  s.ell([-0.3, 0.66, 0], [0.42, 0.24, 0.46], { mat: MAT.chitinT, k: 0.03, rot: [0, 0, 0.3], anim: B });
  s.horn([[0.0, 0.55, 0], [0.34, 0.6, 0], [0.52, 0.3, 0]], [0.34, 0.26, 0.22], { mat: MAT.chitin, k: 0.08, anim: B });
  s.ball([0.66, 0.16, 0], 0.22, { mat: MAT.black, sub: true, k: 0.04 });
  // grinding jaws
  for (const [a, sg] of [[0.55, 1], [-0.55, -1]]) {
    s.tube([[0.2, 0.55, 0.4 * sg], [0.62, 0.55, 0.58 * sg], [0.95, 0.26, 0.34 * sg], [0.9, 0.02, 0.08 * sg]], [0.17, 0.13, 0.08, 0.01],
      { mat: MAT.chitin, mat2: MAT.bone, from: 0.55, sides: 7, seg: 10, anim: [a, 0, 0], animTip: [sg > 0 ? 0 : Math.PI, 0.25, 0] });
  }
  for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; spike(s, [[0.66 + Math.cos(a) * 0.1, 0.36 - Math.abs(a) * 0.08, Math.sin(a) * 0.24], [0.8 + Math.cos(a) * 0.1, 0.16, Math.sin(a) * 0.18]], 0.045, { mat: MAT.tooth, mat2: MAT.tooth }); }
  for (let i = 0; i < 4; i++) spike(s, [[-0.05 - i * 0.17, 0.88 - i * i * 0.03, 0], [-0.22 - i * 0.19, 1.12 - i * 0.1, 0]], 0.08);
  s.ell([0.18, 0.72, 0.3], [0.13, 0.11, 0.11], { mat: MAT.gland, mirror: true, k: 0.03, anim: [1, 0, 1] });
  s.paint = hide(1.2, 0.2, 0.9);
  return s.build({ tris: 5500, rough: 0.5 });
}

function proboscis() {
  const s = new Sculpt();
  roots(s, 0.96, 8);
  s.ell([0, 0.3, 0], [0.6, 0.34, 0.6], { mat: MAT.fleshT, anim: B });
  ring(6, (a, i) => s.ell(polar(a, 0.34, 0.5), [0.24, 0.13, 0.17], { mat: MAT.chitinT, k: 0.02, rot: [0, -a, -0.45], anim: B }));
  s.ell([0, 0.56, 0], [0.24, 0.2, 0.24], { mat: MAT.gland, k: 0.04, anim: [2, 0, 1.6] });
  // three thin ringed drinking hoses arching out into the vent
  ring(3, (a, i) => {
    s.tube([polar(a, 0.2, 0.46), polar(a, 0.44, 0.92), polar(a + 0.1, 0.78, 0.9), polar(a + 0.16, 0.95, 0.4), polar(a + 0.2, 0.96, -0.04)],
      [0.12, 0.09, 0.07, 0.06, 0.085], { mat: MAT.membrane, mat2: MAT.chitin, from: 0.8, sides: 8, seg: 22, rib: 0.16, anim: [i * 2, 0, 0.6], animTip: [i * 2, 0, 0] });
    spike(s, [polar(a + 1.05, 0.5, 0.2), polar(a + 1.05, 0.82, 0.62), polar(a + 1.05, 0.7, 0.98)], 0.09, { sides: 6, seg: 6 });
  }, 0.15);
  s.paint = hide(1.2, 0.2, 0.9);
  return s.build({ tris: 5500, rough: 0.35 });
}

function gizzard() {
  const s = new Sculpt();
  roots(s, 1.45, 10);
  s.ell([0, 0.62, 0], [1.05, 0.66, 0.92], { mat: MAT.flesh, anim: B });
  // muscular grinding bands clad in plate
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36, r = 0.92 - (i - 2) * (i - 2) * 0.07;
    s.tube([[x, 0.05, -r], [x, 0.95, -r * 0.72], [x, 1.32 - (i - 2) * (i - 2) * 0.055, 0], [x, 0.95, r * 0.72], [x, 0.05, r]], [0.1, 0.16, 0.18, 0.16, 0.1],
      { mat: i % 2 ? MAT.chitinT : MAT.boneD, sides: 7, seg: 16, anim: [i * 1.2, 0, 1] });
  }
  s.horn([[0.8, 0.7, 0], [1.2, 0.85, 0], [1.3, 0.45, 0]], [0.34, 0.24, 0.2], { mat: MAT.raw, k: 0.08, anim: B });
  s.ball([1.36, 0.4, 0], 0.15, { mat: MAT.black, sub: true });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; spike(s, [[1.35, 0.45 + Math.sin(a) * 0.19, Math.cos(a) * 0.2], [1.5, 0.38 + Math.sin(a) * 0.1, Math.cos(a) * 0.1]], 0.04, { mat: MAT.tooth, mat2: MAT.tooth }); }
  s.tube([[-0.9, 0.6, 0.2], [-1.3, 0.9, 0.5], [-1.2, 0.05, 1.0]], [0.2, 0.16, 0.14], { mat: MAT.membrane, sides: 8, seg: 10, rib: 0.14, anim: B });
  s.tube([[-0.9, 0.6, -0.2], [-1.3, 0.9, -0.5], [-1.2, 0.05, -1.0]], [0.2, 0.16, 0.14], { mat: MAT.membrane, sides: 8, seg: 10, rib: 0.14, anim: [2, 0, 1] });
  s.paint = hide(1.6, 0.2, 1.2);
  return s.build({ tris: 7000, rough: 0.35 });
}

function cortex() {
  const s = new Sculpt();
  roots(s, 1.45, 10, { mat: MAT.pale });
  ring(7, a => s.ell(polar(a, 0.86, 0.3), [0.36, 0.44, 0.36], { mat: MAT.chitinT, k: 0.03 }));
  s.ell([0, 0.62, 0], [0.86, 0.42, 0.86], { mat: MAT.pale, anim: B });
  s.ell([0, 1.0, 0.34], [0.86, 0.56, 0.44], { mat: MAT.brain, k: 0.03, anim: B });
  s.ell([0, 1.0, -0.34], [0.86, 0.56, 0.44], { mat: MAT.brain, k: 0.03, anim: B });
  // convolutions
  for (const sg of [1, -1]) for (let i = 0; i < 8; i++) {
    const u = -0.72 + i * 0.205, w = Math.sqrt(Math.max(0.05, 1 - (u / 0.9) ** 2));
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const t = 0.12 + j / 6 * 1.4, wob = (j % 2 ? 1 : -1) * 0.1 * (i % 2 ? 1 : -1);
      pts.push([u * (1 - j * 0.015) + wob, 1.0 + Math.sin(t) * 0.57 * w, sg * (0.34 + Math.cos(t) * 0.45 * w)]);
    }
    s.tube(pts, [0.05, 0.095, 0.095, 0.05], { mat: MAT.brain, mat2: MAT.brain, sides: 6, seg: 14, anim: B });
  }
  ring(5, (a, i) => {
    s.tube([polar(a, 1.05, 0.2), polar(a, 1.28, 0.9), polar(a, 1.05, 1.35)], [0.1, 0.06, 0.035], { mat: MAT.chitin, mat2: MAT.pale, sides: 6, seg: 8, anim: [i, 0.06, 0] });
    s.ball(polar(a, 1.05, 1.37), 0.1, { mat: MAT.gel, k: 0.02, anim: [i, 0.06, 0] });
  }, 0.5);
  return s.build({ tris: 8000 });
}

function bilevat() {
  const s = new Sculpt();
  roots(s, 1.45, 11);
  s.ell([0, 0.34, 0], [1.08, 0.46, 1.08], { mat: MAT.fleshT });
  s.ell([0, 0.98, 0], [0.82, 0.7, 0.82], { mat: MAT.acid, k: 0.07, anim: B });
  s.ell([0, 1.52, 0], [0.5, 0.24, 0.5], { mat: MAT.fleshT, k: 0.1, anim: B });
  s.ball([0, 1.82, 0], 0.27, { mat: MAT.black, sub: true, k: 0.06 });
  s.ball([0, 1.56, 0], 0.17, { mat: MAT.acid, k: 0.01, anim: [1, 0, 2] });
  // ligaments caging the translucent belly
  ring(6, (a, i) => {
    s.tube([polar(a, 1.05, 0.15), polar(a, 1.02, 0.85), polar(a, 0.68, 1.55), polar(a, 0.32, 1.66)], [0.16, 0.09, 0.08, 0.06], { mat: MAT.chitin, mat2: MAT.chitinT, sides: 7, seg: 12, knuckle: 4, anim: B });
    spike(s, [polar(a, 1.03, 0.82), polar(a, 1.42, 1.18 + rnd(i) * 0.2)], 0.08);
  });
  ring(5, (a, i) => s.ball(polar(a, 1.15, 0.2), 0.16 + rnd(i) * 0.1, { mat: MAT.sac, k: 0.05, anim: [i * 2, 0, 1.5] }), 0.45);
  return s.build({ tris: 7000 });
}

function helix() {
  const s = new Sculpt();
  roots(s, 1.42, 11);
  // long low womb: a smooth cradle under an open double helix
  s.ell([0, 0.2, 0], [1.22, 0.36, 0.74], { mat: MAT.fleshT, anim: B });
  for (const sg of [1, -1]) s.horn([[-1.1, 0.2, 0.2 * sg], [0, 0.34, 0.66 * sg], [1.1, 0.2, 0.2 * sg]], [0.16, 0.24, 0.16], { mat: MAT.chitin, k: 0.04 });
  const strand = (h, t) => {
    const a = t * TAU * 1.5 + h * Math.PI, arch = Math.sin(t * Math.PI), w = 0.3 + arch * 0.24;
    return [-1.22 + t * 2.44, 0.3 + arch * 0.8 + Math.cos(a) * w, Math.sin(a) * w * 1.15];
  };
  for (let h = 0; h < 2; h++) {
    const pts = Array.from({ length: 21 }, (_, i) => strand(h, i / 20));
    s.tube(pts, t => 0.085 + Math.sin(t * Math.PI) * 0.06, { mat: h ? MAT.plate : MAT.strand, mat2: h ? MAT.plate : MAT.strand, sides: 8, seg: 44, rib: 0.15, anim: [h * 3, 0.02, 0.4] });
  }
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    s.tube([strand(0, t), strand(1, t)], [0.028, 0.014, 0.028], { mat: MAT.bone, sides: 4, seg: 3, anim: [i, 0.02, 0] });
  }
  [[-0.56, 0.6, 0, 0.23], [0.02, 0.66, 0, 0.3], [0.58, 0.58, 0, 0.21]].forEach(([x, y, z, r], i) => {
    s.ell([x, y, z], [r * 1.1, r, r * 0.95], { mat: MAT.gland, k: 0.015, anim: [i * 2, 0, 1.8] });
    s.ell([x + 0.04, y + r * 0.78, z], [r * 0.5, r * 0.3, r * 0.26], { mat: MAT.raw, k: 0.03, anim: [i * 2, 0, 1.8] });
  });
  // three pairs of bone tusks arching over from the flanks
  for (let i = 0; i < 3; i++) for (const sg of [1, -1]) {
    const x = -0.72 + i * 0.72, h = i === 1 ? 1.55 : 1.2;
    s.tube([[x, 0.05, 1.08 * sg], [x, h * 0.62, 1.14 * sg], [x, h * 1.02, 0.74 * sg], [x + 0.04, h * 1.06, 0.3 * sg]], [0.14, 0.1, 0.055, 0.006],
      { mat: MAT.boneD, mat2: MAT.bone, from: 0.4, sides: 6, seg: 11 });
  }
  return s.build({ tris: 9500, rough: 0.2 });
}

function broodpit() {
  const s = new Sculpt();
  roots(s, 1.45, 11, { pad: false });
  // crater wall
  ring(12, (a, i) => s.ell(polar(a, 1.02, 0.1 + rnd(i) * 0.1), [0.4, 0.38 + rnd(i + 4) * 0.14, 0.4], { mat: MAT.flesh, k: 0.16, anim: [i, 0, 0.5] }));
  s.ell([0, -0.05, 0], [0.95, 0.17, 0.95], { mat: MAT.raw, k: 0.06 });
  ring(8, (a, i) => s.ell(polar(a, 1.05, 0.45), [0.27, 0.16, 0.3], { mat: MAT.chitinT, k: 0.025, rot: [0, -a, 0.35] }), 0.5);
  // egg clutch
  [[0, 0, 0.34], [0.46, 0.2, 0.25], [-0.32, 0.42, 0.24], [-0.45, -0.22, 0.27], [0.18, -0.48, 0.23], [0.3, 0.52, 0.19]].forEach(([x, z, r], i) => {
    s.ell([x, r * 0.95, z], [r * 0.82, r * 1.15, r * 0.82], { mat: MAT.gland, k: 0.02, anim: [i * 1.7, 0, 1.6] });
  });
  ring(5, (a, i) => spike(s, [polar(a, 1.18, 0.35), polar(a, 1.3, 0.95), polar(a, 0.92, 1.15 + rnd(i) * 0.2)], 0.11, { sides: 6, seg: 8 }), 0.15);
  s.paint = hide(1.2, 0.15, 0.6);
  return s.build({ tris: 8000, rough: 0.4 });
}

function warden() {
  const s = new Sculpt();
  roots(s, 1.48, 10);
  s.ell([-0.25, 0.48, 0], [1.1, 0.68, 1.02], { mat: MAT.flesh, anim: B });
  s.ell([0.95, 0.3, 0], [0.55, 0.6, 0.52], { mat: MAT.black, sub: true, k: 0.08 });
  // ribbed arch den
  for (let i = 0; i < 5; i++) {
    const x = 0.95 - i * 0.45, r = 0.95 - i * i * 0.02 - (i === 0 ? 0.12 : 0), h = 1.55 - (i - 1.4) * (i - 1.4) * 0.09;
    s.tube([[x + 0.06, -0.05, -r], [x, h * 0.8, -r * 0.8], [x - 0.1, h, 0], [x, h * 0.8, r * 0.8], [x + 0.06, -0.05, r]], [0.13, 0.15, 0.1, 0.15, 0.13],
      { mat: MAT.boneD, mat2: MAT.boneD, sides: 7, seg: 18, knuckle: 3, anim: [i, 0, 0.5] });
    s.ell([x - 0.2, h * 0.86, 0], [0.24, 0.18, r * 0.66], { mat: MAT.chitinT, k: 0.03, rot: [0, 0, 0.25], anim: B });
    spike(s, [[x - 0.1, h, 0], [x - 0.4, h + 0.42, 0]], 0.1);
  }
  for (const sg of [1, -1]) spike(s, [[1.05, 0.05, 0.8 * sg], [1.48, 0.45, 0.9 * sg], [1.38, 1.0, 0.55 * sg]], 0.14, { sides: 7, seg: 9 });
  for (let i = 0; i < 6; i++) spike(s, [[1.0, 1.04 - Math.abs(i - 2.5) * 0.09, -0.4 + i * 0.16], [1.1, 0.72, -0.34 + i * 0.136]], 0.045, { mat: MAT.tooth, mat2: MAT.tooth });
  s.ell([0.45, 0.45, 0], [0.16, 0.14, 0.3], { mat: MAT.ember, k: 0.02, anim: [0, 0, 1] });
  s.paint = hide(1.6, 0.2, 1.4);
  return s.build({ tris: 9000, rough: 0.4 });
}

function crucible() {
  const s = new Sculpt();
  roots(s, 1.96, 14);
  s.ell([0, 0.45, 0], [1.45, 0.7, 1.45], { mat: MAT.flesh, anim: B });
  s.ell([0, 1.15, 0], [0.95, 0.55, 0.95], { mat: MAT.fleshT, k: 0.15, anim: B });
  s.ball([0, 2.0, 0], 0.66, { mat: MAT.black, sub: true, k: 0.14 });
  s.ball([0, 1.34, 0], 0.46, { mat: MAT.strand, k: 0.03, anim: [0, 0, 1.6] });
  ring(6, (a, i) => {
    s.tube([polar(a, 1.6, -0.05), polar(a, 1.85, 1.35), polar(a + 0.08, 1.35, 2.45), polar(a + 0.12, 0.6, 2.7 + rnd(i) * 0.3)], [0.34, 0.25, 0.16, 0.01],
      { mat: MAT.chitin, mat2: MAT.bone, from: 0.6, sides: 9, seg: 14, knuckle: 4, anim: [i, 0.03, 0] });
    s.ell(polar(a, 1.52, 0.55), [0.46, 0.5, 0.46], { mat: MAT.chitinT, k: 0.04 });
    s.tube([polar(a + 0.5, 1.55, 0.05), polar(a + 0.52, 1.35, 1.1), polar(a + 0.5, 0.75, 1.55)], [0.16, 0.13, 0.09], { mat: MAT.membrane, mat2: MAT.strand, from: 0.85, sides: 7, seg: 10, rib: 0.15, anim: [i, 0, 1] });
  }, 0.5);
  ring(6, (a, i) => s.ball(polar(a, 1.35, 0.5), 0.2 + rnd(i) * 0.1, { mat: MAT.gland, k: 0.05, anim: [i * 2, 0, 1.4] }));
  s.paint = hide(2, 0.15, 2);
  return s.build({ tris: 11500, rough: 0.35 });
}

// turret base shared shape; the head is a separate mesh that yaws to its target
function spine() {
  const s = new Sculpt();
  roots(s, 0.98, 8);
  s.ell([0, 0.3, 0], [0.6, 0.42, 0.6], { mat: MAT.flesh, anim: B });
  s.horn([[0, 0.3, 0], [0, 0.65, 0], [0, 0.9, 0]], [0.36, 0.22, 0.24], { mat: MAT.chitin, k: 0.1 });
  ring(6, (a, i) => spike(s, [polar(a, 0.55, 0.12), polar(a, 0.88, 0.6 + rnd(i) * 0.2), polar(a, 0.86, 1.0 + rnd(i + 1) * 0.25)], 0.1, { sides: 6 }));
  s.paint = hide(1, 0.15, 0.8);
  const h = new Sculpt();
  h.ell([0.02, 0.1, 0], [0.34, 0.24, 0.27], { mat: MAT.chitinT, anim: B });
  h.ell([0.26, 0.1, 0], [0.18, 0.14, 0.16], { mat: MAT.chitin, k: 0.05 });
  for (const [y, z, l] of [[0.14, 0, 0.95], [0.04, 0.14, 0.82], [0.04, -0.14, 0.82], [0.26, 0.09, 0.7], [0.26, -0.09, 0.7]]) spike(h, [[0.2, y, z], [l, y + 0.04, z * 1.35]], 0.062, { from: 0.3 });
  for (const z of [0.16, -0.16]) spike(h, [[-0.05, 0.22, z], [-0.4, 0.55, z * 2]], 0.07);
  h.ell([0.3, 0.19, 0.11], 0.05, { mat: MAT.eye, mirror: true, k: 0.008 });
  return { geometry: s.build({ tris: 3600, rough: 0.3 }), head: h.build({ tris: 1800 }), headY: 0.92 };
}

function mortar() {
  const s = new Sculpt();
  roots(s, 0.98, 9);
  s.ell([0, 0.36, 0], [0.72, 0.44, 0.72], { mat: MAT.fleshT, anim: B });
  ring(5, (a, i) => s.ell(polar(a, 0.62, 0.32), [0.28, 0.36, 0.28], { mat: MAT.chitinT, k: 0.03 }), 0.5);
  const h = new Sculpt();
  h.ell([-0.18, 0.06, 0], [0.36, 0.34, 0.38], { mat: MAT.sac, anim: [0, 0, 1.3] });
  h.horn([[-0.05, 0.08, 0], [0.2, 0.42, 0], [0.48, 0.75, 0]], [0.27, 0.19, 0.22], { mat: MAT.chitin, k: 0.06 });
  h.ball([0.54, 0.83, 0], 0.16, { mat: MAT.black, sub: true, k: 0.03 });
  h.ball([0.45, 0.72, 0], 0.1, { mat: MAT.acid, k: 0.008 });
  for (const z of [1, -1]) h.tube([[-0.25, 0.25, 0.3 * z], [0.15, 0.6, 0.27 * z], [0.55, 0.92, 0.22 * z]], [0.06, 0.045, 0.012], { mat: MAT.boneD, mat2: MAT.bone, sides: 5, seg: 8 });
  for (let i = 0; i < 3; i++) { const t = 0.3 + i * 0.25; h.ball([-0.05 + t * 0.55, 0.08 + t * 0.7, 0], 0.235 - i * 0.012, { mat: MAT.chitinT, k: 0.01 }); }
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = 0.49 - Math.cos(a) * 0.13, y = 0.77 + Math.cos(a) * 0.1, z = Math.sin(a) * 0.19; spike(h, [[x, y, z], [x + 0.13 - Math.cos(a) * 0.05, y + 0.18 + Math.cos(a) * 0.04, z * 1.3]], 0.045); }
  s.paint = hide(1, 0.2, 0.8);
  return { geometry: s.build({ tris: 3600, rough: 0.3 }), head: h.build({ tris: 3000 }), headY: 0.66 };
}

function carapace() {
  const s = new Sculpt();
  // reaches the tile edges so neighbours knit into one wall
  s.ell([0, 0.2, 0], [0.56, 0.4, 0.56], { mat: MAT.flesh });
  for (const [x, z, h, i] of [[0.2, 0.2, 0.86, 0], [-0.22, 0.16, 0.7, 1], [0.14, -0.24, 0.66, 2], [-0.18, -0.18, 0.92, 3]]) {
    s.ell([x, h * 0.45, z], [0.34, h * 0.6, 0.15], { mat: i % 2 ? MAT.chitinT : MAT.chitin, k: 0.015, rot: [z * 0.7, i * 1.6, -x * 0.7] });
    s.ell([x, h * 0.9, z], [0.2, 0.06, 0.12], { mat: MAT.rim, k: 0.02, rot: [z * 0.7, i * 1.6, -x * 0.7] });
    spike(s, [[x, h * 0.86, z], [x * 1.3, h + 0.24, z * 1.3]], 0.09);
  }
  s.paint = hide(1, 0.2, 0.9);
  return s.build({ tris: 3000, rough: 0.6 });
}

function polyp() {
  const s = new Sculpt();
  roots(s, 0.52, 7);
  s.ell([0, 0.08, 0], [0.34, 0.18, 0.34], { mat: MAT.fleshT, k: 0.08 });
  // low cluster of spore pods splitting open
  [[0.1, 0.02, 0.24], [-0.17, 0.15, 0.17], [-0.08, -0.19, 0.14]].forEach(([x, z, r], i) => {
    s.ell([x, 0.14 + r * 0.7, z], [r, r * 0.85, r], { mat: MAT.fleshT, k: 0.04, anim: [i * 2, 0, 1.4] });
    s.ball([x, 0.14 + r * 1.55, z], r * 0.62, { mat: MAT.black, sub: true, k: 0.02 });
    s.ball([x, 0.14 + r * 0.95, z], r * 0.4, { mat: MAT.gland, k: 0.008, anim: [i * 2, 0, 1.4] });
    ring(4, a => s.tube([[x + Math.cos(a) * r * 0.55, 0.14 + r * 1.15, z + Math.sin(a) * r * 0.55], [x + Math.cos(a) * r * 1.1, 0.14 + r * 1.55, z + Math.sin(a) * r * 1.1], [x + Math.cos(a) * r * 1.55, 0.14 + r * 1.35, z + Math.sin(a) * r * 1.55]],
      [r * 0.2, r * 0.11, 0.004], { mat: MAT.chitinT, mat2: MAT.pale, sides: 4, seg: 4, anim: [i + a, 0, 0], animTip: [i + a, 0.08, 0] }), i * 0.3);
  });
  return s.build({ tris: 3000, rough: 0.4 });
}

function mender() {
  const s = new Sculpt();
  roots(s, 0.96, 8, { mat: MAT.pale });
  s.ell([0, 0.3, 0], [0.62, 0.36, 0.62], { mat: MAT.pale });
  s.ell([0, 0.82, 0], [0.46, 0.5, 0.46], { mat: MAT.gland, k: 0.1, anim: [0, 0, 1.4] });
  ring(5, (a, i) => {
    s.tube([polar(a, 0.55, 0.1), polar(a, 0.66, 0.8), polar(a, 0.42, 1.42), polar(a, 0.14, 1.5)], [0.13, 0.11, 0.08, 0.04], { mat: MAT.fleshT, mat2: MAT.chitinT, sides: 7, seg: 12, anim: [i, 0.04, 0.4] });
    s.tube([polar(a, 0.66, 1.0), polar(a, 0.86, 0.7), polar(a, 0.88, 0.34)], [0.05, 0.022, 0.06], { mat: MAT.pale, mat2: MAT.gland, from: 0.7, sides: 6, seg: 8, anim: [i, 0, 0], animTip: [i, 0.2, 1] });
  }, 0.2);
  return s.build({ tris: 4500 });
}

function synapse() {
  const s = new Sculpt();
  roots(s, 0.98, 8);
  s.ell([0, 0.24, 0], [0.55, 0.32, 0.55], { mat: MAT.fleshT, anim: B });
  // antler-like dendrite tree with nerve nodes at the forks
  ring(3, (a, i) => {
    const fork = polar(a, 0.34, 1.15 + i * 0.12);
    s.tube([polar(a, 0.2, 0.3), polar(a, 0.14, 0.75), fork], [0.14, 0.085, 0.07], { mat: MAT.pale, sides: 7, seg: 9, knuckle: 3, anim: [i, 0.015, 0] });
    s.ball(fork, 0.11, { mat: MAT.gel, k: 0.03, anim: [i * 2, 0, 1.5] });
    for (const d of [-0.7, 0.55]) {
      const tip = polar(a + d, 0.72, 1.75 + rnd(i + d) * 0.35);
      s.tube([fork, polar(a + d * 0.6, 0.62, 1.4), tip], [0.055, 0.035, 0.012], { mat: MAT.pale, mat2: MAT.chitin, sides: 5, seg: 8, anim: [i, 0.015, 0], animTip: [i + d, 0.09, 0] });
      s.tube([polar(a + d * 0.6, 0.62, 1.4), polar(a + d * 1.3, 0.78, 1.52)], [0.026, 0.004], { mat: MAT.chitin, sides: 4, seg: 3, anim: [i, 0.04, 0] });
    }
    s.tube([polar(a, 0.2, 0.75), polar(a + 0.5, 0.6, 0.55), polar(a + 0.8, 0.9, 0.0)], [0.035, 0.028, 0.04], { mat: MAT.membrane, sides: 4, seg: 8 });
  }, 0.3);
  return s.build({ tris: 4800, rough: 0.3 });
}

function siphon() {
  const s = new Sculpt();
  s.ell([0, 0.12, 0], [0.44, 0.24, 0.44], { mat: MAT.fleshT, anim: B });
  s.horn([[0, 0.12, 0], [0, 0.38, 0], [0.1, 0.54, 0]], [0.25, 0.19, 0.22], { mat: MAT.chitin, k: 0.05, anim: B });
  s.ball([0.14, 0.66, 0], 0.15, { mat: MAT.black, sub: true, k: 0.02 });
  s.ball([0.08, 0.53, 0], 0.09, { mat: MAT.gland, k: 0.008, anim: [0, 0, 2] });
  ring(4, a => s.tube([polar(a, 0.12, 0.3), polar(a, 0.4, 0.34), polar(a, 0.5, 0.02)], [0.1, 0.08, 0.1], { mat: MAT.membrane, mat2: MAT.chitinT, sides: 7, seg: 8, rib: 0.12, anim: B }), 0.5);
  return s.build({ tris: 2400 });
}

function ganglion() {
  const s = new Sculpt();
  s.ell([0, 0.12, 0], [0.36, 0.22, 0.36], { mat: MAT.pale, anim: B });
  s.ell([0, 0.28, 0], [0.2, 0.15, 0.2], { mat: MAT.gel, k: 0.04, anim: [0, 0, 1.5] });
  ring(4, a => {
    s.tube([polar(a, 0.2, 0.09), polar(a, 0.52, 0.09)], [0.14, 0.15], { mat: MAT.fleshT, sides: 9, seg: 6, rib: 0.14 });
    spike(s, [polar(a + 0.78, 0.22, 0.14), polar(a + 0.78, 0.38, 0.4), polar(a + 0.78, 0.22, 0.52)], 0.055);
  });
  return s.build({ tris: 1800 });
}

function valve() {
  const s = new Sculpt();
  s.ell([0, 0.1, 0], [0.36, 0.16, 0.32], { mat: MAT.flesh, anim: B });
  s.tube([[-0.52, 0.09, 0], [0.52, 0.09, 0]], [0.14, 0.14], { mat: MAT.fleshT, sides: 9, seg: 10, rib: 0.14 });
  // overlapping chevron shutters pointing the filtered way
  for (let i = 0; i < 3; i++) {
    const x = -0.24 + i * 0.2, w = 0.34 - i * 0.07;
    s.tube([[x - 0.12, 0.08, -w], [x, 0.3, -w * 0.45], [x + 0.14, 0.33, 0], [x, 0.3, w * 0.45], [x - 0.12, 0.08, w]], [0.03, 0.06, 0.07, 0.06, 0.03],
      { mat: i === 2 ? MAT.boneD : MAT.chitinT, sides: 5, seg: 12, anim: [i, 0, 0.6] });
  }
  return s.build({ tris: 1800 });
}

function tendon() {
  const s = new Sculpt();
  s.ell([-0.08, 0.14, 0], [0.36, 0.24, 0.32], { mat: MAT.fleshT, anim: B });
  s.horn([[-0.1, 0.2, 0], [0.08, 0.5, 0], [0.34, 0.5, 0]], [0.18, 0.12, 0.13], { mat: MAT.chitin, k: 0.05 });
  s.ball([0.44, 0.49, 0], 0.09, { mat: MAT.black, sub: true });
  for (const z of [0.1, -0.1]) spike(s, [[0.3, 0.56, z], [0.5, 0.62, z * 1.3], [0.62, 0.48, z * 0.6]], 0.05);
  for (const z of [0.13, -0.13]) s.tube([[-0.34, 0.06, z * 2], [-0.1, 0.56, z * 1.4], [0.3, 0.6, z]], [0.07, 0.045, 0.03], { mat: MAT.membrane, mat2: MAT.bone, sides: 6, seg: 9 });
  s.tube([[-0.52, 0.09, 0], [-0.2, 0.12, 0]], [0.14, 0.15], { mat: MAT.fleshT, sides: 9, seg: 6, rib: 0.14 });
  return s.build({ tris: 1800 });
}

function crossvein() {
  const s = new Sculpt();
  s.tube([[-0.5, 0.08, 0], [0.5, 0.08, 0]], [0.16, 0.16], { mat: MAT.fleshT, sides: 9, seg: 10, rib: 0.14 });
  s.tube([[0, 0.05, -0.52], [0, 0.14, -0.3], [0, 0.34, 0], [0, 0.14, 0.3], [0, 0.05, 0.52]], [0.15, 0.14, 0.13, 0.14, 0.15], { mat: MAT.membrane, sides: 9, seg: 14, rib: 0.14 });
  for (const x of [0.24, -0.24]) s.tube([[x, 0, -0.14], [x * 0.9, 0.34, 0], [x, 0, 0.14]], [0.05, 0.035, 0.05], { mat: MAT.boneD, sides: 5, seg: 8 });
  return s.build({ tris: 900 });
}

// half-buried ribbed artery. Straight runs W->E; corner joins the W edge to the S (+z) edge; stub is W edge->centre.
function veinShape(pts, seg) {
  const s = new Sculpt();
  s.tube(pts, [0.17, 0.17], { mat: MAT.pale, sides: 10, seg, rib: 0.09 });
  const g = s.build({});
  g.computeBoundingSphere();
  return g;
}
export const veinGeometries = () => ({
  straight: veinShape([[-0.53, 0.05, 0], [0, 0.05, 0], [0.53, 0.05, 0]], 14),
  corner: veinShape([[-0.53, 0.05, 0], [-0.3, 0.05, 0.02], [-0.1, 0.05, 0.1], [-0.02, 0.05, 0.3], [0, 0.05, 0.53]], 14),
  stub: veinShape([[-0.53, 0.045, 0], [-0.04, 0.045, 0]], 8),
});

const single = fn => () => ({ geometry: fn() });
export const ORGAN_BUILDERS = {
  heart: single(heart), gnawer: single(gnawer), proboscis: single(proboscis), gizzard: single(gizzard), cortex: single(cortex),
  bilevat: single(bilevat), helix: single(helix), broodpit: single(broodpit), warden: single(warden), crucible: single(crucible),
  spine, mortar, carapace: single(carapace), polyp: single(polyp), mender: single(mender), synapse: single(synapse),
  ventricle: single(ventricle), siphon: single(siphon), ganglion: single(ganglion), valve: single(valve), tendon: single(tendon), crossvein: single(crossvein),
  vein: () => ({ geometry: veinGeometries().straight }),
};
