// Damage, death, vision, target acquisition and turrets.
import { CHAMPION } from '../config/champions.js';
import { UNITS, HEART_COAT } from '../config/units.js';
import { BUILDINGS } from '../config/buildings.js';
import { RI } from '../config/resources.js';
import { unitStat, has, mul, PAGE, FIRST } from './mods.js';
import { emit } from './util.js';
import { killBuilding } from './build.js';
import { queryUnits, navState } from './pathing.js';
import { spawnUnit } from './units.js';
import { spawnProjectile } from './projectiles.js';
import { rewrite, bequeath, gather } from './signatures.js';
import { QUICKENING } from './world.js';

const BCELL = 8;
const caches = new WeakMap();

function cache(world) {
  let c = caches.get(world);
  if (!c) {
    c = { stats: new Map(), bgrid: [], bw: Math.ceil(world.W / BCELL), bh: Math.ceil(world.H / BCELL), alert: [-99, -99, -99], heart: [-99, -99, -99] };
    caches.set(world, c);
  }
  return c;
}

/** Per-tick cache of modded unit stats. */
export function stats(world, team, kind) {
  const c = cache(world);
  const key = team + kind;
  let s = c.stats.get(key);
  if (!s) {
    s = {
      dmg: unitStat(world, team, kind, 'dmg'), range: unitStat(world, team, kind, 'range'),
      cd: unitStat(world, team, kind, 'cd'), speed: unitStat(world, team, kind, 'speed'),
      armor: unitStat(world, team, kind, 'armor'), heal: unitStat(world, team, kind, 'heal'),
    };
    if (world.hazards?.wind) {
      // bone wind: ranged bodies lose reach, melee runs with it
      if (s.range >= 2) s.range *= 0.5; else s.speed *= 1.1;
    }
    c.stats.set(key, s);
  }
  return s;
}

/** Reset the stat cache and bucket organs. Call once per tick before targeting. */
export function prepareCombat(world) {
  const c = cache(world);
  c.stats.clear();
  c.bgrid = Array.from({ length: c.bw * c.bh }, () => null);
  for (const b of world.buildings.values()) {
    if (b.dead) continue;
    const cx = Math.max(0, Math.min(c.bw - 1, (b.cx / BCELL) | 0));
    const cy = Math.max(0, Math.min(c.bh - 1, (b.cy / BCELL) | 0));
    (c.bgrid[cy * c.bw + cx] ??= []).push(b);
  }
}

export function queryBuildings(world, x, y, r, cb) {
  const c = cache(world);
  const pad = r + 3;
  const x0 = Math.max(0, ((x - pad) / BCELL) | 0), x1 = Math.min(c.bw - 1, ((x + pad) / BCELL) | 0);
  const y0 = Math.max(0, ((y - pad) / BCELL) | 0), y1 = Math.min(c.bh - 1, ((y + pad) / BCELL) | 0);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const list = c.bgrid[cy * c.bw + cx];
      if (list) for (const b of list) if (!b.dead) cb(b);
    }
  }
}

export const isBuilding = (e) => e.size !== undefined;
export const isTurret = (b) => !!BUILDINGS[b.kind]?.turret;

/** Distance from a point to the edge of a unit or organ footprint. */
export function edgeDist(x, y, t) {
  if (isBuilding(t)) {
    const h = t.size / 2;
    const dx = Math.max(Math.abs(x - t.cx) - h, 0), dy = Math.max(Math.abs(y - t.cy) - h, 0);
    return Math.hypot(dx, dy);
  }
  return Math.max(0, Math.hypot(t.x - x, t.y - y) - UNITS[t.kind].radius);
}

export function canSee(world, team, t) {
  // a hidden body shows only to teams with something close by
  if (t.hidden && team !== t.team && !((t.spotted >> team) & 1)) return false;
  if (team > 1) return true;
  const vis = world.vis?.[team];
  if (!vis) return true;
  const W = world.W;
  if (isBuilding(t)) {
    for (let y = t.y; y < t.y + t.size; y++) for (let x = t.x; x < t.x + t.size; x++) if (vis[y * W + x] === 2) return true;
    return false;
  }
  return vis[Math.floor(t.y) * W + Math.floor(t.x)] === 2;
}

export const alive = (world, t) => !!t && !t.dead && (isBuilding(t) ? world.buildings.has(t.id) : world.units.has(t.id));

/** Entity for an id. Unit and organ ids may come from separate counters, so the type is remembered. */
export function lookup(world, id, organ) {
  if (id == null) return null;
  if (organ === true) return world.buildings.get(id) ?? null;
  if (organ === false) return world.units.get(id) ?? null;
  return world.units.get(id) ?? world.buildings.get(id) ?? null;
}

/**
 * Best hostile within r of (x,y): units and turrets before other organs, then nearest.
 * opts: {air, organs, minRange}
 */
export function findTarget(world, team, x, y, r, opts) {
  let best = null, score = Infinity;
  queryUnits(world, x, y, r + 1.2, (u) => {
    if (u.team === team || (!opts.air && UNITS[u.kind].fly)) return;
    const d = edgeDist(x, y, u);
    if (d > r || d < opts.minRange || d >= score || !canSee(world, team, u)) return;
    best = u; score = d;
  });
  if (opts.organs === false) return best;
  queryBuildings(world, x, y, r, (b) => {
    if (b.team === team) return;
    const d = edgeDist(x, y, b);
    if (d > r || d < opts.minRange) return;
    const s = d + (isTurret(b) && b.progress >= 1 ? 0 : 1000);
    if (s >= score || !canSee(world, team, b)) return;
    best = b; score = s;
  });
  return best;
}

/** How much of its first shelter a young Heart still gives, 1 to 0: whole for half the way to the Quickening, gone when it comes. */
export const shelter = (world) => {
  const g = BUILDINGS.heart.homeGuard;
  return Math.max(0, Math.min(1, (1 - world.time / world.quickenAt) / (1 - g.until)));
};

/** Bodies fighting on their own creep close to their Heart are harder to put down, most of all while it is young. */
function homeGuard(world, u, src) {
  if (u.team > 1 || world.creep?.[Math.floor(u.y) * world.W + Math.floor(u.x)] !== u.team + 1) return 1;
  const heart = world.buildings.get(world.teams[u.team].heartId), g = BUILDINGS.heart.homeGuard;
  return heart && Math.hypot(u.x - heart.cx, u.y - heart.cy) < g.radius ? g.taken + (UNITS[src?.kind]?.tier === 3 ? 0 : (g.young - g.taken) * shelter(world)) : 1;
}

/** A selected line hits harder with every kill. */
const prowess = (world, src) => (src?.first ? FIRST : 1) * (src?.scar ? 1.2 : 1) * (src?.maxHp && !isBuilding(src) && world.teams[src.team]?.few ? 1.3 : 1) * (1 + PAGE * (src?.pages ?? 0)) * (src?.kills > 0 && has(world.teams[src.team], 'selection') ? 1 + 0.04 * Math.min(10, src.kills) : 1);

export function damageUnit(world, u, dmg, src, opts) {
  if (!u || u.dead || !(dmg > 0)) return 0;
  const raw = opts?.pierceArmor, own = world.teams[u.team];
  if (src?.kind === 'hazard' && has(own, 'native')) return 0;
  dmg *= prowess(world, src);
  if (src?.kind === 'hazard') dmg *= mul(own, 'hazard.dmg');
  if (u.gift === 'plated') dmg *= CHAMPION.plated;
  if (world.time - (u.movedAt ?? -9) > 2 && has(own, 'stonestill')) dmg *= 0.75;
  if (src?.maxHp && !isBuilding(src) && src.team < 2 && u.hp < u.maxHp * 0.35 && has(world.teams[src.team], 'mercy')) dmg *= 1.45;
  if (own?.few && src) dmg *= 0.75;
  if (own?.known && has(own, 'immune')) dmg *= 1 - 0.01 * Math.min(30, own.known[src?.kind] ?? 0);
  const real = (raw ? dmg : Math.max(1, dmg - stats(world, u.team, u.kind).armor)) * homeGuard(world, u, src);
  u.hp -= real;
  u.lastHit = world.time;
  if (src?.id != null && src.team !== u.team) { u.attacker = src.id; u.attackerOrgan = isBuilding(src); }
  if (!raw) emit(world, 'hit', { kind: src?.kind ?? 'hit', x: u.x, y: u.y, dmg: real, big: real >= 30, team: u.team });
  if (u.hp <= 0 && !u.spared && UNITS[u.kind].tier >= 2 && u.team < 2 && has(world.teams[u.team], 'telomere')) {
    u.spared = true;
    u.hp = u.maxHp * 0.2;
    emit(world, 'heal', { x: u.x, y: u.y, team: u.team });
  }
  if (src?.team < 2 && src.team !== u.team && src.maxHp) {
    if (has(world.teams[src.team], 'numbing')) u.slow = Math.max(u.slow ?? 0, 1.5);
    // teeth pay for what they touch
    if (!isBuilding(src) && !src.dead && UNITS[src.kind] && !UNITS[src.kind].proj && has(world.teams[u.team], 'acidblood')) damageUnit(world, src, 7, { team: u.team, kind: 'acid' }, { pierceArmor: true });
  }
  if (u.hp > 0 && u.hp < u.maxHp / 2 && !u.scar && u.team < 2 && has(own, 'scarred')) u.scar = true;
  if (u.hp <= 0) killUnit(world, u, src);
  return real;
}

export function killUnit(world, u, src) {
  if (!u || u.dead) return;
  u.dead = true;
  u.hp = 0;
  world.units.delete(u.id);
  const def = UNITS[u.kind];
  const team = world.teams[u.team];
  emit(world, 'death', { id: u.id, kind: u.kind, a: u.a, x: u.x, y: u.y, team: u.team });
  if (team?.stats) team.stats.unitsLost = (team.stats.unitsLost ?? 0) + 1;

  gather(world, u);
  if (u.team < 2 && has(team, 'ossuary') && team.pool) team.pool[RI.calcite] += 4;
  if (u.team < 2 && has(team, 'avenge')) for (const v of world.units.values()) if (v.team === u.team && Math.abs(v.x - u.x) < 4 && Math.abs(v.y - u.y) < 4) v.grief = world.time + 3;
  const killer = src && src.team !== u.team ? world.teams[src.team] : null;
  if (killer && src.team < 2) {
    if (killer.stats) {
      killer.stats.kills = (killer.stats.kills ?? 0) + 1;
      if (has(killer, 'immune')) (killer.known ??= {})[u.kind] = (killer.known[u.kind] ?? 0) + 1;
      if (has(killer, 'samples') && killer.stats.kills % 20 === 0) { killer.pool[RI.neurogel] += 8; killer.pool[RI.strand] += 2; }
      if (has(killer, 'letters') && killer.stats.kills % 8 === 0 && (killer.stats.letters ?? 0) < 30) { killer.stats.letters = (killer.stats.letters ?? 0) + 1; killer.stats.codons = (killer.stats.codons ?? 0) + 1; }
      if (u.kind === 'alpha' && u.team === 2) killer.stats.alphaKills = (killer.stats.alphaKills ?? 0) + 1;
    }
    const gain = (def.bounty ?? 0) + (has(killer, 'bloodtithe') ? 2 : 0);
    if (gain && killer.pool) killer.pool[RI.biomass] += gain;
  }
  if (killer && src.maxHp && !isBuilding(src)) src.kills = (src.kills ?? 0) + 1;
  if (killer && !src.dead && UNITS[src.kind]?.rewrites) rewrite(world, src);
  if (def.rewrites) bequeath(world, u);
  if (killer && src.kind !== 'contagion' && has(killer, 'contagion')) {
    emit(world, 'explode', { kind: 'volatile', x: u.x, y: u.y, r: 1.5, team: src.team });
    splash(world, src.team, u.x, u.y, 1.5, 16, { team: src.team, kind: 'contagion' }, { organs: false });
  }
  if (def.tier === 3 && u.team < 2 && has(team, 'atavism')) {
    for (const a of [0, 2.1, 4.2]) spawnUnit(world, u.team, 'ravager', u.x + Math.cos(a) * 0.7, u.y + Math.sin(a) * 0.7);
  }
  if (killer && src.kind && !isBuilding(src) && !src.dead && src.maxHp && has(killer, 'cannibal')) {
    src.hp = Math.min(src.maxHp, src.hp + src.maxHp * 0.2);
  }
  if (u.kind === 'skitter' && has(team, 'volatile')) {
    emit(world, 'explode', { kind: 'volatile', x: u.x, y: u.y, r: 1.3, team: u.team });
    splash(world, u.team, u.x, u.y, 1.3, 14, { team: u.team, kind: 'volatile' }, { air: false });
  }
  if (u.kind === 'ravager' && has(team, 'splitter')) {
    for (const off of [-0.35, 0.35]) spawnUnit(world, u.team, 'skitter', u.x + off, u.y + off * 0.5);
  }
}

/** Damage every hostile of `team` around a point. */
export function splash(world, team, x, y, r, dmg, src, opts = {}) {
  const hit = [];
  queryUnits(world, x, y, r + 1.2, (u) => {
    if (u.team === team || (opts.air === false && UNITS[u.kind].fly)) return;
    if (u !== opts.skip && edgeDist(x, y, u) <= r) hit.push(u);
  });
  const organs = [];
  if (opts.organs !== false) {
    queryBuildings(world, x, y, r, (b) => {
      if (b.team !== team && b !== opts.skip && edgeDist(x, y, b) <= r) organs.push(b);
    });
  }
  for (const u of hit) damageUnit(world, u, dmg, src);
  for (const b of organs) damageBuilding(world, b, dmg * (opts.vsBuilding ?? 1), src);
}

/** Share of a blow a Heart feels, by the tier of the body that strikes. The coat wears thin as the battle ages. */
export function heartCoat(world, src) {
  const range = HEART_COAT[UNITS[src?.kind]?.tier];
  if (!range) return 1;
  const age = Math.max(0, Math.min(1, (world.time / world.quickenAt - 0.52) / 0.48));
  // the first regions' Hearts are younger things, the deep ones old and hard (the First Hunger has its own hide)
  const d = world.difficulty;
  const soft = d < 1.05 ? 1 + 0.4 * Math.min(1, (1.05 - d) / 0.35) : world.boss ? 0.55 : 1 / (1 + 1.2 * Math.min(1, (d - 1) / 0.4));
  // and a Heart that is struck by a much-evolved brood has had to evolve a hide to match
  const met = 1 / (1 + 0.013 * (world.teams[src.team].boons?.length ?? 0));
  const share = (range[0] + (range[1] - range[0]) * age) * soft * met * (has(world.teams[src.team], 'codebreaker') ? 1.6 : 1);
  const thin = world.quickening ? Math.min(1, (world.time - world.quickenAt) / 240) : 0;
  return share + Math.max(0, 1 - share) * thin * 0.7;
}

export function damageBuilding(world, b, dmg, src) {
  if (!b || b.dead || !(dmg > 0)) return 0;
  if (src?.kind === 'hazard') {
    if (has(world.teams[b.team], 'native')) return 0;
    dmg *= mul(world.teams[b.team], 'hazard.dmg');
  }
  dmg *= prowess(world, src) * (src && !isBuilding(src) ? mul(world.teams[src.team], 'siege.dmg') : 1);
  // armour takes a flat bite, never more than would leave 1 (and never inflates a trickle)
  dmg = Math.max(Math.min(1, dmg), dmg - (BUILDINGS[b.kind]?.armor ?? 0));
  if (world.quickening) dmg *= 1 + QUICKENING.organDamage * Math.max(0, world.time - world.quickenAt) / 60;
  // a Heart's coat reads simple genes and shrugs them off: evolved bodies break it
  if (b.kind === 'heart') dmg *= world.time < b.clenchUntil || (b.team === 1 && world.boss?.sealed) ? 0 : heartCoat(world, src);
  else if (b.team < 2 && UNITS[src?.kind]?.tier < 3) {
    // the organs round a young Heart share its shelter: an early raid hurts the edges, not the core
    const h = world.buildings.get(world.teams[b.team].heartId), g = BUILDINGS.heart.homeGuard;
    if (h && Math.hypot(b.cx - h.cx, b.cy - h.cy) < g.radius) dmg *= 1 + (g.organ - 1) * shelter(world);
  }
  b.hp -= dmg;
  b.hurtAt = world.time;
  const c = cache(world);
  const t = b.team;
  emit(world, 'hit', { kind: src?.kind ?? 'hit', x: b.cx, y: b.cy, dmg, big: dmg >= 30, team: t });
  if (t < 2 && world.time - c.alert[t] >= 8) {
    c.alert[t] = world.time;
    emit(world, 'alert', { msg: 'Your organs are under attack', x: b.cx, y: b.cy, team: t });
  }
  if (b.kind === 'heart' && world.time - c.heart[t] >= 1) {
    c.heart[t] = world.time;
    emit(world, 'heartHit', { x: b.cx, y: b.cy, team: t });
  }
  // thorns: melee attackers bleed on the shell
  if (src?.maxHp && !isBuilding(src) && !src.dead && UNITS[src.kind] && !UNITS[src.kind].proj && has(world.teams[t], 'thorns')) {
    damageUnit(world, src, 8, { team: t, kind: 'thorns' });
  }
  if (b.hp <= 0) {
    b.hp = 0;
    killBuilding(world, b, src?.team ?? -1);
  }
  return dmg;
}

/** Attacking organs. Weeping Glands heal in production.js. */
export function stepTurrets(world, dt) {
  for (const b of world.buildings.values()) {
    const t = BUILDINGS[b.kind]?.turret;
    if (!t || b.dead || b.progress < 1) continue;
    b.cd = Math.max(0, (b.cd ?? 0) - dt);
    if (b.cd > 0) continue;
    const team = world.teams[b.team];
    const range = t.range * mul(team, 'turret.range') * (world.hazards?.wind ? 0.5 : 1);
    const reach = (e) => edgeDist(b.cx, b.cy, e);
    let target = lookup(world, b.targetId, b.targetOrgan);
    if (!alive(world, target) || target.team === b.team || reach(target) > range || reach(target) < (t.minRange ?? 0) || !canSee(world, b.team, target)) {
      target = findTarget(world, b.team, b.cx, b.cy, range, { air: t.hitsAir, minRange: t.minRange ?? 0 });
    }
    b.targetId = target?.id ?? null;
    b.targetOrgan = target ? isBuilding(target) : undefined;
    if (!target) { b.cd = 0.2; continue; }
    b.cd = t.cd;
    spawnProjectile(world, t.proj, b, target, t.dmg * mul(team, 'turret.dmg'), { aoe: t.aoe });
  }
}
