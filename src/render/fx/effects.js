// Effect recipes. Colours are linear RGB.
import { F } from './atlas.js';

const R = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const frameOf = (base, count) => base + ((Math.random() * count) | 0);
const lin = hex => {
  const f = v => Math.pow(v / 255, 2.2);
  return [f(hex >> 16 & 255), f(hex >> 8 & 255), f(hex & 255)];
};

export const FLESH = { choir: 0xa32a22, bloomkin: 0xb8621f, silence: 0x6a3a8c, unwritten: 0x1c7a5e, grafted: 0x35539e, rot: 0x66761f, glass: 0x2b7f86, pale: 0xb98f84, errant: 0x8a2f96, hunger: 0x7a1440, neutral: 0x7a3326 };

export function createEffects({ P, debris, lights, emitters, ground, decal, shake, sun }) {
  const spawn = P.spawn;
  const rgb = (c, k = 1, c1) => ({ r: c[0] * k, g: c[1] * k, b: c[2] * k, r1: (c1 || c)[0] * k, g1: (c1 || c)[1] * k, b1: (c1 || c)[2] * k });

  // a lit cloud particle; offsets toward the sun are brighter, giving the whole mass volume
  function puffAt(x, y, z, ox, oy, oz, rad, o) {
    const l = Math.hypot(ox, oy, oz) || 1;
    const s = sun.value;
    const k = Math.min(1, l / (rad || 1));
    const shade = Math.max(0.35, 1 + k * ((ox * s.x + oy * s.y + oz * s.z) / l) * 0.85) * (0.75 + 0.45 * Math.max(0, Math.min(1, oy / (rad || 1))));
    const c = o.col, c1 = o.col1 || o.col;
    delete o.col; delete o.col1;
    return spawn({
      x: x + ox, y: y + oy, z: z + oz, ground: ground(x + ox, z + oz), frame: Math.random() < 0.35 ? frameOf(F.DUST, F.DUST_N) : frameOf(F.SMOKE, F.SMOKE_N),
      rot: R(-0.5, 0.5), vrot: R(-0.25, 0.25),
      r: c[0] * shade, g: c[1] * shade, b: c[2] * shade, r1: c1[0] * shade, g1: c1[1] * shade, b1: c1[2] * shade, ...o,
    });
  }

  function flash(x, y, z, size, col, power = 1) {
    spawn({ x, y, z, frame: F.GLOW, s0: size * 0.7, s1: size * 1.5, life: 0.16, add: 1, lit: 0, soft: 0, a: 0.9, hold: 0.1, ...rgb(col) });
    lights.flash(x, y + size * 0.5, z, col, 9 * size * size * power, size * 6, 0.35);
  }

  function sparks(x, y, z, n, speed, col, size = 0.05, life = 0.8) {
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU), e = R(0.15, 1.4), v = R(0.4, 1) * speed;
      spawn({
        x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v,
        grav: 12, drag: 1.2, life: R(0.4, 1) * life, s0: size, s1: size * 0.4, frame: F.SPARK, stretch: 0.055,
        add: 1, lit: 0, ground: ground(x, z), ...rgb(col),
      });
    }
  }

  function droplets(x, y, z, n, speed, col, size = 0.07, dirx = 0, dirz = 0) {
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU), v = R(0.2, 1) * speed, vy = R(0.3, 1.3) * speed;
      spawn({
        x, y, z, vx: Math.cos(a) * v * 0.7 + dirx, vy, vz: Math.sin(a) * v * 0.7 + dirz,
        grav: 14, drag: 0.7, life: R(0.35, 0.9), s0: size * R(0.6, 1.5), s1: size * 0.6, frame: F.DROP,
        stretch: 0.028, ground: ground(x, z), hold: 0.7, ...rgb(col, R(0.7, 1.2)),
      });
    }
  }

  function chunks(x, y, z, n, speed, color, size, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = R(0, TAU), v = R(0.25, 1) * speed;
      debris.spawn({
        x: x + Math.cos(a) * 0.2, y: y + R(0, 0.3), z: z + Math.sin(a) * 0.2,
        vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R(0.6, 1.7) * speed,
        size: size * R(0.45, 1.5), color, shape: Math.random() < 0.3 ? 1 : 0, life: size < 0.2 ? R(20, 24) : R(14, 20), ...o,
      });
    }
  }

  const smokeTrail = col => {
    let acc = 0;
    return (p, dt) => {
      acc += dt;
      if (acc < 0.028) return;
      acc = 0;
      spawn({
        x: p.x, y: p.y, z: p.z, frame: frameOf(F.SMOKE, F.SMOKE_N), s0: p.size * 1.1, s1: p.size * 3.2, life: R(0.7, 1.4),
        a: 0.55, drag: 2, rot: R(0, TAU), ground: ground(p.x, p.z), ...rgb(col),
      });
    };
  };

  function dustSkirt(x, z, radius, col, n) {
    const g = ground(x, z);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + R(-0.2, 0.2), v = R(2.5, 6.5) * radius, r0 = R(0, 0.4) * radius;
      spawn({
        x: x + Math.cos(a) * r0, y: g + R(0.05, 0.25) * radius, z: z + Math.sin(a) * r0,
        vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R(0.1, 0.5), drag: 3.6, curl: 0.3,
        frame: frameOf(F.DUST, F.DUST_N), s0: radius * 0.2, s1: radius * R(0.55, 0.95),
        life: R(1.6, 3.8), a: R(0.3, 0.55), rot: R(-0.5, 0.5), vrot: R(-0.2, 0.2), ground: g, hold: 0.25, ...rgb(col, R(0.85, 1.15)),
      });
    }
  }

  // the core heavy blast: fireball, roiling smoke, dust skirt, dirt spouts, sparks
  function blast(x, z, radius, o = {}) {
    const {
      smoke = [0.04, 0.03, 0.025], smoke1 = [0.14, 0.115, 0.095], dust = [0.34, 0.25, 0.17], fireAmt = 1, height = 0.35,
      sparkCol = [5, 2.2, 0.5], flashCol = [2.6, 1.3, 0.45], dirt = 0x3a2a1c,
    } = o;
    const g = ground(x, z), y = g + radius * height;
    const q = Math.min(1.4, Math.max(0.35, radius));
    flash(x, y, z, radius * 1.6, flashCol);
    // fireball
    for (let i = 0, n = Math.round(38 * q * fireAmt); i < n; i++) {
      const a = R(0, TAU), e = R(-0.1, 1.45), v = R(0.5, 4.8) * radius;
      puffAt(x, y, z, Math.cos(a) * radius * 0.15, 0, Math.sin(a) * radius * 0.15, radius, {
        col: smoke, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v,
        drag: 4.5, grav: -0.35, curl: 0.7, frame: frameOf(F.FIRE, F.FIRE_N),
        s0: radius * 0.25, s1: radius * R(0.38, 0.75), life: R(0.8, 2.3), heat: R(0.75, 1.3), cool: R(1, 2.8), hold: 0.4,
      });
    }
    // smoke mass: many medium cauliflowers in a dome
    for (let i = 0, n = Math.round(46 * q); i < n; i++) {
      const a = R(0, TAU), e = Math.asin(R(0, 1)), d = Math.cbrt(Math.random()) * radius * 0.55;
      const ox = Math.cos(a) * Math.cos(e) * d, oy = Math.sin(e) * d * 1.1, oz = Math.sin(a) * Math.cos(e) * d;
      puffAt(x, g + radius * 0.25, z, ox, oy, oz, radius * 0.55, {
        col: smoke, col1: smoke1, vx: ox * R(1.2, 3), vy: oy * R(1.2, 3) + R(0.2, 1) * radius, vz: oz * R(1.2, 3),
        drag: 2.6, grav: -0.28, curl: 0.55, age: -R(0.06, 0.4), s0: radius * 0.2, s1: radius * R(0.42, 0.8),
        life: R(2.6, 5.5), a: R(0.8, 1), heat: Math.random() < 0.3 * fireAmt ? 0.8 : 0, cool: 3.5, fadeIn: 0.015, hold: 0.35,
      });
    }
    // haze that hangs and drifts after the fire is gone
    for (let i = 0, n = Math.round(9 * q); i < n; i++) {
      puffAt(x, g + radius * 0.5, z, R(-0.6, 0.6) * radius, R(0, 0.7) * radius, R(-0.6, 0.6) * radius, radius, {
        col: [0.13, 0.1, 0.075], vx: R(0.15, 0.6), vy: R(0.05, 0.35), vz: R(-0.2, 0.05), drag: 0.25, curl: 0.25,
        frame: frameOf(F.DUST, F.DUST_N), age: -R(0.8, 1.8), s0: radius * 0.6, s1: radius * R(1, 1.5), life: R(5, 8), a: R(0.22, 0.38), fadeIn: 0.2, hold: 0.3,
      });
    }
    dustSkirt(x, z, radius, dust, Math.round(26 * q));
    // dirt spouts
    for (let k = 0, n = Math.round(4 * q) + 1; k < n; k++) {
      const a = R(0, TAU), lean = R(0.3, 2) * radius, up = R(3.5, 7) * Math.sqrt(radius);
      for (let i = 0; i < 7; i++) {
        const f = 0.4 + i / 10;
        spawn({
          x, y: g + 0.1, z, vx: Math.cos(a) * lean * f, vy: up * f, vz: Math.sin(a) * lean * f, grav: 7, drag: 1.3,
          frame: frameOf(F.DUST, F.DUST_N), s0: radius * 0.1, s1: radius * R(0.2, 0.34), life: R(0.9, 1.8), a: 0.85,
          rot: R(0, TAU), ground: g, ...rgb(dust, R(0.3, 0.6)),
        });
      }
    }
    spawn({ x, y: g + radius * 0.4, z, frame: F.CHUNK, s0: radius * 0.4, s1: radius * 1.5, life: 0.5, a: 0.9, vy: radius, grav: 6, ground: g, ...rgb(dust, 0.25) });
    sparks(x, y, z, Math.round(26 * q), 6 * Math.sqrt(radius), sparkCol, 0.045);
    chunks(x, g + 0.2, z, Math.round(10 * q), 3.6 * Math.sqrt(radius), dirt, 0.09 * Math.sqrt(radius));
  }

  // rolling dark column that keeps rising and leaning downwind for `dur` seconds
  function column(x, z, size, dur, col = [0.022, 0.018, 0.016], fire = true) {
    const g = ground(x, z);
    emitters.add(x, z, dur, 13, k => {
      const w = size * 0.24 * (1 - k * 0.4), fade = 1 - k * k;
      for (let i = 0; i < 2; i++) {
        const ox = R(-w, w), oz = R(-w, w);
        puffAt(x, g + size * 0.25, z, ox, R(0, w), oz, w * 1.4, {
          col, col1: [0.075, 0.066, 0.062], vx: ox * 0.4, vy: R(1.7, 2.7) * (1 - k * 0.35), vz: oz * 0.4, drag: 0.22, curl: 0.45, wind: 1,
          s0: size * 0.22 * (1 - k * 0.3), s1: size * R(0.6, 0.95) * (1 - k * 0.2), life: R(3.6, 5.6), a: (0.68 + Math.random() * 0.24) * fade + 0.05,
          heat: fire && i === 0 && Math.random() < 0.25 * (1 - k) ? 0.65 : 0, cool: 2.5, fadeIn: 0.07, hold: 0.45,
        });
      }
      if (fire && Math.random() < 0.6 * (1 - k)) {
        spawn({
          x: x + R(-w, w) * 1.6, y: g + 0.15, z: z + R(-w, w) * 1.6, vy: R(0.5, 1.6), drag: 1, curl: 1.2,
          frame: frameOf(F.FIRE, F.FIRE_N), s0: size * 0.16, s1: size * 0.05, life: R(0.35, 0.7), add: 0.7,
          lit: 0, heat: 1.05, cool: 1.5, r: 0, g: 0, b: 0, r1: 0, g1: 0, b1: 0, ground: g, rot: R(0, TAU),
        });
        if (Math.random() < 0.4) sparks(x, g + 0.4, z, 1, 3, [4, 1.6, 0.3], 0.035, 1.4);
      }
    });
    if (fire) lights.flash(x, g + 0.8, z, [2.5, 0.9, 0.25], 14 * size, size * 4, Math.min(dur * 0.6, 4));
  }

  // a flat ring of dust racing out along the ground
  function shockwave(x, z, radius, col = [0.55, 0.42, 0.28]) {
    const g = ground(x, z), n = Math.round(28 + radius * 12);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + R(-0.06, 0.06), v = radius * R(9, 11);
      spawn({
        x: x + Math.cos(a) * radius * 0.4, y: g + 0.25, z: z + Math.sin(a) * radius * 0.4, vx: Math.cos(a) * v, vz: Math.sin(a) * v, drag: 3.2,
        frame: frameOf(F.DUST, F.DUST_N), s0: radius * 0.14, s1: radius * R(0.34, 0.5), life: R(0.8, 1.5), a: R(0.4, 0.65), rot: R(-0.5, 0.5),
        ground: g, hold: 0.2, ...rgb(col, R(0.85, 1.15)),
      });
    }
  }

  function hit(x, z, team, e) {
    const col = lin(team), g = ground(x, z), y = g + (e.h ?? 0.4);
    const big = e.big ? 2 : 1;
    droplets(x, y, z, 4 * big, 1.9 * Math.sqrt(big), col, 0.05);
    spawn({ x, y, z, frame: F.SPLAT, s0: 0.1 * big, s1: 0.34 * big, life: 0.22, rot: R(0, TAU), a: 0.95, ground: g, ...rgb(col) });
    spawn({ x, y, z, frame: frameOf(F.DUST, F.DUST_N), s0: 0.14 * big, s1: 0.45 * big, life: 0.55, a: 0.4, rot: R(0, TAU), drag: 2, vy: 0.3, ground: g, ...rgb(col, 0.8) });
    if (e.kind === 'quill' || e.kind === 'sting') sparks(x, y, z, 2, 2.5, [1.2, 1, 0.7], 0.022, 0.3);
    if (Math.random() < 0.06 * big) decal('blood', x + R(-0.3, 0.3), z + R(-0.3, 0.3), R(0.12, 0.25) * big);
  }

  function death(x, z, team, radius) {
    const col = lin(team), g = ground(x, z), y = g + radius * 0.8;
    const s = Math.max(0.28, radius);
    droplets(x, y, z, Math.round(10 + s * 26), 2.4 + s * 2, col, 0.05 + s * 0.035);
    for (let i = 0, n = Math.round(4 + s * 10); i < n; i++) {
      const a = R(0, TAU), v = R(0.3, 2.2) * s;
      spawn({
        x, y: y + R(-0.1, 0.2), z, vx: Math.cos(a) * v, vy: R(0, 1.4) * s, vz: Math.sin(a) * v, drag: 3.5, grav: 0.8,
        frame: frameOf(F.DUST, F.DUST_N), s0: s * 0.3, s1: s * R(0.7, 1.4), life: R(0.4, 1), a: R(0.4, 0.65), rot: R(-0.5, 0.5), ground: g, hold: 0.2, ...rgb(col, R(0.25, 0.7)),
      });
    }
    spawn({ x, y, z, frame: F.SPLAT, s0: s * 0.5, s1: s * 2, life: 0.28, rot: R(0, TAU), ground: g, ...rgb(col, 0.9) });
    chunks(x, g + radius * 0.5, z, Math.round(3 + s * 9), 1.8 + s * 1.6, team, 0.035 + s * 0.09);
    dustSkirt(x, z, s * 0.9, [0.3, 0.21, 0.13], Math.round(4 + s * 6));
    decal('blood', x, z, s * R(1.3, 2));
    if (s > 0.8) { decal('crack', x, z, s * 1.6); shake(0.3 * s, x, z); decal('blood', x + R(-1, 1), z + R(-1, 1), s); }
  }

  function organ(x, z, size, team, heart = false) {
    const col = lin(team), g = ground(x, z);
    const radius = 0.5 + size * 0.48;
    if (size <= 1) {
      death(x, z, team, 0.4);
      dustSkirt(x, z, 0.7, [0.34, 0.24, 0.15], 8);
      return;
    }
    const gore = (ox, oz, k) => {
      const y = ground(ox, oz);
      droplets(ox, y + size * 0.3, oz, Math.round(14 * size * k), 2 + size, col, 0.11);
      chunks(ox, y + size * 0.25, oz, Math.round(8 * size * k), 2.5 + size * 0.7, team, 0.07 + size * 0.028);
      chunks(ox, y + size * 0.3, oz, Math.round((size + 1) * k), 3 + size * 0.6, 0xc9b892, 0.1 + size * 0.02, { shape: 1 });
      chunks(ox, y + size * 0.3, oz, Math.round(size * k), 3 + size * 0.7, 0x241712, 0.09 + size * 0.02, { trail: smokeTrail([0.07, 0.055, 0.045]) });
    };
    // stage 1: the shell bursts
    blast(x, z, radius, { fireAmt: 0.3, smoke: [0.075, 0.018, 0.014], smoke1: [0.16, 0.085, 0.07], flashCol: [2.2, 0.8, 0.4] });
    shockwave(x, z, radius);
    gore(x, z, 1);
    for (let i = 0; i < size * 4; i++) {
      const a = R(0, TAU);
      spawn({
        x, y: g + size * 0.2, z, vx: Math.cos(a) * R(0.5, size), vy: R(1, 2.5 + size * 0.6), vz: Math.sin(a) * R(0.5, size),
        grav: 6, drag: 1.2, frame: frameOf(F.SMOKE, F.SMOKE_N), s0: size * 0.08, s1: size * R(0.2, 0.34), life: R(0.7, 1.4),
        rot: R(0, TAU), ground: g, a: 0.9, ...rgb(col, R(0.3, 0.8)),
      });
    }
    // stage 2: secondary ruptures
    let t = 0;
    for (let i = 1; i < size; i++) {
      t += R(0.18, 0.35);
      emitters.later(t, () => {
        const ox = x + R(-0.4, 0.4) * size, oz = z + R(-0.4, 0.4) * size;
        blast(ox, oz, radius * R(0.38, 0.55), { fireAmt: 0.45, smoke: [0.08, 0.025, 0.02] });
        droplets(ox, ground(ox, oz) + 0.6, oz, 20, 3.5, col, 0.09);
        shake(0.06 * size, x, z);
      });
    }
    // stage 3: the core goes, then the pyre smokes downwind
    emitters.later(t + 0.35, () => {
      blast(x, z, radius * (heart ? 1.35 : 0.8), { height: 0.6, fireAmt: 0.45, smoke: [0.055, 0.016, 0.013], smoke1: [0.13, 0.075, 0.064] });
      shockwave(x, z, radius * (heart ? 1.5 : 0.9), [0.5, 0.36, 0.24]);
      lights.flash(x, g + size * 0.6, z, [3, 1.5, 0.5], 12 * size * size, size * 6, 0.9);
      gore(x, z, heart ? 0.8 : 0.3);
      shake(heart ? 2.6 : 0.16 * size, x, z);
    });
    column(x, z, 0.8 + size * 0.45, heart ? 10 : 8 + Math.min(3, size));
    // the Heart goes up as a tower: fast, wide billows for the first three seconds
    if (heart) emitters.add(x, z, 3, 26, k => {
      const a = R(0, TAU), d = R(0, 1.3);
      puffAt(x, g + 1, z, Math.cos(a) * d, R(0, 1), Math.sin(a) * d, 2, {
        col: [0.026, 0.02, 0.018], col1: [0.085, 0.072, 0.066], vx: Math.cos(a) * R(0.2, 1), vy: R(6, 10) * (1 - k * 0.3), vz: Math.sin(a) * R(0.2, 1), drag: 0.55, curl: 0.7, wind: 0.9,
        s0: 0.9, s1: R(2.4, 3.8), life: R(5, 7.5), a: R(0.7, 0.92), heat: k < 0.5 && Math.random() < 0.3 ? 0.8 : 0, cool: 1.8, fadeIn: 0.05, hold: 0.5,
      });
    });
    if (heart) {
      for (let i = 0; i < 4; i++) emitters.later(2.1 + i * R(0.4, 0.7), () => {
        const a = R(0, TAU), ox = x + Math.cos(a) * size * 0.6, oz = z + Math.sin(a) * size * 0.6;
        blast(ox, oz, radius * 0.45, { fireAmt: 0.45, smoke: [0.07, 0.022, 0.018] });
        column(ox, oz, 1.2, R(5, 9));
        shake(0.5, x, z);
      });
    }
    decal('scorch', x, z, size * (heart ? 1.5 : 0.95));
    decal('crack', x, z, size * (heart ? 1.6 : 1.15));
    decal('blood', x, z, size * 0.8);
    for (let i = 0; i < size * 2; i++) {
      const a = R(0, TAU), d = R(0.5, 1.2) * size;
      decal(i % 2 ? 'blood' : 'scorch', x + Math.cos(a) * d, z + Math.sin(a) * d, R(0.2, 0.5) * size * 0.6);
    }
    shake(0.18 * size, x, z);
  }

  // splash, steam, stain
  function bile(x, z, r = 1.6) {
    const g = ground(x, z);
    const murk = [0.17, 0.13, 0.014], pale = [0.42, 0.36, 0.09];
    for (let i = 0; i < 80 * Math.min(1.5, r); i++) {
      const a = R(0, TAU), v = Math.sqrt(Math.random()) * 2.2 * r;
      spawn({
        x, y: g + 0.2, z, vx: Math.cos(a) * v, vy: R(1.5, 6) * Math.sqrt(r / 1.6), vz: Math.sin(a) * v, grav: 14, drag: 0.6,
        frame: F.DROP, s0: R(0.05, 0.15), s1: 0.04, life: R(0.5, 1.1), stretch: 0.045, a: 0.9, ground: g, hold: 0.7,
        ...rgb(Math.random() < 0.2 ? pale : murk, R(0.7, 1.3)),
      });
    }
    flash(x, g + 0.5, z, r * 0.55, [1.1, 0.95, 0.25], 0.5);
    shockwave(x, z, r * 0.8, [0.48, 0.39, 0.22]);
    for (let k = 0; k < 6; k++) {
      const a = R(0, TAU), lean = R(0.1, 0.9) * r, up = R(3.5, 6.5);
      for (let i = 0; i < 6; i++) {
        const f = 0.4 + i / 10;
        spawn({ x, y: g + 0.1, z, vx: Math.cos(a) * lean * f, vy: up * f, vz: Math.sin(a) * lean * f, grav: 9, drag: 1.2, frame: frameOf(F.DUST, F.DUST_N),
          s0: r * 0.1, s1: r * R(0.22, 0.38), life: R(0.7, 1.4), a: 0.9, rot: R(0, TAU), ground: g, ...rgb(k & 1 ? [0.2, 0.16, 0.03] : [0.14, 0.1, 0.05], R(0.8, 1.2)) });
      }
    }
    chunks(x, g + 0.2, z, Math.round(9 * r), 3.4, 0x3a2e14, 0.09);
    spawn({ x, y: g + 0.3, z, frame: F.SPLAT, s0: r * 0.3, s1: r * 1.1, life: 0.3, rot: R(0, TAU), ground: g, a: 0.9, ...rgb(murk) });
    for (let i = 0, n = Math.round(17 * Math.min(1.4, r)); i < n; i++) {
      const a = R(0, TAU), e = Math.asin(Math.random()), d = Math.cbrt(Math.random()) * r * 0.5;
      const ox = Math.cos(a) * Math.cos(e) * d, oy = Math.sin(e) * d, oz = Math.sin(a) * Math.cos(e) * d;
      puffAt(x, g + r * 0.2, z, ox, oy, oz, r * 0.5, {
        col: [0.045, 0.038, 0.014], col1: [0.11, 0.1, 0.062], frame: frameOf(Math.random() < 0.5 ? F.DUST : F.SMOKE, 2), vx: ox * R(1.5, 3.5), vy: oy * R(1, 2.5) + R(0.2, 0.9), vz: oz * R(1.5, 3.5), grav: -0.15,
        drag: 2.4, curl: 0.45, wind: 0.5, s0: r * 0.15, s1: r * R(0.28, 0.52), life: R(1.4, 2.8), a: R(0.45, 0.75), age: -R(0, 0.12), hold: 0.25,
      });
    }
    emitters.add(x, z, 3.2, 12, k => {
      const a = R(0, TAU), d = Math.sqrt(Math.random()) * r * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      spawn({
        x: px, y: ground(px, pz) + 0.1, z: pz, vy: R(0.5, 1.2), vx: R(-0.1, 0.3), drag: 0.6, curl: 0.6, wind: 0.6, frame: F.WISP,
        s0: 0.15, s1: R(0.5, 0.9), life: R(1, 2), a: 0.45 * (1 - k), rot: R(0, TAU), vrot: R(-0.5, 0.5), ground: ground(px, pz), ...rgb([0.62, 0.6, 0.46]),
      });
    });
    dustSkirt(x, z, r * 0.6, [0.3, 0.23, 0.12], 10);
    decal('acid', x, z, r * 1.15);
    shake(0.3, x, z);
  }

  function volatileBurst(x, z, r = 1.3) {
    const g = ground(x, z);
    flash(x, g + 0.4, z, r * 1.3, [2.6, 2, 0.35]);
    for (let i = 0; i < 12; i++) {
      const a = R(0, TAU), e = R(0, 1.4), v = R(1, 4) * r;
      puffAt(x, g + 0.35, z, 0, 0, 0, r, {
        col: [0.1, 0.09, 0.025], col1: [0.2, 0.18, 0.07], vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v,
        drag: 4.5, grav: -0.3, curl: 0.6, frame: frameOf(F.FIRE, F.FIRE_N), s0: r * 0.25, s1: r * R(0.45, 0.75),
        life: R(0.5, 1.4), heat: R(0.6, 1.0), cool: 3, a: 0.8,
      });
    }
    sparks(x, g + 0.4, z, 18, 5, [4, 3, 0.4], 0.04);
    dustSkirt(x, z, r * 0.7, [0.32, 0.24, 0.11], 8);
    decal('scorch', x, z, r * 0.7);
  }

  function place(x, z, size, team, grown) {
    const g = ground(x, z), col = lin(team);
    dustSkirt(x, z, 0.35 + size * 0.28, [0.33, 0.22, 0.14], 5 + size * 4);
    droplets(x, g + 0.2, z, grown ? size * 8 : size * 5, grown ? 2.2 : 1.5, col, 0.07);
    if (grown) for (let i = 0; i < size * 4; i++) {
      spawn({
        x: x + R(-0.4, 0.4) * size, y: g + R(0.2, 0.8), z: z + R(-0.4, 0.4) * size, vy: R(0.4, 1.3), drag: 0.8, curl: 0.8,
        frame: F.DOT, s0: 0.035, s1: 0.02, life: R(0.8, 1.6), lit: 0, add: 0.8, ground: g, ...rgb(col, 3.5),
      });
    }
  }

  function hatch(x, z, team) {
    const g = ground(x, z), col = lin(team);
    droplets(x, g + 0.25, z, 16, 2.2, col, 0.065);
    droplets(x, g + 0.2, z, 6, 1.6, [0.6, 0.45, 0.25], 0.04);
    for (let i = 0; i < 4; i++) puffAt(x, g + 0.25, z, R(-0.25, 0.25), 0, R(-0.25, 0.25), 0.3, { col: [0.4, 0.27, 0.2], vy: R(0.2, 0.7), drag: 2, s0: 0.15, s1: R(0.4, 0.7), life: R(0.6, 1.1), a: 0.5 });
    spawn({ x, y: g + 0.15, z, frame: F.SPLAT, s0: 0.2, s1: 0.8, life: 0.3, ground: g, ...rgb(col, 0.8) });
    decal('blood', x, z, 0.35);
  }

  function heal(x, z, r = 0.4) {
    const g = ground(x, z);
    for (let i = 0; i < 2; i++) {
      spawn({
        x: x + R(-r, r), y: g + R(0.1, 0.6), z: z + R(-r, r), vy: R(0.4, 0.8), drag: 0.6, curl: 1, frame: F.DOT,
        s0: 0.028, s1: 0.012, life: R(0.6, 1.1), add: 0.5, lit: 0, a: 0.6, fadeIn: 0.2, ground: g, soft: 0, ...rgb([0.3, 0.75, 0.45]),
      });
    }
  }

  function steam(x, y, z, col = [0.55, 0.52, 0.48], size = 0.5, a = 0.32) {
    spawn({
      x, y, z, vx: R(0.1, 0.35), vy: R(0.45, 0.9), vz: R(-0.1, 0.15), drag: 0.35, curl: 0.35, frame: Math.random() < 0.5 ? F.WISP : frameOf(F.SMOKE, F.SMOKE_N),
      s0: size * 0.3, s1: size * R(1, 1.6), life: R(2, 3.6), a, fadeIn: 0.2, hold: 0.3, rot: R(-0.8, 0.8), vrot: R(-0.3, 0.3), ground: ground(x, z), ...rgb(col),
    });
  }

  /** a double strand of light winds up out of the ground */
  function helixRise(x, z, radius, height, c1, c2, delay = 0, n = 60) {
    const g = ground(x, z);
    for (let i = 0; i < n; i++) emitters.later(delay + i / n * 0.55, () => {
      const t = i / n, a = t * TAU * 2.2;
      for (const [off, c] of [[0, c1], [2.3, c1]]) spawn({ x: x + Math.cos(a + off) * radius, y: g + 0.1 + t * height, z: z + Math.sin(a + off) * radius, vy: 0.25, frame: F.GLOW, s0: 0.13, s1: 0.05, life: 1.1, hold: 0.5, add: 1, lit: 0, soft: 0, a: 1, ground: g, ...rgb(c) });
      if (i % 5 === 0) for (let k = 1; k < 5; k++) {
        const f = k / 5, px = Math.cos(a) * (1 - f) + Math.cos(a + 2.3) * f, pz = Math.sin(a) * (1 - f) + Math.sin(a + 2.3) * f;
        spawn({ x: x + px * radius, y: g + 0.1 + t * height, z: z + pz * radius, vy: 0.25, frame: F.DOT, s0: 0.05, s1: 0.03, life: 1, add: 1, lit: 0, soft: 0, a: 0.8, ground: g, ...rgb(c2) });
      }
    });
  }

  function power(id, x, z, r = 4) {
    const g = ground(x, z);
    if (id === 'rage') {
      flash(x, g + 1, z, 2.5, [2.2, 0.25, 0.1]);
      for (let i = 0; i < 60; i++) {
        const a = i / 60 * TAU, d = r * R(0.85, 1.05);
        spawn({ x, y: g + 0.3, z, vx: Math.cos(a) * d * 4, vz: Math.sin(a) * d * 4, drag: 4, frame: frameOf(F.DUST, F.DUST_N), s0: 0.2, s1: R(0.5, 1), life: R(0.5, 1.1), a: 0.5, ground: g, rot: R(0, TAU), ...rgb([0.24, 0.022, 0.012]) });
      }
      for (let i = 0; i < 22; i++) {
        const a = R(0, TAU), d = Math.sqrt(Math.random()) * r;
        spawn({ x: x + Math.cos(a) * d, y: g + 0.25, z: z + Math.sin(a) * d, vy: R(0.2, 0.9), drag: 1, curl: 0.8, frame: frameOf(F.DUST, F.DUST_N), s0: 0.3, s1: R(0.7, 1.3), life: R(1.2, 2.6), a: 0.35, ground: g, rot: R(0, TAU), ...rgb([0.3, 0.025, 0.012]) });
      }
      emitters.add(x, z, 3.5, 90, () => {
        const a = R(0, TAU), d = Math.sqrt(Math.random()) * r;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        spawn({ x: px, y: ground(px, pz) + 0.1, z: pz, vy: R(1.5, 3.5), drag: 1, frame: F.SPARK, stretch: 0.16, s0: 0.055, s1: 0.02, life: R(0.4, 0.8), add: 1, lit: 0, ground: ground(px, pz), ...rgb([4, 0.6, 0.12]) });
      });
    } else if (id === 'miasma') {
      const cloud = () => {
        const a = R(0, TAU), d = Math.sqrt(Math.random()) * r * 0.85;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const c = Math.random() < 0.5 ? [0.09, 0.13, 0.02] : [0.09, 0.045, 0.11];
        puffAt(px, ground(px, pz) + 0.35, pz, 0, R(0, 0.3), 0, 0.5, {
          col: c, vx: -Math.sin(a) * 0.5, vz: Math.cos(a) * 0.5, vy: R(0, 0.25), drag: 0.3, curl: 0.5, frame: Math.random() < 0.55 ? frameOf(F.DUST, F.DUST_N) : frameOf(F.SMOKE, F.SMOKE_N),
          s0: 0.5, s1: R(1.1, 1.8), life: R(1.8, 2.8), a: 0.45, fadeIn: 0.25,
        });
      };
      for (let i = 0; i < 30; i++) cloud();
      emitters.add(x, z, 5, 24, cloud);
    } else if (id === 'quake') {
      shake(1, x, z);
      decal('crack', x, z, r);
      for (let i = 0; i < 6; i++) decal('crack', x + R(-0.7, 0.7) * r, z + R(-0.7, 0.7) * r, R(0.8, 1.8));
      blast(x, z, 1.3, { fireAmt: 0, smoke: [0.2, 0.14, 0.09], smoke1: [0.3, 0.22, 0.14], sparkCol: [0.8, 0.6, 0.4], flashCol: [0.6, 0.45, 0.25] });
      for (let ring = 1; ring <= 3; ring++) emitters.later(ring * 0.13, () => {
        const n = ring * 9;
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + R(-0.15, 0.15), d = r * ring / 3 * R(0.85, 1.1);
          const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
          dustSkirt(px, pz, 0.55, [0.36, 0.25, 0.15], 3);
          chunks(px, ground(px, pz), pz, 2, 2.4, 0x4a3522, 0.09, { vy: R(3, 6), life: R(2, 4) });
        }
        shake(0.4, x, z);
      });
    } else if (id === 'replicate') {
      flash(x, g + 1, z, 2.2, [0.5, 1.5, 1.2]);
      for (let i = 0; i < 6; i++) helixRise(x + R(-0.6, 0.6) * r, z + R(-0.6, 0.6) * r, 0.45, 2.2, [0.4, 3.2, 2.2], [3.4, 2.4, 0.7], i * 0.07);
    } else if (id === 'graft') {
      flash(x, g + 1, z, 2.4, [0.4, 1.6, 0.6]);
      helixRise(x, z, r * 0.8, 3, [0.4, 3, 1], [2.6, 3.2, 1.2], 0, 90);
      emitters.add(x, z, 1.4, 60, () => { const a = R(0, TAU), d = Math.sqrt(Math.random()) * r; heal(x + Math.cos(a) * d, z + Math.sin(a) * d, 0.5); });
    } else if (id === 'stasis') {
      flash(x, g + 1, z, 2.6, [0.5, 0.9, 2.2]);
      const wall = () => {
        const a = R(0, TAU), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        spawn({ x: px, y: ground(px, pz) + R(0.05, 1.6), z: pz, vy: 0.12, frame: F.DOT, s0: 0.06, s1: 0.03, life: R(0.7, 1.4), fadeIn: 0.2, add: 1, lit: 0, soft: 0, a: 0.9, ground: g, ...rgb([0.7, 1.4, 3.6]) });
      };
      for (let i = 0; i < 110; i++) wall();
      emitters.add(x, z, 4, 90, wall);
      emitters.add(x, z, 4, 16, () => { // motes that hang where they are
        const a = R(0, TAU), d = Math.sqrt(Math.random()) * r;
        spawn({ x: x + Math.cos(a) * d, y: g + R(0.2, 1.4), z: z + Math.sin(a) * d, frame: F.GLOW, s0: 0.1, s1: 0.16, life: 1.6, fadeIn: 0.3, add: 1, lit: 0, soft: 0, a: 0.4, ground: g, ...rgb([0.5, 0.9, 2.6]) });
      });
    } else if (id === 'unravel') {
      flash(x, g + 1, z, 2.8, [1.8, 0.5, 2.2]);
      shake(0.4, x, z);
      helixRise(x, z, 0.9, 4.2, [3, 0.7, 3.8], [3.6, 3, 1], 0, 110);
      emitters.later(0.55, () => { // the strand comes apart
        for (let i = 0; i < 70; i++) {
          const a = R(0, TAU), v = R(1, 5);
          spawn({ x, y: g + R(0.3, 3.6), z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: R(0, 2.5), grav: 6, drag: 1, frame: F.SPARK, stretch: 0.1, s0: 0.07, s1: 0.02, life: R(0.6, 1.3), add: 1, lit: 0, ground: g, ...rgb(i % 3 ? [3, 0.7, 3.8] : [3.6, 3, 1]) });
        }
        decal('crack', x, z, 1.4);
      });
    } else if (id === 'spawnrain') {
      for (let i = 0; i < 8; i++) {
        const a = R(0, TAU), d = Math.sqrt(Math.random()) * r * 0.7;
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        emitters.later(i * 0.09, () => {
          const py = ground(px, pz);
          spawn({ x: px - 1.2, y: py + 9, z: pz - 0.4, vx: 3, vy: -22, vz: 1, frame: F.SPARK, stretch: 0.09, s0: 0.14, s1: 0.14, life: 0.4, ground: py, hold: 0.9, ...rgb([0.3, 0.05, 0.03]) });
          emitters.later(0.4, () => { hatch(px, pz, FLESH.choir); dustSkirt(px, pz, 0.8, [0.34, 0.24, 0.15], 10); decal('crack', px, pz, 0.6); shake(0.1, px, pz); });
        });
      }
    }
  }

  return { blast, column, organ, hit, death, bile, volatileBurst, place, hatch, heal, steam, power, sparks, droplets, chunks, flash, dustSkirt, rgb };
}
