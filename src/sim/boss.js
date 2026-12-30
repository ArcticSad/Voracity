// The First Hunger's fight, plus the opening advantages of elite affixes (both are rival set pieces).
import { AFFIX_BY_ID, VENOM_GROUND_DPS } from '../config/affixes.js';
import { PLASMID_BY_ID, VIAL_BY_ID } from '../config/plasmids.js';
import { BUILDINGS } from '../config/buildings.js';
import { UNITS } from '../config/units.js';
import { RI } from '../config/resources.js';
import { rollBoons, BOON_BY_ID } from '../config/boons.js';
import { emit } from './util.js';
import { has, applyBoon } from './mods.js';
import { damageUnit, damageBuilding } from './combat.js';
import { addBuilding, removeBuilding } from './build.js';
import { spawnUnit } from './units.js';
import { FACES, MIRROR, HEARTS } from '../config/faces.js';

const RIVAL = 1;
export const BOSS = {
  quakeDelay: 2.5, quakeRadius: 11, quakeUnit: 60, quakeOrgan: 100, quakeStun: 1.5,
  waves: [{ skitter: 8, quill: 3, ravager: 2 }, { skitter: 10, quill: 4, ravager: 3, stinger: 3 }],
  tendrilEvery: [40, 30], tendrilCount: [2, 3], tendrilWarn: 4, tendrilLife: 22,
};

/** Unit vector from the rival start toward the map centre, and a point `d` out / `side` across. */
function frame(world) {
  const heart = world.buildings.get(world.teams[RIVAL].heartId);
  const dx = world.W / 2 - heart.cx, dy = world.H / 2 - heart.cy, l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l;
  return (d, side = 0) => ({ x: heart.cx + ux * d - uy * side, y: heart.cy + uy * d + ux * side });
}

/** Bodies and organs that plasmids and vials bring to the start of a battle. */
export function unpackItems(world, teamId) {
  const team = world.teams[teamId], heart = world.buildings.get(team.heartId);
  const items = [...(team.plasmids ?? []).map((id) => PLASMID_BY_ID[id]), ...(team.vials ?? []).map((id) => VIAL_BY_ID[id])].filter(Boolean);
  if (!items.length) return;
  const dx = world.W / 2 - heart.cx, dy = world.H / 2 - heart.cy, l = Math.hypot(dx, dy) || 1;
  const at = (d, side) => [heart.cx + (dx / l) * d - (dy / l) * side, heart.cy + (dy / l) * d + (dx / l) * side];
  let n = 0;
  for (const item of items) for (const [kind, count] of Object.entries(item.organs ?? {})) {
    for (let i = 0; i < count; i++, n++) placeNear(world, teamId, kind, ...at(kind === 'spine' ? 7 : 3, (n % 2 ? -1 : 1) * (kind === 'spine' ? 4 : 8)), { creep: 4 });
  }
  let k = 0;
  for (const item of items) for (const [kind, count] of Object.entries(item.units ?? {})) {
    for (let i = 0; i < count; i++, k++) {
      const [x, y] = at(5.5 + Math.floor(k / 6) * 0.9, ((k % 6) - 2.5) * 0.9);
      const open = world.map.tile[Math.floor(y) * world.W + Math.floor(x)] === 0;
      spawnUnit(world, teamId, kind, open ? x : heart.cx + 3.4, open ? y : heart.cy + 3.4);
    }
  }
}

function fits(world, x, y, size) {
  if (x < 1 || y < 1 || x + size >= world.W - 1 || y + size >= world.H - 1) return false;
  for (let ty = y; ty < y + size; ty++) for (let tx = x; tx < x + size; tx++) {
    const i = ty * world.W + tx;
    if (world.map.tile[i] || world.occ[i] || world.map.ore[i]) return false;
  }
  return true;
}

/** Grow a finished organ on the nearest open ground to a point. */
export function placeNear(world, team, kind, px, py, { creep = 0 } = {}) {
  const size = BUILDINGS[kind].size;
  for (let r = 0; r < 9; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = Math.round(px - size / 2) + dx, y = Math.round(py - size / 2) + dy;
      if (!fits(world, x, y, size)) continue;
      const b = addBuilding(world, team, kind, x, y, { done: true });
      if (creep) paintCreep(world, team, b.cx, b.cy, creep);
      return b;
    }
  }
  return null;
}

function paintCreep(world, team, cx, cy, r) {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(world.H - 1, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(world.W - 1, cx + r); x++) {
      const i = y * world.W + x;
      if (world.map.tile[i] || world.creep[i] || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) continue;
      world.creep[i] = team + 1;
      world.creepAmt[i] = 1;
    }
  }
}

function spawnGroup(world, group, at, order) {
  const out = [];
  let i = 0;
  for (const [kind, n] of Object.entries(group)) {
    for (let k = 0; k < n; k++, i++) {
      const a = i * 2.4, r = 0.75 * Math.sqrt(i);
      let x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r;
      if (world.map.tile[Math.floor(y) * world.W + Math.floor(x)]) ({ x, y } = at);
      const u = spawnUnit(world, RIVAL, kind, x, y);
      if (order) u.order = { t: 'amove', x: order.x, y: order.y, gx: order.x, gy: order.y };
      out.push(u);
    }
  }
  return out;
}

/** Opening organs, army and stores granted by the rival's affixes. */
export function applyAffixes(world) {
  const at = frame(world), team = world.teams[RIVAL];
  for (const id of team.affixes ?? []) {
    const def = AFFIX_BY_ID[id];
    if (!def) continue;
    for (const [k, v] of Object.entries(def.start)) team.pool[RI[k]] += v;
    for (const [kind, n] of Object.entries(def.organs)) {
      for (let i = 0; i < n; i++) {
        const side = (i - (n - 1) / 2) * (kind === 'polyp' ? 14 : 5);
        const p = at(kind === 'polyp' ? 11 : 8, side);
        placeNear(world, RIVAL, kind, p.x, p.y, { creep: kind === 'polyp' ? 6 : 2 });
      }
    }
    if (Object.keys(def.units).length) spawnGroup(world, def.units, at(7));
  }
}

/** Give the rival `n` evolutions the player carries. Powers are left out: it has no hands for them. */
function reflect(world, n) {
  const mine = world.teams[RIVAL], pool = [...new Set(world.teams[0].boons)].filter((id) => {
    const b = BOON_BY_ID[id];
    return b && !b.power && mine.boons.filter((x) => x === id).length < b.max;
  });
  const got = [];
  while (got.length < n && pool.length) {
    const [id] = pool.splice(Math.floor(world.rng() * pool.length), 1);
    if (applyBoon(world, RIVAL, id) !== false) got.push(id);
  }
  return got;
}

export function initBoss(world, faceId = 'maw') {
  const face = FACES[faceId] ? faceId : 'maw', def = FACES[face];
  const heart = world.buildings.get(world.teams[RIVAL].heartId);
  heart.hpMul = def.heart;
  heart.maxHp *= def.heart;
  heart.hp = heart.maxHp;
  const at = frame(world);
  for (const [d, side] of [[10, 0], [7, 9], [7, -9]]) {
    const p = at(d, side);
    placeNear(world, RIVAL, 'polyp', p.x, p.y, { creep: 7 });
  }
  for (const [kind, d, side] of [['spine', 9, 4], ['spine', 9, -4], ['mortar', 6, 2]]) {
    const p = at(d, side);
    placeNear(world, RIVAL, kind, p.x, p.y, { creep: 2 });
  }
  spawnGroup(world, { ravager: 2, skitter: 6, quill: 4 }, at(6.5, -3));
  world.boss = { face, marks: def.marks, sealed: false, phase: 0, quakeAt: 0, tendrilAt: 0, pending: null, tendrils: [] };
  const b = world.boss;
  if (face === 'mirror') { reflect(world, MIRROR.copies); b.known = new Map(); b.dead = []; b.riseAt = MIRROR.from; }
  if (face === 'hearts') {
    b.beatAt = HEARTS.from;
    for (const [d, side] of HEARTS.spots) {
      const p = at(d, side), o = placeNear(world, RIVAL, 'lesser', p.x, p.y, { creep: 7 });
      if (!o) continue;
      for (let i = 0; i < HEARTS.guard.spine; i++) placeNear(world, RIVAL, 'spine', o.cx + (i ? 3 : -3), o.cy + (i ? -2 : 3), { creep: 2 });
    }
    b.lesser = b.sealed = world.lists.lesser.length;
  }
}

/** How much a body is worth standing over: the Mirror wants the best of them. */
const worth = (kind) => (UNITS[kind].psyche ?? 1) + UNITS[kind].tier * 3;

/** The Mirror: what you lose comes back on the other side, and what you kept is copied. */
function stepMirror(world, heart) {
  const b = world.boss;
  if (world.tick % 10 === 0) {
    const now = new Map();
    for (const u of world.units.values()) if (u.team === 0) now.set(u.id, u.kind);
    for (const [id, kind] of b.known) if (!now.has(id)) b.dead.push(kind);
    b.known = now;
    if (b.dead.length > 12) b.dead.splice(0, b.dead.length - 12);
  }
  if (world.time < b.riseAt || b.quakeAt || !b.dead.length) return;
  b.riseAt = world.time + MIRROR.every;
  const back = b.dead.sort((p, q) => worth(q) - worth(p)).splice(0, MIRROR.rise[Math.min(b.phase, 2)]);
  b.dead.length = 0;
  const at = frame(world), p = at(9), foe = world.map.starts[0];
  spawnGroup(world, Object.fromEntries([...new Set(back)].map((k) => [k, back.filter((x) => x === k).length])), p, { x: foe.x, y: foe.y });
  emit(world, 'boss', { phase: 'rise', pts: [p], n: back.length });
  emit(world, 'alert', { msg: `${back.length} of your dead stand${back.length === 1 ? 's' : ''} up on the other side`, team: 0, x: p.x, y: p.y });
}

/** The Many-Hearted: each Lesser Heart sends out its own, and the great one stays shut until the last is gone. */
function stepHearts(world, heart) {
  const b = world.boss, left = world.lists.lesser;
  if (left.length < b.sealed) {
    b.sealed = left.length;
    const [boon] = rollBoons(world.rng, world.teams[RIVAL], 1, (x) => x.rarity !== 'common' && !x.power);
    if (boon) applyBoon(world, RIVAL, boon);
    const foe = world.map.starts[0];
    spawnGroup(world, b.sealed ? HEARTS.wave : BOSS.waves[0], frame(world)(6), { x: foe.x, y: foe.y });
    emit(world, 'boss', { phase: 'seal', left: b.sealed, boon, hx: heart.cx, hy: heart.cy, r: 6, warn: 2 });
    emit(world, 'alert', { msg: b.sealed ? `A Lesser Heart is torn out. ${b.sealed} still beat${b.sealed === 1 ? 's' : ''}` : FACES.hearts.roar, team: 0, x: heart.cx, y: heart.cy });
  }
  if (!b.sealed || world.time < b.beatAt) return;
  b.beatAt = world.time + HEARTS.every;
  const foe = world.map.starts[0];
  for (const o of left) spawnGroup(world, HEARTS.brood, { x: o.cx, y: o.cy + 2.6 }, { x: foe.x, y: foe.y });
  emit(world, 'boss', { phase: 'beat', pts: left.map((o) => ({ x: o.cx, y: o.cy })) });
}

function roar(world, heart) {
  const b = world.boss, team = world.teams[RIVAL];
  b.phase++;
  const [boon] = b.face === 'mirror' ? reflect(world, 1) : rollBoons(world.rng, team, 1, (x) => x.rarity !== 'common' && !x.power);
  if (boon && b.face !== 'mirror') applyBoon(world, RIVAL, boon);
  b.quakeAt = world.time + BOSS.quakeDelay;
  b.tendrilAt = world.time + 14;
  emit(world, 'boss', { phase: 'roar', stage: b.phase, boon, hx: heart.cx, hy: heart.cy, r: BOSS.quakeRadius, warn: BOSS.quakeDelay });
  emit(world, 'alert', { msg: b.face === 'hearts' ? FACES.maw.roar : FACES[b.face].roar, team: 0, x: heart.cx, y: heart.cy });
}

function quake(world, heart) {
  const r = BOSS.quakeRadius, near = (x, y) => Math.hypot(x - heart.cx, y - heart.cy) <= r;
  const src = { team: RIVAL, kind: 'quake' };
  for (const u of [...world.units.values()]) {
    if (u.team === RIVAL || UNITS[u.kind].fly || !near(u.x, u.y)) continue;
    u.stunT = BOSS.quakeStun;
    damageUnit(world, u, BOSS.quakeUnit, src);
  }
  for (const o of [...world.buildings.values()]) {
    if (o.team !== RIVAL && o.kind !== 'heart' && near(o.cx, o.cy)) damageBuilding(world, o, BOSS.quakeOrgan, src);
  }
  const at = frame(world);
  const foe = world.map.starts[0];
  const stage = world.boss.phase, best = {};
  if (world.boss.face === 'mirror') {
    const mine = [...world.units.values()].filter((u) => u.team === 0).sort((p, q) => worth(q.kind) - worth(p.kind)).slice(0, MIRROR.bodies[stage - 1]);
    for (const u of mine) best[u.kind] = (best[u.kind] ?? 0) + 1;
  }
  const units = spawnGroup(world, Object.keys(best).length ? best : BOSS.waves[stage - 1], at(5), { x: foe.x, y: foe.y });
  emit(world, 'boss', { phase: 'quake', stage: world.boss.phase, hx: heart.cx, hy: heart.cy, r, spawned: units.length });
}

/** The player's body or organ pushed closest to the boss Heart. */
function frontLine(world, heart) {
  let best = null, bd = 55;
  const look = (x, y) => {
    const d = Math.hypot(x - heart.cx, y - heart.cy);
    if (d < bd) { bd = d; best = { x, y }; }
  };
  for (const u of world.units.values()) if (u.team === 0) look(u.x, u.y);
  for (const o of world.buildings.values()) if (o.team === 0 && o.kind !== 'heart' && BUILDINGS[o.kind].cat !== 'logistics') look(o.cx, o.cy);
  return best;
}

function stepTendrils(world, heart) {
  const b = world.boss, now = world.time;
  for (const q of b.tendrils) {
    const o = world.buildings.get(q.id);
    if (o && now >= q.until) removeBuilding(world, o);
    if (!o || now >= q.until) { q.gone = true; emit(world, 'boss', { phase: 'tendril-end', id: q.id, hx: q.x, hy: q.y }); }
  }
  b.tendrils = b.tendrils.filter((q) => !q.gone);
  if (b.pending && now >= b.pending.at) {
    const pts = [];
    for (const p of b.pending.pts) {
      const o = placeNear(world, RIVAL, 'spine', p.x, p.y);
      if (!o) continue;
      o.hpMul = 220 / o.maxHp; // survives the rescale when a roar grants an evolution
      o.hp = o.maxHp = 220;
      o.tendril = true;
      b.tendrils.push({ id: o.id, x: o.cx, y: o.cy, until: now + BOSS.tendrilLife });
      pts.push({ x: o.cx, y: o.cy, id: o.id });
    }
    b.pending = null;
    emit(world, 'boss', { phase: 'tendril', pts });
  }
  if (b.phase < 1 || b.pending || now < b.tendrilAt) return;
  const front = frontLine(world, heart);
  const i = Math.min(b.phase, 2) - 1;
  b.tendrilAt = now + BOSS.tendrilEvery[i];
  if (!front) return;
  const base = Math.atan2(heart.cy - front.y, heart.cx - front.x);
  const pts = Array.from({ length: BOSS.tendrilCount[i] }, (_, k) => {
    const a = base + (k - (BOSS.tendrilCount[i] - 1) / 2) * 1.1 + (world.rng() - 0.5) * 0.3;
    return { x: front.x + Math.cos(a) * 5, y: front.y + Math.sin(a) * 5 };
  });
  b.pending = { at: now + BOSS.tendrilWarn, pts };
  emit(world, 'boss', { phase: 'tendril-warn', pts, warn: BOSS.tendrilWarn });
  emit(world, 'alert', { msg: 'Heartsblood stirs beneath your front line', team: 0, x: front.x, y: front.y });
}

export function stepBoss(world, dt) {
  for (const id of [0, 1]) {
    if (!has(world.teams[id], 'venomground')) continue;
    for (const u of [...world.units.values()]) {
      if (u.team === 1 - id && !UNITS[u.kind].fly && world.creep[Math.floor(u.y) * world.W + Math.floor(u.x)] === id + 1) {
        damageUnit(world, u, VENOM_GROUND_DPS * dt, { team: id, kind: 'venomground' }, { pierceArmor: true });
      }
    }
  }
  const b = world.boss;
  if (!b) return;
  const heart = world.buildings.get(world.teams[RIVAL].heartId);
  if (!heart) return;
  const next = b.sealed ? undefined : b.marks[b.phase];
  if (next !== undefined && !b.quakeAt && heart.hp < heart.maxHp * next) roar(world, heart);
  if (b.quakeAt && world.time >= b.quakeAt) { b.quakeAt = 0; quake(world, heart); }
  if (b.face === 'mirror') stepMirror(world, heart);
  else if (b.face === 'hearts') stepHearts(world, heart);
  if (b.face !== 'mirror') stepTendrils(world, heart);
}
