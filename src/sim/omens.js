// Omens (config/omens.js): one at a time, announced, on ground as far from one Heart as from the other.
// Has its own rng, so a battle's other rolls stay as they were.
import { OMENS, OMEN_BY_ID, OMEN_TIMING as T } from '../config/omens.js';
import { LAW_BY_ID } from '../config/laws.js';
import { UNITS } from '../config/units.js';
import { RI } from '../config/resources.js';
import { mulberry32, emit } from './util.js';
import { has, mul, recompute } from './mods.js';
import { killBuilding } from './build.js';
import { spawnUnit } from './units.js';
import { offerPick } from './milestones.js';

/** How Omens come in this battle: some ground has its own pace. */
export const paceOf = (world) => ({ ...T, ...LAW_BY_ID[world.law]?.omens });

export function initOmens(world) {
  const rng = mulberry32((world.seed ^ 0x4f4d454e) >>> 0);
  world.omens = { rng, active: null, count: 0, bag: [], side: rng() < 0.5 ? 1 : -1, next: 0 };
  const P = paceOf(world);
  world.omens.next = P.first + rng() * P.firstJitter;
}

/** Open ground on the line where both walks are equally long. */
function site(world) {
  const { W, H, map, occ, omens: o } = world, [a, b] = map.starts;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
  const open = (x, y, R) => {
    x = Math.floor(x); y = Math.floor(y);
    if (x < R + 2 || y < R + 2 || x >= W - R - 2 || y >= H - R - 2) return false;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const k = (y + j) * W + x + i;
      if (i * i + j * j <= R * R + 1 && (map.tile[k] !== 0 || occ[k])) return false;
    }
    return true;
  };
  o.side = -o.side;
  const want = o.side * W * (0.1 + o.rng() * 0.22);
  for (const R of [5, 4, 3]) for (let k = 0; k < W * 0.8; k++) {
    const s = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
    for (const off of [0, 1.5, -1.5, 3, -3]) {
      const x = mx + nx * s + (off * (b.x - a.x)) / d, y = my + ny * s + (off * (b.y - a.y)) / d;
      if (open(x, y, R)) return { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 };
    }
  }
  return null;
}

/** Begin one now (tests and the console may name it). */
export function triggerOmen(world, id) {
  const o = world.omens;
  if (!o || !world.map.starts?.[1]) return null;
  if (!o.bag.length) o.bag = OMENS.map((x) => x.id);
  id = OMEN_BY_ID[id] ? id : o.bag.splice(Math.floor(o.rng() * o.bag.length), 1)[0];
  const at = site(world);
  if (!at) { o.next = world.time + 60; return null; }
  o.count++;
  o.active = { id, n: o.count, ...at, r: T.radius, phase: 'warn', left: T.warn, claim: 0, by: -1, contested: false };
  emit(world, 'omen', { phase: 'warn', id, x: at.x, y: at.y });
  return o.active;
}

export function stepOmens(world, dt) {
  const o = world.omens;
  if (!o) return;
  const a = o.active;
  if (!a) {
    const P = paceOf(world);
    if (world.time >= o.next && o.count < P.max && (P.race || !world.quickening)) triggerOmen(world);
    return;
  }
  a.left -= dt;
  if (a.phase === 'warn') {
    if (a.left <= 0) { a.phase = 'open'; a.left = T.open; emit(world, 'omen', { phase: 'open', id: a.id, x: a.x, y: a.y }); }
    return;
  }
  const weight = [0, 0];
  for (const u of world.units.values()) {
    if (u.team > 1 || u.dead || (u.x - a.x) ** 2 + (u.y - a.y) ** 2 > a.r * a.r) continue;
    weight[u.team] += UNITS[u.kind].psyche || 1;
  }
  a.contested = weight[0] > 0 && weight[1] > 0;
  const holder = a.contested ? -1 : weight[0] ? 0 : weight[1] ? 1 : -1;
  // a crowd reads faster than one pair of eyes, up to a point
  const rate = holder < 0 ? 0 : (0.5 + 0.5 * Math.min(1, weight[holder] / 10)) / T.claim * dt;
  if (holder >= 0 && a.by !== holder) {
    a.claim -= rate * 2;
    if (a.claim <= 0) { a.claim = 0; a.by = holder; }
  } else if (holder >= 0) a.claim += rate * (has(world.teams[holder], 'lodestone') ? 1.6 : 1) * mul(world.teams[holder], 'omen.claim');
  else if (!a.contested) a.claim = Math.max(0, a.claim - dt / 40);
  if (a.claim >= 1) return finish(world, a.by);
  // it will not close while somebody is on it
  if (a.left <= 0 && holder < 0 && !a.contested) finish(world, -1);
}

function finish(world, team) {
  const o = world.omens, a = o.active;
  o.active = null;
  const P = paceOf(world);
  o.next = world.time + P.gap + o.rng() * P.gapJitter;
  if (team >= 0) { grant(world, team, a); world.teams[team].stats.omens = (world.teams[team].stats.omens ?? 0) + 1; if (has(world.teams[team], 'lodestone')) recompute(world, team); }
  emit(world, 'omen', { phase: team < 0 ? 'fade' : 'claimed', id: a.id, x: a.x, y: a.y, team });
  if (P.race && team >= 0) {
    const n = world.teams[team].stats.omens;
    const loser = world.buildings.get(world.teams[1 - team].heartId);
    if (n >= P.race && loser) { loser.hp = 0; killBuilding(world, loser, team); world.checkWin(); if (world.over) world.endedBy = 'omens'; }
    else emit(world, 'alert', { msg: `The ground has heard ${team ? 'the rival' : 'you'} ${n} of ${P.race} times`, team: 0, x: a.x, y: a.y });
  }
}

function grant(world, id, a) {
  const team = world.teams[id], pool = team.pool, late = 1 + Math.min(1, world.time / 1200);
  const give = (o) => { for (const [k, v] of Object.entries(o)) pool[RI[k]] += Math.round(v * late); };
  if (a.id === 'bloom') offerPick(world, team);
  else if (a.id === 'carcass') give({ biomass: 260, calcite: 120 });
  else if (a.id === 'geyser') give({ neurogel: 30, acid: 30, strand: 9 });
  else if (a.id === 'strays') {
    ['alpha', 'prowler', 'prowler', 'prowler', 'spitjaw', 'spitjaw'].forEach((kind, i) => spawnUnit(world, id, kind, a.x + Math.cos(i * 1.05) * (i ? 1.8 : 0), a.y + Math.sin(i * 1.05) * (i ? 1.8 : 0)));
  } else if (a.id === 'salve') {
    const mend = (e, k) => { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * k); };
    for (const u of world.units.values()) if (u.team === id) mend(u, 0.5);
    for (const b of world.buildings.values()) if (b.team === id && b.progress >= 1) mend(b, b.kind === 'heart' ? 0.2 : 0.5);
  } else if (a.id === 'rain') {
    for (const u of world.units.values()) if (u.team === id) u.rageT = Math.max(u.rageT ?? 0, 40);
  } else if (a.id === 'egg') spawnUnit(world, id, 'behemoth', a.x, a.y);
  else if (a.id === 'cyst') { give({ biomass: 150 }); team.stats.codons = (team.stats.codons ?? 0) + 40; }
}
