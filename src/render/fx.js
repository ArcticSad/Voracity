// Battle effects: particles, debris, flashes, projectiles, ambient life. Reads the world, never mutates it.
import * as THREE from 'three';
import { createParticles } from './fx/particles.js';
import { createDebris } from './fx/debris.js';
import { createEffects, FLESH } from './fx/effects.js';
import { createProjectileDrawer } from './fx/projectiles.js';
import { F } from './fx/atlas.js';

const RADIUS = { skitter: 0.28, quill: 0.33, ravager: 0.55, bombard: 0.55, stinger: 0.4, weaver: 0.4, behemoth: 1.1, mindreaver: 0.85, cantor: 0.5, sower: 0.65, hollow: 0.4, changeling: 0.5, stitcher: 0.5, prowler: 0.45, spitjaw: 0.45, alpha: 0.95 };
const SIZE = { heart: 5, vein: 1, crossvein: 1, ganglion: 1, valve: 1, tendon: 1, siphon: 1, gnawer: 2, proboscis: 2, gizzard: 3, cortex: 3, bilevat: 3, helix: 3, broodpit: 3, warden: 3, crucible: 4, spine: 2, mortar: 2, carapace: 1, polyp: 1, mender: 2, synapse: 2 };
const R = (a, b) => a + Math.random() * (b - a);

function createLights(scene) {
  const pool = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 8, 2);
    scene.add(l);
    return { l, age: 1, dur: 1, peak: 0 };
  });
  const level = s => s.age < s.dur ? s.peak * (1 - s.age / s.dur) ** 2 : 0;
  return {
    flash(x, y, z, col, peak, dist, dur) {
      let best = pool[0];
      for (const s of pool) if (level(s) < level(best)) best = s;
      if (level(best) > peak) return;
      const m = Math.max(...col);
      best.l.color.setRGB(col[0] / m, col[1] / m, col[2] / m);
      best.l.position.set(x, y, z);
      best.l.distance = dist;
      Object.assign(best, { age: 0, dur, peak });
    },
    update(dt) { for (const s of pool) { s.age += dt; s.l.intensity = level(s); } },
    dispose() { for (const s of pool) { scene.remove(s.l); s.l.dispose(); } },
  };
}

function createEmitters() {
  let list = [];
  return {
    // fn(k) called `rate` times a second for `dur` seconds, k = 0..1
    add(x, z, dur, rate, fn) { if (list.length < 300) list.push({ x, z, dur, rate, fn, t: 0, acc: 0 }); },
    later(delay, fn) { list.push({ delay, fn, t: 0 }); },
    update(dt) {
      const cur = list;
      list = [];
      for (const e of cur) {
        e.t += dt;
        if (e.delay !== undefined) {
          if (e.t >= e.delay) e.fn(); else list.push(e);
          continue;
        }
        e.acc += dt * e.rate;
        while (e.acc >= 1) { e.acc--; e.fn(Math.min(1, e.t / e.dur)); }
        if (e.t < e.dur) list.push(e);
      }
    },
  };
}

export function createFx(ctx) {
  const scene = ctx.scene;
  const localTeam = ctx.localTeam ?? 0;
  let world = ctx.world;
  let time = 0, ambientAcc = 0, moteAcc = 0;
  const ground = (x, z) => ctx.heightAt?.(x, z) ?? 0;
  const P = createParticles(scene);
  const debris = createDebris(scene, ground, 1400);
  const lights = createLights(scene);
  const emitters = createEmitters();
  const focus = new THREE.Vector3(), fwd = new THREE.Vector3();

  function visible(x, z) {
    const vis = world?.vis?.[localTeam];
    if (!vis) return true;
    const tx = Math.floor(x), ty = Math.floor(z);
    if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return false;
    return vis[ty * world.W + tx] === 2;
  }

  function updateFocus() {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    const t = fwd.y < -0.05 ? -cam.position.y / fwd.y : 20;
    focus.copy(cam.position).addScaledVector(fwd, t);
  }

  function shake(n, x, z) {
    if (!ctx.engine?.shake || !visible(x, z)) return;
    updateFocus();
    const d = Math.hypot(x - focus.x, z - focus.z);
    const v = n / (1 + (d / 14) ** 2);
    if (v > 0.02) ctx.engine.shake(Math.min(1, v));
  }

  function decal(kind, x, z, r) {
    if (visible(x, z)) ctx.decals?.add(kind, x, z, r, Math.random() * Math.PI * 2);
  }

  const fx = createEffects({ P, debris, lights, emitters, ground, decal, shake, sun: P.uniforms.uSunDir });
  const proj = createProjectileDrawer({ P, ground, lights });

  function fleshOf(team) {
    const s = world?.teams?.[team]?.strain;
    if (team === 2 || s === undefined) return team === 1 ? FLESH.rot : team === 0 ? FLESH.choir : FLESH.neutral;
    if (typeof s === 'string') return FLESH[s] ?? FLESH.neutral;
    if (typeof s.flesh === 'string') return parseInt(s.flesh.slice(1), 16);
    return s.flesh ?? FLESH[s.id] ?? FLESH.neutral;
  }

  function handle(e, w = world) {
    world = w;
    if (!e) return;
    const x = e.x, z = e.y;
    // off-screen-in-fog events cost nothing
    if (x !== undefined && e.type !== 'arc' && e.type !== 'power' && !visible(x, z)) return;
    switch (e.type) {
      case 'hit': fx.hit(x, z, fleshOf(e.targetTeam ?? e.team), e); break;
      case 'death': fx.death(x, z, fleshOf(e.team), RADIUS[e.kind] ?? 0.4); break;
      case 'destroyed': if (e.kind === 'heart') ctx.terrain?.blast?.(x, z);
        fx.organ(x, z, e.size ?? SIZE[e.kind] ?? 2, fleshOf(e.team), e.kind === 'heart'); break;
      case 'demolished': fx.place(x, z, e.size ?? SIZE[e.kind] ?? 2, fleshOf(e.team)); break;
      case 'explode':
        if (e.kind === 'bile') fx.bile(x, z, e.r || 1.6);
        else if (e.kind === 'volatile') fx.volatileBurst(x, z, e.r || 1.3);
        else if (e.kind === 'organ') fx.flash(x, ground(x, z) + 1, z, Math.min(3, e.r || 2), [2.4, 1.1, 0.35]);
        else fx.blast(x, z, e.r || 1.5);
        break;
      case 'arc': if (e.pts?.some(q => visible(q.x ?? q[0], q.y ?? q[1]))) proj.addArc(e.pts, ground); break;
      case 'shoot': {
        const g = ground(x, z);
        const a = Math.atan2((e.ty ?? z) - z, (e.tx ?? x + 1) - x);
        const bileShot = e.kind === 'bile' || e.kind === 'mortar';
        const col = bileShot ? [0.25, 0.4, 0.05] : e.kind === 'sting' || e.kind === 'arc' ? [0.25, 0.55, 0.6] : [0.45, 0.36, 0.25];
        for (let i = 0; i < (bileShot ? 7 : 2); i++) {
          const v = R(0.6, 2.4);
          P.spawn({ x: x + Math.cos(a) * 0.3, y: g + 0.5, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: R(0, 0.6), vz: Math.sin(a) * v, drag: 4,
            frame: F.SMOKE + (i & 3), s0: 0.06, s1: bileShot ? R(0.25, 0.5) : 0.22, life: R(0.3, 0.8), a: 0.45, ground: g, ...fx.rgb(col) });
        }
        break;
      }
      case 'attack': {
        const tx = e.tx ?? x, tz = e.ty ?? z, g = ground(tx, tz);
        const big = e.kind === 'behemoth' || e.kind === 'alpha';
        if (big) { fx.dustSkirt(tx, tz, 1.2, [0.36, 0.25, 0.15], 14); fx.chunks(tx, g, tz, 6, 2.8, 0x4a3522, 0.09, { life: 3 }); decal('crack', tx, tz, 1); shake(0.2, tx, tz); }
        else if (e.kind === 'ravager') fx.dustSkirt(tx, tz, 0.45, [0.36, 0.25, 0.15], 4);
        else {
          fx.dustSkirt(tx, tz, 0.28, [0.4, 0.29, 0.18], 3);
          P.spawn({ x: tx, y: g + 0.4, z: tz, frame: F.SPLAT, s0: 0.2, s1: 0.75, life: 0.24, rot: R(0, 6.28), a: 0.85, ground: g, ...fx.rgb([0.32, 0.03, 0.02]) });
          fx.droplets(tx, g + 0.4, tz, 6, 2.6, [0.3, 0.025, 0.015], 0.075);
          P.spawn({ x: tx, y: g + 0.35, z: tz, frame: F.SPARK, s0: 0.05, s1: 0.02, life: 0.12, rot: R(-1.2, 1.2), ax: R(-0.3, 0.3), ay: R(0.1, 0.4), az: R(-0.3, 0.3), lit: 0, add: 0.3, a: 0.7, ground: g, ...fx.rgb([1.1, 0.95, 0.7]) });
        }
        break;
      }
      case 'page': case 'heal': fx.heal(e.tx ?? x, e.ty ?? z); break;
      // the Cantor's voice shows only as dust it lifts
      case 'shout': for (let k = 1; k <= 4; k++) ripple(x, z, e.a, e.half, e.r * k / 4, 9 + k * 4, 0.6, (k - 1) * 0.07); break;
      case 'song': ripple(x, z, 0, Math.PI, e.r * 0.55, 18, 0.12, 0, 1.4); break;
      case 'root': fx.dustSkirt(x, z, 1.4, [0.36, 0.22, 0.12], 16); fx.chunks(x, ground(x, z), z, 8, 2, 0x4a3522, 0.08, { life: 2 }); break;
      case 'ambush': fx.dustSkirt(x, z, 0.5, [0.2, 0.17, 0.3], 7); break;
      case 'hatch': fx.hatch(x, z, fleshOf(e.team)); break;
      case 'place': fx.place(x, z, SIZE[e.kind] ?? 1, fleshOf(e.team)); break;
      case 'grown': fx.place(x, z, SIZE[e.kind] ?? 1, fleshOf(e.team), true); break;
      case 'craft': if ((SIZE[e.kind] ?? 0) >= 3) fx.steam(x, ground(x, z) + 1.3, z, undefined, 0.6, 0.3); break;
      case 'power': fx.power(e.id, x, z, e.r || 4); break;
      case 'heartHit': shake(0.12, x ?? focus.x, z ?? focus.z); break;
      case 'evolved': {
        // the sim sends no position: play it on our own Heart
        const heart = x === undefined && e.team === localTeam ? world?.buildings?.get(world.teams?.[localTeam]?.heartId) : null;
        const hx = x ?? heart?.cx, hz = z ?? heart?.cy;
        if (hx !== undefined) {
          fx.flash(hx, ground(hx, hz) + 2, hz, 3, [2.4, 0.9, 1.4]);
          emitters.add(hx, hz, 2, 60, k => {
            const a = k * 20 + R(0, 1), d = 3 * (1 - k * 0.5);
            P.spawn({ x: hx + Math.cos(a) * d, y: ground(hx, hz) + 0.2 + k * 3, z: hz + Math.sin(a) * d, vy: R(0.5, 1.4), frame: F.GLOW, s0: 0.09, s1: 0.03, life: R(0.6, 1.2), add: 1, lit: 0, ground: 0, soft: 0, ...fx.rgb([2.8, 1, 1.6]) });
          });
        }
        break;
      }
    }
  }

  /** a thin front of dust running outward over an arc */
  function ripple(x, z, a, half, r, n, alpha, delay = 0, speed = 2.6) {
    for (let i = 0; i < n; i++) {
      const t = a - half + (2 * half * (i + R(0.2, 0.8))) / n, c = Math.cos(t), s = Math.sin(t);
      const d = Math.max(0.5, r - 0.6), px = x + c * d, pz = z + s * d, g = ground(px, pz);
      P.spawn({ x: px, y: g + 0.12, z: pz, vx: c * speed, vz: s * speed, drag: 3, frame: F.SMOKE + (i & 3), s0: 0.14, s1: 0.48, life: 0.55 + delay, fadeIn: delay * 2, a: alpha, ground: g, ...fx.rgb([0.98, 0.8, 0.58]) });
    }
  }

  // random point on screen-ish, around the camera focus
  const near = (span) => [focus.x + R(-span, span), focus.z + R(-span, span)];

  function ambient(dt) {
    if (!world) return;
    updateFocus();
    ambientAcc += dt;
    if (ambientAcc >= 0.25) {
      ambientAcc %= 0.25;
      for (const b of world.buildings?.values() ?? []) {
        if (b.progress < 1 || !b.working) continue;
        const cx = b.cx ?? b.x + b.size / 2, cz = b.cy ?? b.y + b.size / 2;
        if (Math.abs(cx - focus.x) > 30 || Math.abs(cz - focus.z) > 30 || !visible(cx, cz)) continue;
        const y = ground(cx, cz) + b.size * 0.45;
        if (b.kind === 'proboscis' && Math.random() < 0.6) fx.steam(cx + R(-0.3, 0.3), y, cz + R(-0.3, 0.3), [0.55, 0.42, 0.24], 0.7, 0.28);
        else if (b.kind === 'bilevat' && Math.random() < 0.7) fx.steam(cx + R(-0.5, 0.5), y, cz + R(-0.5, 0.5), [0.3, 0.45, 0.12], 0.8, 0.34);
        else if ((b.kind === 'gizzard' || b.kind === 'cortex' || b.kind === 'helix') && Math.random() < 0.18) fx.steam(cx + R(-0.5, 0.5), y, cz + R(-0.5, 0.5), b.kind === 'cortex' ? [0.3, 0.5, 0.55] : undefined, 0.55, 0.22);
        else if (b.hp < b.maxHp * 0.45 && Math.random() < 0.5) fx.steam(cx, y, cz, [0.06, 0.05, 0.045], 0.8, 0.55);
      }
      // creep releases spores
      if (world.creep) for (let i = 0; i < 14; i++) {
        const [x, z] = near(16);
        const tx = x | 0, tz = z | 0;
        if (tx < 0 || tz < 0 || tx >= world.W || tz >= world.H || !world.creep[tz * world.W + tx] || !visible(x, z) || Math.random() > 0.15) continue;
        const g = ground(x, z), col = fx.rgb([0.3, 0.17, 0.1]);
        P.spawn({ x, y: g + 0.1, z, vy: R(0.15, 0.4), vx: R(0, 0.25), curl: 0.5, frame: F.DOT, s0: 0.015, s1: 0.01, life: R(2, 4), fadeIn: 0.2, a: 0.6, ground: g, soft: 0, ...col });
      }
    }
    const biome = typeof world.biome === 'string' ? world.biome : world.biome?.id;
    moteAcc += dt * (biome === 'caldera' ? 60 : biome === 'dunes' ? 7 : 6);
    while (moteAcc >= 1) {
      moteAcc--;
      const [x, z] = near(22);
      if (!visible(x, z)) continue;
      const g = ground(x, z);
      const mote = (o) => P.spawn({ x, z, ground: g, soft: 0, frame: F.DOT, fadeIn: 0.2, ...o });
      if (biome === 'caldera') {
        const ember = Math.random() < 0.08;
        if (ember) mote({ y: g + R(0.1, 0.5), vx: R(0.2, 0.9), vy: R(0.4, 1.1), curl: 1.4, s0: 0.022, s1: 0.01, life: R(2, 4), lit: 0, add: 1, ...fx.rgb([2.2, 0.7, 0.1]) });
        else mote({ y: g + R(2, 6), vx: R(0.2, 0.7), vy: R(-0.8, -0.4), curl: 0.5, s0: R(0.018, 0.035), s1: 0.018, life: R(3.5, 6), lit: 0.6, a: 0.7, ...fx.rgb([0.3, 0.28, 0.27]) });
      } else if (biome === 'dunes' || biome === 'boneflats') {
        // thin dust wisps skating downwind
        mote({ y: g + R(0.1, 0.3), frame: F.WISP, soft: 1, vx: R(1.4, 2.6), vz: R(-1, -0.4), curl: 0.3, s0: 0.3, s1: R(0.8, 1.6), rot: R(-0.3, 0.3), life: R(2, 4), fadeIn: 0.35, a: R(0.1, 0.22), ...fx.rgb([0.75, 0.56, 0.34]) });
      } else {
        mote({ y: g + R(0.2, 1.6), vx: R(0.1, 0.5), vy: R(-0.03, 0.1), curl: 0.6, s0: 0.014, s1: 0.01, life: R(2.5, 5), lit: 0.8, a: 0.4, ...fx.rgb([0.55, 0.55, 0.3]) });
      }
    }
  }

  // moving bodies leave prints
  let trackClock = 0;
  function tracks(dt) {
    trackClock += dt;
    if (trackClock < 0.3 || !ctx.decals || !world?.units) return;
    trackClock = 0;
    for (const u of world.units.values()) {
      if (!u.moving || u.flying || u.hidden || !visible(u.x, u.y)) continue;
      const r = RADIUS[u.kind] ?? 0.4;
      if (u.kind === 'stinger' || (r < 0.4 && Math.random() > 0.3)) continue;
      ctx.decals.add('track', u.x, u.y, r * 0.75, Math.atan2(u.y - u.py, u.x - u.px));
    }
  }

  const steps = new Map();
  function footfalls() {
    if (!world?.units) return;
    for (const u of world.units.values()) {
      if (u.kind !== 'behemoth' && u.kind !== 'alpha' && u.kind !== 'mindreaver') continue;
      if (!u.moving || !visible(u.x, u.y)) continue;
      const next = steps.get(u.id) ?? 0;
      if (time < next) continue;
      const heavy = u.kind !== 'mindreaver';
      steps.set(u.id, time + (heavy ? 0.55 : 0.42));
      const side = (steps.size + Math.floor(time * 2)) & 1 ? 1 : -1, a = Math.atan2(u.y - u.py, u.x - u.px) + side * 1.57;
      const fx0 = u.x + Math.cos(a) * (heavy ? 0.7 : 0.45), fz = u.y + Math.sin(a) * (heavy ? 0.7 : 0.45);
      fx.dustSkirt(fx0, fz, heavy ? 1.3 : 0.8, [0.66, 0.5, 0.32], heavy ? 14 : 8);
      if (heavy) fx.chunks(fx0, ground(fx0, fz) + 0.1, fz, 4, 2.2, 0x4a3522, 0.09, { life: 1.4 });
      if (heavy) { decal('crack', fx0, fz, 0.45); shake(0.07, u.x, u.y); }
    }
    if (steps.size > 200) steps.clear();
  }

  const tmp = new THREE.Vector3();
  function syncSun() {
    const sun = ctx.engine?.sun;
    if (!sun) return;
    tmp.copy(sun.position);
    if (sun.target) tmp.sub(sun.target.position);
    P.uniforms.uSunDir.value.copy(tmp.normalize());
    P.uniforms.uSunColor.value.copy(sun.color).multiplyScalar(Math.min(1.8, sun.intensity * 0.5));
  }

  return {
    handle,
    kit: { P, fx, emitters, ground, decal, shake },
    update(dt, w = world, alpha = 1) {
      world = w;
      dt = Math.min(dt || 0, 0.1);
      time += dt;
      syncSun();
      if (dt > 0) { ambient(dt); tracks(dt); footfalls(); }
      emitters.update(dt);
      // one-frame particles from last frame are dropped by step before new ones are added
      P.step(dt, time);
      if (world?.projectiles) proj.drawProjectiles(world.projectiles.filter(p => visible(p.x, p.y)), dt, alpha);
      proj.drawBolts(dt);
      debris.update(dt, visible, p => { if (p.size > 0.14) fx.dustSkirt(p.x, p.z, p.size * 2, [0.34, 0.24, 0.15], 4); });
      lights.update(dt);
      ctx.camera.updateMatrixWorld();
      P.build(ctx.camera, visible);
    },
    get stats() { return { particles: P.count, debris: debris.count }; },
    dispose() { P.dispose(); debris.dispose(); lights.dispose(); },
  };
}
