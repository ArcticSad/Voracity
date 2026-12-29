// Draws world.projectiles (as one-frame particles) and bioelectric bolts.
import { F } from './atlas.js';

const R = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const c3 = (r, g, b) => ({ r, g, b, r1: r, g1: g, b1: b });

export function createProjectileDrawer({ P, ground, lights }) {
  const spawn = P.spawn;
  const bolts = [];
  const trail = new WeakMap();

  // segment of a bolt or shaft, centred between two points
  function seg(a, b, width, color, add, alpha = 1, frame = F.SPARK) {
    spawn({
      x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2,
      ax: (b[0] - a[0]) * 0.62, ay: (b[1] - a[1]) * 0.62, az: (b[2] - a[2]) * 0.62,
      s0: width, s1: width, frame, once: 1, lit: 0, add, a: alpha, soft: 0, ...color,
    });
  }
  const dot = (x, y, z, size, color, add, frame = F.GLOW, alpha = 1, lit = 0) =>
    spawn({ x, y, z, s0: size, s1: size, frame, once: 1, lit, add, a: alpha, soft: 0, ...color });

  function drawProjectiles(projectiles, dt, alpha) {
    for (const p of projectiles) {
      const x = lerp(p.px ?? p.x, p.x, alpha), z = lerp(p.py ?? p.y, p.y, alpha);
      const y = ground(x, z) + Math.max(0.2, lerp(p.pz ?? p.z ?? 0.5, p.z ?? 0.5, alpha));
      let dx = p.x - (p.px ?? p.x), dz = p.y - (p.py ?? p.y), dy = (p.z ?? 0) - (p.pz ?? p.z ?? 0);
      if (!dx && !dz) { dx = (p.tx ?? p.x + 1) - p.x; dz = (p.ty ?? p.y) - p.y; }
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      const back = k => [x - dx * k, y - dy * k, z - dz * k];
      const head = [x, y, z];
      let acc = (trail.get(p) || 0) + dt;
      if (p.kind === 'bile' || p.kind === 'mortar') {
        // a heavy translucent slug of murk with a sagging tail and a thin vapour trail
        const s = p.kind === 'mortar' || p.aoe > 1.7 ? 0.26 : 0.18;
        seg(back(s * 3.6), back(s * 0.4), s * 0.55, c3(0.11, 0.085, 0.012), 0, 0.55, F.DROP);
        seg(back(s * 1.5), [x + dx * s, y + dy * s, z + dz * s], s * 0.95, c3(0.21, 0.16, 0.018), 0, 0.82, F.DROP);
        dot(x - dx * s * 0.2, y - dy * s * 0.2, z - dz * s * 0.2, s * 0.55, c3(0.08, 0.055, 0.006), 0, F.DROP, 0.85);
        dot(x + dx * s * 0.3, y + s * 0.4, z + dz * s * 0.3, s * 0.2, c3(0.75, 0.66, 0.26), 0, F.DROP, 0.8);
        while (acc > 0.03) {
          acc -= 0.03;
          spawn({ x: x - dx * s * 2 + R(-0.05, 0.05), y: y - dy * s * 2, z: z - dz * s * 2 + R(-0.05, 0.05), vy: R(0.05, 0.3), drag: 1, curl: 0.3, wind: 0.4, frame: Math.random() < 0.5 ? F.WISP : F.SMOKE + 1,
            s0: s * 0.35, s1: s * R(1, 1.7), rot: R(-3, 3), life: R(0.6, 1.1), a: 0.3, ground: ground(x, z), ...c3(0.34, 0.33, 0.2) });
          if (Math.random() < 0.25) spawn({ x, y, z, vy: R(-0.5, 0.3), grav: 8, frame: F.DROP, s0: s * 0.22, s1: s * 0.1, life: R(0.25, 0.5), a: 0.8, ground: ground(x, z), ...c3(0.16, 0.12, 0.012) });
        }
      } else if (p.kind === 'sting') {
        seg(back(0.5), head, 0.11, c3(0.8, 0.7, 0.5), 0);
        seg(back(0.55), back(0.34), 0.14, c3(0.05, 0.025, 0.02), 0);
        seg(back(1.3), back(0.45), 0.07, c3(0.32, 0.55, 0.42), 0.2, 0.4);
        dot(x, y, z, 0.07, c3(0.35, 0.9, 0.7), 0.5, F.DROP, 0.9);
      } else if (p.kind === 'arc') {
        dot(x, y, z, 0.45, c3(0.5, 1.1, 2.8), 1);
        for (let i = 0; i < 3; i++) seg(head, [x + R(-0.4, 0.4), y + R(-0.4, 0.4), z + R(-0.4, 0.4)], 0.035, c3(1.5, 2.6, 4), 1);
      } else {
        // quill and turret spines: pale bone shaft, dark butt, faint streak
        seg(back(0.6), head, 0.2, c3(0.85, 0.7, 0.45), 0);
        seg(back(0.7), back(0.4), 0.22, c3(0.06, 0.03, 0.02), 0);
        seg(back(1.9), back(0.5), 0.085, c3(0.85, 0.75, 0.6), 0.35, 0.42);
      }
      trail.set(p, acc);
    }
  }

  function addArc(pts, groundOf) {
    const path = pts.map(q => {
      const x = q.x ?? q[0], z = q.y ?? q[1];
      return [x, groundOf(x, z) + 0.7, z];
    });
    if (path.length < 2) return;
    bolts.push({ path, age: 0, life: 0.48, next: 0, lines: [] });
    for (const q of path) {
      const gy = groundOf(q[0], q[2]);
      lights.flash(q[0], q[1] + 0.4, q[2], [1.6, 1, 4], 11, 6, 0.35);
      spawn({ x: q[0], y: q[1], z: q[2], frame: F.GLOW, s0: 0.35, s1: 0.95, life: 0.18, add: 1, lit: 0, soft: 0, a: 0.55, ...c3(1.5, 1.2, 3) });
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283 + R(-0.3, 0.3);
        spawn({ x: q[0], y: gy + 0.12, z: q[2], vx: Math.cos(a) * R(1.5, 3.5), vz: Math.sin(a) * R(1.5, 3.5), vy: R(0.1, 0.8), drag: 4, frame: F.SMOKE + (i & 3), s0: 0.15, s1: R(0.45, 0.8), life: R(0.6, 1.3), a: 0.55, ground: gy, ...c3(0.3, 0.22, 0.2) });
      }
      for (let i = 0; i < 9; i++) {
        spawn({ x: q[0], y: q[1], z: q[2], vx: R(-4, 4), vy: R(-1, 4), vz: R(-4, 4), grav: 9, drag: 2, frame: F.SPARK, stretch: 0.05, s0: 0.035, s1: 0.01, life: R(0.2, 0.5), add: 1, lit: 0, ground: groundOf(q[0], q[2]), ...c3(1.6, 2.8, 5) });
      }
    }
  }

  function jag(a, b, amp, depth, out) {
    if (depth === 0) { out.push([a, b]); return; }
    const m = [(a[0] + b[0]) / 2 + R(-amp, amp), (a[1] + b[1]) / 2 + R(-amp, amp) * 0.6, (a[2] + b[2]) / 2 + R(-amp, amp)];
    jag(a, m, amp * 0.55, depth - 1, out);
    jag(m, b, amp * 0.55, depth - 1, out);
  }

  function drawBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const bo = bolts[i];
      bo.age += dt;
      if (bo.age > bo.life) { bolts.splice(i, 1); continue; }
      if (bo.age >= bo.next) {
        bo.next = bo.age + 0.05;
        bo.lines = [];
        for (let k = 0; k + 1 < bo.path.length; k++) {
          const main = [];
          jag(bo.path[k], bo.path[k + 1], Math.hypot(bo.path[k + 1][0] - bo.path[k][0], bo.path[k + 1][2] - bo.path[k][2]) * 0.18, 4, main);
          for (const s of main) {
            bo.lines.push([s[0], s[1], 1]);
            if (Math.random() < 0.18) {
              const tip = [s[0][0] + R(-0.9, 0.9), s[0][1] + R(-0.5, 0.7), s[0][2] + R(-0.9, 0.9)], br = [];
              jag(s[0], tip, 0.25, 2, br);
              for (const b of br) bo.lines.push([b[0], b[1], 0.45]);
            }
          }
        }
      }
      const f = 1 - bo.age / bo.life;
      for (const [a, b, w] of bo.lines) {
        seg(a, b, 0.42 * w, c3(0.5, 0.25, 1.7), 1, f * 0.65);
        seg(a, b, 0.11 * w, c3(3, 2.8, 4.6), 1, Math.min(1, f * 2));
      }
      for (const q of bo.path) dot(q[0], q[1], q[2], 0.45, c3(0.25, 0.6, 2.6), 1, F.GLOW, f * 0.8);
    }
  }

  return { drawProjectiles, drawBolts, addArc };
}
