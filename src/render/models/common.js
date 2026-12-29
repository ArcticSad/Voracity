// Shared anatomy helpers for the model files.
import { MAT, noise3 } from '../sdf.js';

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Jointed limb through `j` (hip..foot), one muscled tube per segment plus joint spurs. Mirrored in z.
 * w>0 walking leg, w<0 striking limb; weight grows from 0 at the hip to w at the tip.
 */
export function limb(s, j, r, { phase = 0, w = 1, mat = MAT.chitin, mat2 = MAT.claw, sides = 6, spur = true, mirror = true, bob = 0.5 } = {}) {
  const n = j.length - 1;
  for (let i = 0; i < n; i++) {
    const r0 = r[i], r1 = r[i + 1], last = i === n - 1;
    const a = mix(j[i], j[i + 1], 0.5); a[1] += r0 * 0.25;
    s.tube([j[i], a, j[i + 1]], [r0 * 0.85, (r0 + r1) * 0.62, last ? r1 : r1 * 0.95], {
      mat, mat2: last ? mat2 : mat, from: 0.62, sides, seg: 3, mirror, ease: 1,
      anim: [phase, w * i / n, i ? 0 : bob], animTip: [phase, w * (i + 1) / n, 0],
    });
    if (spur && !last) {
      const k = j[i + 1], out = [k[0] - (j[i][0] + j[i + 2][0]) / 2, k[1] - (j[i][1] + j[i + 2][1]) / 2, k[2] - (j[i][2] + j[i + 2][2]) / 2];
      const l = Math.hypot(...out) || 1;
      s.tube([k, add(k, out, r0 * 1.5 / l)], [r1 * 0.75, 0.004], { mat: MAT.chitin, mat2: MAT.boneD, sides: 4, seg: 2, mirror, anim: [phase, w * (i + 1) / n, 0] });
    }
  }
}

/** tapered spike / horn / tusk */
export function spike(s, pts, r, o = {}) {
  s.tube(pts, [r, r * 0.6, 0.003], { mat: MAT.boneD, mat2: MAT.bone, from: 0.45, sides: 5, seg: 4, anim: [0, 0, 1], ...o });
}

/** overlapping armour plates marching along a spine; pts = [[x,y,z, rx,ry,rz]] */
export function plates(s, pts, { mat = MAT.chitinT, tilt = 0.28, k = 0.012, anim = [0, 0, 1] } = {}) {
  for (const p of pts) {
    s.ell([p[0], p[1], p[2]], [p[3], p[4], p[5]], { mat, k, rot: [0, 0, tilt], anim });
    // pale raised rim at the trailing edge with a dark groove behind it, so segments read from above
    s.ell([p[0] - p[3] * 0.66, p[1] + p[4] * 0.1, p[2]], [p[3] * 0.17, p[4] * 0.98, p[5] * 1.01], { mat: MAT.rim, k: 0.006, rot: [0, 0, tilt], anim });
    s.ell([p[0] - p[3] * 0.98, p[1] - p[4] * 0.02, p[2]], [p[3] * 0.15, p[4] * 0.95, p[5] * 0.97], { mat: MAT.plate, k: 0.006, rot: [0, 0, tilt], anim });
  }
}

export function eyes(s, c, r, anim = [0, 0, 1]) {
  s.ell(c, r, { mat: MAT.eye, k: 0.008, mirror: true, anim });
}

/** mottling + counter-shading: darker saddle stripes on top, paler belly */
export function hide(scale = 1, stripe = 0.35, height = 1) {
  return (c, x, y, z, nx, ny, nz, surf, j) => {
    if (surf[j * 2 + 1] > 0.3) return;
    const m = noise3(x * 7 / scale, y * 7 / scale, z * 7 / scale);
    if (ny > 0.35) {
      const st = Math.sin(x * 22 / scale + m * 5);
      if (st > 0.35) c.multiplyScalar(1 - stripe * Math.min(1, (st - 0.35) * 3));
    }
    if (ny < -0.2) c.multiplyScalar(1.18);
    if (m > 0.64) c.multiplyScalar(0.72);
    c.multiplyScalar(0.72 + 0.38 * Math.min(1, Math.max(0, y / height)));
  };
}
export { add, mix };
