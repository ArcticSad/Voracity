// Biome hazards: telegraphed, seeded, point-symmetric about the map centre, and hostile to every team.
// Hearts are never harmed. Uses its own rng so it does not disturb the rest of the simulation.
import { LAW_BY_ID } from '../config/laws.js';
import { HAZARDS, BIOME_HAZARD, HAZARD_TIMING } from '../config/hazards.js';
import { UNITS } from '../config/units.js';
import { RI } from '../config/resources.js';
import { mulberry32, emit } from './util.js';
import { has } from './mods.js';
import { damageUnit, damageBuilding } from './combat.js';

const SRC = { team: -1, kind: 'hazard' };

export function initHazards(world) {
  const rng = mulberry32((world.seed ^ 0x48415a41) >>> 0);
  world.hazards = {
    rng, kind: BIOME_HAZARD[world.biome] ?? null, active: null, heaps: [], wind: false,
    next: HAZARD_TIMING.first + rng() * HAZARD_TIMING.firstJitter,
    strength: 0.85 + 0.15 * (world.difficulty ?? 1),
  };
}

/** Sight multiplier at a point. */
export function hazardSight(world, x, y) {
  const h = world.hazards, a = h?.active;
  if (!a || a.phase !== 'strike') return 1;
  if (h.wind) return HAZARDS.bonewind.sight;
  if (a.kind === 'spores' && inCloud(a, x, y)) return HAZARDS.spores.sight;
  return 1;
}

const inCloud = (a, x, y) => a.clouds.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.r * c.r);
const clampTo = (v, max) => Math.max(3, Math.min(max - 3, v));
const event = (world, a, phase, extra) => emit(world, 'hazard', { kind: a.kind, phase, ...geometry(a), ...extra });

function geometry(a) {
  if (a.kind === 'worm') return { line: a.line, halfWidth: a.halfWidth, warn: a.def.warn, dur: a.def.strike };
  if (a.kind === 'eruption' || a.kind === 'crossing') return { circles: a.circles.map((c) => ({ ...c })), warn: a.def.warn, dur: a.def.strike };
  if (a.kind === 'spores') return { clouds: a.clouds.map((c) => ({ ...c })), warn: a.def.warn, dur: a.def.strike };
  return { warn: a.def.warn, dur: a.def.strike };
}

function wormGeometry(world, rng) {
  const { W, H } = world, [s0, s1] = world.map.starts;
  const axis = s0 && s1 ? Math.atan2(s1.y - s0.y, s1.x - s0.x) : Math.PI / 4;
  // never aimed down the home-to-home axis, so it cannot run over both bases
  const ang = axis + (0.6 + rng() * (Math.PI - 1.2));
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const half = (Math.min(W, H) / 2 - 4) / Math.max(Math.abs(dx), Math.abs(dy));
  return { x0: W / 2 - dx * half, y0: H / 2 - dy * half, x1: W / 2 + dx * half, y1: H / 2 + dy * half };
}

function eruptionCircles(world, rng) {
  const { W, H } = world;
  const vents = (world.map.nodes ?? []).filter((n) => (n.res === 'ichor' || n.res === 'brimstone') && n.x + n.y < (W + H) / 2);
  const pairs = 1 + (rng() < 0.6 ? 1 : 0);
  const out = [];
  for (let i = 0; i < pairs; i++) {
    const v = vents.length ? vents.splice(Math.floor(rng() * vents.length), 1)[0]
      : { x: W * (0.2 + rng() * 0.6), y: H * (0.2 + rng() * 0.3) };
    const a = rng() * Math.PI * 2, d = rng() * 2.5;
    const x = clampTo(v.x + Math.cos(a) * d, W), y = clampTo(v.y + Math.sin(a) * d, H);
    out.push({ x, y, r: HAZARDS.eruption.r }, { x: W - x, y: H - y, r: HAZARDS.eruption.r });
  }
  if (pairs === 1 || rng() < 0.5) out.push({ x: W / 2, y: H / 2, r: HAZARDS.eruption.r });
  return out;
}

function sporeClouds(world, rng) {
  const { W, H } = world, def = HAZARDS.spores, out = [];
  for (const [lo, hi] of [[5, 14], [18, 30]]) {
    const a = rng() * Math.PI * 2, d = lo + rng() * (hi - lo), v = rng() * Math.PI * 2;
    const x = clampTo(W / 2 + Math.cos(a) * d, W), y = clampTo(H / 2 + Math.sin(a) * d, H);
    const vx = Math.cos(v) * def.speed, vy = Math.sin(v) * def.speed;
    out.push({ x, y, vx, vy, r: def.r }, { x: W - x, y: H - y, vx: -vx, vy: -vy, r: def.r });
  }
  return out;
}

/** One or two pairs of rings, each facing its twin across the middle of the map. */
function crossingRings(world, rng) {
  const { W, H } = world, r = HAZARDS.crossing.r, out = [], [s] = world.map.starts, open = (x, y) => world.map.tile[Math.floor(y) * W + Math.floor(x)] === 0;
  for (let n = 0, tries = 0; n < 2 && tries < 60; tries++) {
    const a = rng() * Math.PI * 2, d = 12 + rng() * Math.min(W, H) * 0.24, x = clampTo(W / 2 + Math.cos(a) * d, W), y = clampTo(H / 2 + Math.sin(a) * d, H);
    if (!open(x, y) || (s && Math.min(Math.hypot(x - s.x, y - s.y), Math.hypot(W - x - s.x, H - y - s.y)) < 20) || out.some((c) => Math.hypot(c.x - x, c.y - y) < 2.4 * r)) continue;
    out.push({ x, y, r }, { x: W - x, y: H - y, r });
    n++;
  }
  return out;
}

/** Everything on foot inside a ring trades places with the ring opposite. The map is the same both ways round, so the ground is too. */
function cross(world, a) {
  const { W, H } = world;
  for (const u of groundUnits(world)) {
    if (u.root > 0 || has(world.teams[u.team], 'native') || !a.circles.some((c) => Math.hypot(u.x - c.x, u.y - c.y) <= c.r)) continue;
    const x = W - u.x, y = H - u.y, i = Math.floor(y) * W + Math.floor(x);
    if (world.map.tile[i] || world.occ[i]) continue;
    u.x = u.px = x; u.y = u.py = y;
    u.stunT = Math.max(u.stunT ?? 0, a.def.stun);
  }
}

/** Begin a hazard's warning now (defaults to the biome's own). */
export function triggerHazard(world, kind) {
  if (!world?.hazards) return null;
  const h = world.hazards;
  kind ??= h.kind;
  const def = HAZARDS[kind];
  if (!def) return null;
  if (h.active) finish(world);
  const a = (h.active = { kind, def, phase: 'warn', t: 0 });
  if (kind === 'worm') Object.assign(a, { line: wormGeometry(world, h.rng), halfWidth: def.halfWidth, hit: new Set(), breached: 0 });
  else if (kind === 'crossing') a.circles = crossingRings(world, h.rng);
  else if (kind === 'eruption') a.circles = eruptionCircles(world, h.rng);
  else if (kind === 'spores') a.clouds = sporeClouds(world, h.rng);
  h.next = world.time + (HAZARD_TIMING.gapMin + h.rng() * (HAZARD_TIMING.gapMax - HAZARD_TIMING.gapMin)) / (LAW_BY_ID[world.law]?.restless ?? 1);
  event(world, a, 'warn');
  const at = a.circles?.[0] ?? a.clouds?.[0] ?? { x: world.W / 2, y: world.H / 2 };
  emit(world, 'alert', { msg: `${def.name}: ${def.line}`, team: 0, x: at.x, y: at.y });
  return a;
}

function finish(world) {
  const h = world.hazards, a = h.active;
  if (!a) return;
  h.wind = false;
  h.active = null;
  event(world, a, 'end', a.kind === 'worm' ? { heaps: h.heaps.map((p) => ({ x: p.x, y: p.y })) } : {});
}

const hurtUnit = (world, u, dmg) => damageUnit(world, u, dmg * world.hazards.strength, SRC);
const hurtOrgan = (world, b, dmg) => damageBuilding(world, b, dmg * world.hazards.strength, SRC);
const bleed = (world, u, dps, dt) => damageUnit(world, u, dps * world.hazards.strength * dt, SRC, { pierceArmor: true });
const groundUnits = (world) => [...world.units.values()].filter((u) => !UNITS[u.kind].fly);
const organs = (world) => [...world.buildings.values()].filter((b) => b.kind !== 'heart');
const nearOrgan = (b, x, y, r) => {
  const h = b.size / 2;
  return Math.hypot(Math.max(Math.abs(x - b.cx) - h, 0), Math.max(Math.abs(y - b.cy) - h, 0)) <= r;
};

function breach(world, a, s) {
  const { x0, y0, x1, y1 } = a.line;
  const x = x0 + (x1 - x0) * s, y = y0 + (y1 - y0) * s, r = a.def.breachRadius;
  for (const u of groundUnits(world)) {
    if (!a.hit.has(u.id) && Math.hypot(u.x - x, u.y - y) <= r) { a.hit.add(u.id); hurtUnit(world, u, a.def.unitDmg); }
  }
  for (const b of organs(world)) {
    if (!a.hit.has('b' + b.id) && nearOrgan(b, x, y, r)) { a.hit.add('b' + b.id); hurtOrgan(world, b, a.def.organDmg); }
  }
  event(world, a, 'strike', { breach: { x, y, r } });
}

function stepWorm(world, a) {
  const def = a.def, { x0, y0, x1, y1 } = a.line;
  const lx = x1 - x0, ly = y1 - y0, len = Math.hypot(lx, ly);
  const head = Math.min(1, a.t / def.strike);
  while (a.breached < def.breaches.length && head >= def.breaches[a.breached]) breach(world, a, def.breaches[a.breached++]);
  const along = (x, y) => Math.max(0, Math.min(1, ((x - x0) * lx + (y - y0) * ly) / (len * len)));
  for (const u of groundUnits(world)) {
    if (a.hit.has(u.id)) continue;
    const s = along(u.x, u.y);
    if (s <= head && Math.hypot(u.x - x0 - lx * s, u.y - y0 - ly * s) <= def.halfWidth + UNITS[u.kind].radius) {
      a.hit.add(u.id);
      hurtUnit(world, u, def.unitDmg);
    }
  }
  for (const b of organs(world)) {
    if (a.hit.has('b' + b.id)) continue;
    const s = along(b.cx, b.cy);
    if (s <= head && nearOrgan(b, x0 + lx * s, y0 + ly * s, def.halfWidth)) {
      a.hit.add('b' + b.id);
      hurtOrgan(world, b, def.organDmg);
    }
  }
}

function dropCarrion(world, a) {
  const { x0, y0, x1, y1 } = a.line;
  for (const s of a.def.heapAt) {
    world.hazards.heaps.push({ x: x0 + (x1 - x0) * s, y: y0 + (y1 - y0) * s, left: a.def.heapBiomass, t: a.def.heapLife });
  }
}

/** Carrion goes to whoever holds the creep under it, else to a ground body feeding on it. */
function stepHeaps(world, dt) {
  const h = world.hazards;
  if (!h.heaps.length) return;
  for (const p of h.heaps) {
    p.t -= dt;
    let team = world.creep[Math.floor(p.y) * world.W + Math.floor(p.x)] - 1;
    if (team < 0) {
      let best = 1.8;
      for (const u of world.units.values()) {
        const d = Math.hypot(u.x - p.x, u.y - p.y);
        if (u.team < 2 && d < best && !UNITS[u.kind].fly) { best = d; team = u.team; }
      }
    }
    if (team < 0 || team > 1) continue;
    const bite = Math.min(p.left, HAZARDS.worm.heapRate * dt);
    p.left -= bite;
    world.teams[team].pool[RI.biomass] += bite;
  }
  h.heaps = h.heaps.filter((p) => p.t > 0 && p.left > 1e-6);
}

function erupt(world, a) {
  for (const c of a.circles) {
    for (const u of groundUnits(world)) if (Math.hypot(u.x - c.x, u.y - c.y) <= c.r + UNITS[u.kind].radius) hurtUnit(world, u, a.def.unitDmg);
    for (const b of organs(world)) if (nearOrgan(b, c.x, c.y, c.r)) hurtOrgan(world, b, a.def.organDmg);
  }
}

function waterMask(world) {
  const h = world.hazards;
  if (h.water) return h.water;
  const { W, H } = world, reach = HAZARDS.leech.reach, mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (world.map.tile[y * W + x] !== 2) continue;
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
      const tx = x + i, ty = y + j;
      if (tx >= 0 && ty >= 0 && tx < W && ty < H && i * i + j * j <= (reach + 0.5) ** 2) mask[ty * W + tx] = 1;
    }
  }
  return (h.water = mask);
}

function stepActive(world, dt) {
  const h = world.hazards, a = h.active;
  a.t += dt;
  if (a.phase === 'warn') {
    if (a.t < a.def.warn) return;
    a.phase = 'strike';
    a.t = 0;
    if (a.kind === 'bonewind') h.wind = true;
    if (a.kind === 'eruption') erupt(world, a);
    if (a.kind === 'crossing') cross(world, a);
    event(world, a, 'strike');
  }
  if (a.kind === 'worm') stepWorm(world, a);
  else if (a.kind === 'eruption') {
    for (const u of groundUnits(world)) if (a.circles.some((c) => Math.hypot(u.x - c.x, u.y - c.y) <= c.r)) bleed(world, u, a.def.burn, dt);
  } else if (a.kind === 'leech') {
    const mask = waterMask(world);
    for (const u of groundUnits(world)) {
      if (!mask[Math.floor(u.y) * world.W + Math.floor(u.x)] || has(world.teams[u.team], 'native')) continue;
      u.slow = Math.max(u.slow, dt * 2);
      bleed(world, u, a.def.drain, dt);
    }
  } else if (a.kind === 'whiteout') {
    for (const u of groundUnits(world)) if (!has(world.teams[u.team], 'native') && world.creep[Math.floor(u.y) * world.W + Math.floor(u.x)] !== u.team + 1) u.slow = Math.max(u.slow, dt * 2);
  } else if (a.kind === 'spores') {
    for (const c of a.clouds) {
      c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.x < 3 || c.x > world.W - 3) c.vx = -c.vx;
      if (c.y < 3 || c.y > world.H - 3) c.vy = -c.vy;
    }
    for (const u of [...world.units.values()]) if (inCloud(a, u.x, u.y)) bleed(world, u, a.def.dot, dt);
    for (const b of world.buildings.values()) {
      if (b.progress >= 1 && b.hp < b.maxHp && inCloud(a, b.cx, b.cy)) b.hp = Math.min(b.maxHp, b.hp + a.def.heal * dt);
    }
  }
  if (a.t >= a.def.strike - 1e-6) {
    if (a.kind === 'worm') dropCarrion(world, a);
    finish(world);
  }
}

export function stepHazards(world, dt) {
  const h = world.hazards;
  if (!h) return;
  if (!h.active && h.kind && world.time >= h.next) triggerHazard(world);
  if (h.active) stepActive(world, dt);
  stepHeaps(world, dt);
}
