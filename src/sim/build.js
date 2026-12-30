// Organs: placement rules, growth, demolition and death.
import { BUILDINGS } from '../config/buildings.js';
import { RES, RI } from '../config/resources.js';
import { UNITS, strainAllows } from '../config/units.js';
import { DX, DY, emit, buildingAt } from './util.js';
import { mul, has } from './mods.js';
import { spawnUnit } from './units.js';

const REFUND = 0.6;
const quarter = (rot) => ((Math.round(rot) % 4) + 4) % 4 || 0; // NaN and garbage become east
const idList = (ids) => (Array.isArray(ids) || ids instanceof Set ? ids : []);

export const isLogistics = (kind) => BUILDINGS[kind]?.cat === 'logistics';
/** Logistics organs that carry items (the siphon only emits). */
export const isAcceptorKind = (kind) => {
  const c = BUILDINGS[kind].cat;
  return c === 'core' || c === 'refine' || c === 'hatch' || (c === 'logistics' && kind !== 'siphon');
};

export function costOf(world, teamId, kind) {
  if (world.teams[teamId].free?.[kind] > 0) return {};
  const m = mul(world.teams[teamId], 'build.cost');
  const out = {};
  for (const [r, n] of Object.entries(BUILDINGS[kind].cost)) out[r] = Math.ceil(n * m - 1e-9);
  return out;
}
export function canAfford(team, cost) {
  for (const r in cost) if (team.pool[RI[r]] < cost[r]) return false;
  return true;
}
function pay(team, cost) { for (const r in cost) team.pool[RI[r]] -= cost[r]; }
function refund(team, paid, frac) {
  for (const r in paid ?? {}) team.pool[RI[r]] += Math.floor(paid[r] * frac);
}

/** The friendly organ this placement would replace (or cross), if any. */
function replaceTarget(world, teamId, kind, x, y, rot) {
  if (!isLogistics(kind) || kind === 'ventricle') return null;
  const b = buildingAt(world, x, y);
  if (!b || b.team !== teamId || !isLogistics(b.kind) || b.kind === 'ventricle') return null;
  if (kind === 'vein' && b.kind === 'vein') {
    return { b, kind: b.rot % 2 !== rot % 2 ? 'crossvein' : 'reaim' };
  }
  if (kind === 'vein' && b.kind === 'crossvein') return null;
  return b.kind !== kind ? { b, kind } : null;
}

export function canPlace(world, teamId, kind, x, y, rot = 0, opts = {}) {
  const def = Object.hasOwn(BUILDINGS, kind) ? BUILDINGS[kind] : null;
  const no = (reason) => ({ ok: false, reason });
  if (!def || kind === 'heart' || def.wild) return no('Cannot be grown');
  const s = def.size;
  if (!(Number.isInteger(x) && Number.isInteger(y)) || x < 0 || y < 0 || x + s > world.W || y + s > world.H) return no('Out of bounds');
  const rep = replaceTarget(world, teamId, kind, x, y, rot);
  const mine = teamId + 1;
  let ore = 0;
  for (let ty = y; ty < y + s; ty++) {
    for (let tx = x; tx < x + s; tx++) {
      const i = ty * world.W + tx;
      if (world.map.tile[i] !== 0) return no('Blocked ground');
      if (world.occ[i] && !rep) return no('Occupied');
      if (world.creep[i] && world.creep[i] !== mine) return no('Enemy creep');
      if (def.needsCreep && kind !== 'polyp' && world.creep[i] !== mine) return no('Needs creep');
      if (def.ores && def.ores.includes(world.map.ore[i])) ore++;
    }
  }
  if (kind === 'polyp' && !creepWithin(world, teamId, x, y, def.creepReach ?? 3)) return no('Too far from your creep');
  if (def.ores && !ore) return no('Needs an ore deposit');
  if (kind === 'siphon') {
    const heart = world.buildings.get(world.teams[teamId].heartId);
    const port = heart && (touches(heart, x, y) || world.lists.ventricle.some((v) => v.team === teamId && touches(v, x, y)));
    if (!port) return no('Must touch your Heart or a Ventricle');
  }
  if (kind === 'ventricle') {
    const heart = world.buildings.get(world.teams[teamId].heartId);
    if (!heart || Math.hypot(x + s / 2 - heart.cx, y + s / 2 - heart.cy) > def.heartRange) return no('Too far from your Heart');
    if (world.lists.ventricle.filter((v) => v.team === teamId).length >= def.max) return no('No more Ventricles can grow');
  }
  const real = rep ? rep.kind : kind;
  if (!opts.free && real !== 'reaim' && !canAfford(world.teams[teamId], costOf(world, teamId, real))) return no('Not enough matter');
  return { ok: true, reason: null };
}

function touches(b, x, y) {
  const inX = x >= b.x && x < b.x + b.size, inY = y >= b.y && y < b.y + b.size;
  return (inX && (y === b.y - 1 || y === b.y + b.size)) || (inY && (x === b.x - 1 || x === b.x + b.size));
}

function creepWithin(world, teamId, x, y, r) {
  for (let ty = Math.max(0, y - r); ty <= Math.min(world.H - 1, y + r); ty++) {
    for (let tx = Math.max(0, x - r); tx <= Math.min(world.W - 1, x + r); tx++) {
      if (world.creep[ty * world.W + tx] === teamId + 1) return true;
    }
  }
  return false;
}

/** Put an organ into the world without any rule checks. */
export function addBuilding(world, teamId, kind, x, y, { rot = 0, done = false, res = null, paid = null } = {}) {
  const def = BUILDINGS[kind];
  const maxHp = def.hp * mul(world.teams[teamId], 'build.hp') * mul(world.teams[teamId], kind + '.organhp');
  const b = {
    id: world.nextId++, team: teamId, kind, x, y, size: def.size, cx: x + def.size / 2, cy: y + def.size / 2,
    rot, hp: done ? maxHp : maxHp * 0.1, maxHp, progress: done ? 1 : 0, res, link: null, linkFrom: null,
    make: def.makes ? def.makes[0] : null, craft: 0, crafting: false, crafts: 0, inv: new Float32Array(RES.length),
    items: [], cd: 0, targetId: null, rally: null, working: false, stall: null, dead: false,
    paid, recv: new Float64Array(RES.length), rr: 0, lastFrom: -1, waitFrom: -1, waitTick: -9,
  };
  world.buildings.set(b.id, b);
  world.lists[kind].push(b);
  for (let ty = y; ty < y + def.size; ty++) {
    for (let tx = x; tx < x + def.size; tx++) world.occ[ty * world.W + tx] = b.id;
  }
  world.topo++;
  return b;
}

/** Take an organ out of the world (no events, no refunds). */
export function removeBuilding(world, b) {
  b.dead = true;
  world.buildings.delete(b.id);
  const list = world.lists[b.kind];
  const i = list.indexOf(b);
  if (i >= 0) list.splice(i, 1);
  for (let ty = b.y; ty < b.y + b.size; ty++) {
    for (let tx = b.x; tx < b.x + b.size; tx++) {
      const k = ty * world.W + tx;
      if (world.occ[k] === b.id) world.occ[k] = 0;
    }
  }
  const to = b.link && world.buildings.get(b.link);
  if (to) to.linkFrom = null;
  const from = b.linkFrom && world.buildings.get(b.linkFrom);
  if (from) from.link = null;
  world.topo++;
}

/** Validate, charge and place. Returns the organ, or null (with a reject event). */
export function place(world, teamId, kind, x, y, rot = 0, res = null, { quiet = false } = {}) {
  rot = quarter(rot);
  if (!RES.includes(res)) res = null;
  const check = canPlace(world, teamId, kind, x, y, rot);
  if (!check.ok) {
    if (!quiet) emit(world, 'reject', { reason: check.reason, team: teamId, x, y });
    return null;
  }
  const team = world.teams[teamId];
  const rep = replaceTarget(world, teamId, kind, x, y, rot);
  let real = kind;
  if (rep) {
    if (rep.kind === 'reaim') { aim(world, rep.b, rot); return rep.b; }
    real = rep.kind;
  }
  const cost = costOf(world, teamId, real);
  pay(team, cost);
  if (team.free?.[real] > 0) team.free[real]--;
  let carried = null;
  if (rep) {
    if (rep.b.kind === 'vein') carried = rep.b.items;
    refund(team, rep.b.paid, REFUND);
    removeBuilding(world, rep.b);
  }
  const b = addBuilding(world, teamId, real, x, y, { rot, res, paid: cost });
  if (carried) b.items = carried;
  if (real === 'tendon') linkTendon(world, b);
  emit(world, 'place', { id: b.id, kind: real, team: teamId, x: b.cx, y: b.cy });
  return b;
}

export function aim(world, b, rot) {
  if (b.rot === rot) return;
  b.rot = rot;
  world.topo++;
}

function linkTendon(world, b) {
  const reach = BUILDINGS.tendon.reach ?? 4;
  const at = (d) => {
    const o = buildingAt(world, b.x + DX[b.rot] * d, b.y + DY[b.rot] * d);
    return o && o.kind === 'tendon' && o.team === b.team && o.rot === b.rot && !o.link && !o.linkFrom ? o : null;
  };
  for (let d = 1; d <= reach; d++) {
    const behind = at(-d);
    if (behind) { behind.link = b.id; b.linkFrom = behind.id; return; }
  }
  for (let d = 1; d <= reach; d++) {
    const ahead = at(d);
    if (ahead) { b.link = ahead.id; ahead.linkFrom = b.id; return; }
  }
}

/** Direction from tile a to 4-neighbour b. */
const dirTo = (ax, ay, bx, by) => (bx > ax ? 0 : by > ay ? 1 : bx < ax ? 2 : 3);

/** Expand a dragged cell list into a 4-connected path. */
function connect(cells) {
  const out = [];
  for (const [x, y] of cells) {
    const last = out[out.length - 1];
    if (!last) { out.push([x, y]); continue; }
    let [px, py] = last;
    while (px !== x) { px += Math.sign(x - px); out.push([px, py]); }
    while (py !== y) { py += Math.sign(y - py); out.push([px, py]); }
  }
  return out;
}

/** Direction the last cell of a path should face. */
function endDir(world, teamId, x, y, dir, prev) {
  const look = (d) => {
    const o = buildingAt(world, x + DX[d], y + DY[d]);
    if (!o || o.team !== teamId || !isAcceptorKind(o.kind)) return null;
    if (prev && x + DX[d] === prev[0] && y + DY[d] === prev[1]) return null;
    // a vein pointing straight back at us would refuse
    if (o.kind === 'vein' && o.rot === (d + 2) % 4) return null;
    return o;
  };
  if (look(dir)) return dir;
  const sides = [0, 1, 2, 3].filter((d) => look(d));
  const consumer = sides.find((d) => !isLogistics(look(d).kind));
  return consumer ?? sides[0] ?? dir;
}

/** Lay a line of tiles. `exact`: a drawn line, so the end keeps the direction it was drawn in. */
export function veinPath(world, teamId, rawCells, exact = false) {
  if (!Array.isArray(rawCells)) return 0;
  // connect() walks tile by tile: a fractional, NaN or far-off cell would never be reached
  const valid = rawCells.filter((c) => Number.isInteger(c?.[0]) && Number.isInteger(c[1]) && c[0] >= 0 && c[1] >= 0 && c[0] < world.W && c[1] < world.H);
  if (!valid.length) return 0;
  const cells = connect(valid);
  let placed = 0;
  for (let i = 0; i < cells.length; i++) {
    const [x, y] = cells[i];
    const prev = cells[i - 1], next = cells[i + 1];
    const inDir = prev ? dirTo(prev[0], prev[1], x, y) : null;
    let dir = next ? dirTo(x, y, next[0], next[1]) : inDir ?? 0;
    const old = buildingAt(world, x, y);
    if (old) {
      if (old.team !== teamId || old.kind !== 'vein') continue;
      if (!next) continue; // ending on a vein: merge into it as it is
      const crossing = old.rot % 2 !== dir % 2 && prev && inDir === dir;
      if (crossing) { if (place(world, teamId, 'vein', x, y, dir, null, { quiet: true })) placed++; }
      else aim(world, old, dir);
      continue;
    }
    if (!next && !exact) dir = endDir(world, teamId, x, y, dir, prev);
    const check = canPlace(world, teamId, 'vein', x, y, dir);
    if (!check.ok) {
      if (check.reason === 'Not enough matter') {
        emit(world, 'reject', { reason: check.reason, team: teamId, x, y });
        break;
      }
      continue;
    }
    if (place(world, teamId, 'vein', x, y, dir)) placed++;
  }
  return placed;
}

const owned = (world, teamId, id) => {
  const b = world.buildings.get(id);
  return b && b.team === teamId ? b : null;
};

/** Turn a friendly vein, valve or tendon to face another way. */
export function reaim(world, teamId, id, rot) {
  const b = owned(world, teamId, id);
  if (b && (b.kind === 'vein' || b.kind === 'valve')) aim(world, b, quarter(rot));
}

export function demolish(world, teamId, ids) {
  for (const id of idList(ids)) {
    const b = owned(world, teamId, id);
    if (!b || BUILDINGS[b.kind].cat === 'core') continue;
    refund(world.teams[teamId], b.paid, REFUND);
    removeBuilding(world, b);
    emit(world, 'demolished', { id: b.id, kind: b.kind, team: teamId, x: b.cx, y: b.cy });
  }
}

export function setRally(world, teamId, ids, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  for (const id of idList(ids)) {
    const b = owned(world, teamId, id);
    if (b) b.rally = { x, y };
  }
}

export function setMake(world, teamId, id, unit) {
  const b = owned(world, teamId, id);
  if (!b || !BUILDINGS[b.kind].makes) return;
  if (unit != null && !(BUILDINGS[b.kind].makes.includes(unit) && strainAllows(world.teams[teamId].strain, unit))) return;
  if (b.make === unit) return;
  // matter already taken for a half-grown body goes back to the store
  if (b.crafting && b.make) {
    for (const [r, n] of Object.entries(UNITS[b.make].cost)) world.teams[teamId].pool[RI[r]] += n;
  }
  b.make = unit;
  b.craft = 0;
  b.crafting = false;
  b.working = false;
  // keep what the new recipe can use; return the rest to the pool
  const cost = unit ? UNITS[unit].cost : {};
  const team = world.teams[teamId];
  for (let r = 0; r < RES.length; r++) {
    const keep = Math.min(b.inv[r], (cost[RES[r]] ?? 0) * 3);
    team.pool[r] += b.inv[r] - keep;
    b.inv[r] = keep;
  }
}

export function setConfig(world, teamId, id, res) {
  const b = owned(world, teamId, id);
  if (b && (res == null || RES.includes(res))) b.res = res ?? null;
}

/** Growth of unfinished organs. */
export function stepGrowth(world, dt) {
  const growing = world.growing ??= { topo: -1, list: [] };
  if (growing.topo !== world.topo) {
    growing.topo = world.topo;
    growing.list = [];
    for (const b of world.buildings.values()) if (b.progress < 1) growing.list.push(b);
  }
  let finished = false;
  for (const b of growing.list) {
    if (b.dead || b.progress >= 1) continue;
    const time = BUILDINGS[b.kind].time * mul(world.teams[b.team], 'build.time');
    const d = Math.min(1 - b.progress, time > 0 ? dt / time : 1);
    b.progress += d;
    b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * d);
    if (b.progress >= 1 - 1e-9) {
      b.progress = 1;
      finished = true;
      if (BUILDINGS[b.kind].cat !== 'logistics' && has(world.teams[b.team], 'budding')) for (const o of [-0.5, 0.5]) spawnUnit(world, b.team, 'skitter', b.cx + o * b.size, b.cy + b.size * 0.7);
      emit(world, 'grown', { id: b.id, kind: b.kind, team: b.team, x: b.cx, y: b.cy });
    }
  }
  if (finished) world.topo++;
  if (world.tick % 20 === 0 && world.teams.some((t) => has(t, 'reef'))) {
    for (const b of world.buildings.values()) if (b.kind !== 'heart' && b.progress >= 1 && b.hp < b.maxHp && has(world.teams[b.team], 'reef')) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.012);
  }
}

/** Claim the ruin outright: deep in enemy ground there is no neighbouring creep to spread from. */
function seedCreep(world, team, b) {
  world.creepSeeds.push({ team, x: b.cx, y: b.cy, r: b.size + 2 });
  for (let ty = b.y; ty < b.y + b.size; ty++) {
    for (let tx = b.x; tx < b.x + b.size; tx++) {
      const i = ty * world.W + tx;
      if (world.map.tile[i] !== 0) continue;
      world.creep[i] = team + 1;
      world.creepAmt[i] = 1;
    }
  }
}

/** An organ has been destroyed. Called by combat. */
export function killBuilding(world, b, killerTeam = -1) {
  if (!b || b.dead) return;
  const team = world.teams[b.team];
  if (b.kind === 'heart' && has(team, 'phoenixheart') && !team.phoenixUsed) {
    team.phoenixUsed = true;
    b.hp = b.maxHp * 0.4;
    emit(world, 'alert', { msg: 'The Heart is reborn', team: b.team, x: b.cx, y: b.cy });
    return;
  }
  removeBuilding(world, b);
  emit(world, 'destroyed', { id: b.id, kind: b.kind, size: b.size, team: b.team, x: b.cx, y: b.cy });
  team.stats.organsLost++;
  const killer = killerTeam !== b.team && (killerTeam === 0 || killerTeam === 1) ? world.teams[killerTeam] : null;
  if (killer) {
    killer.stats.organsKilled++;
    if (has(killer, 'scavenger')) refund(killer, BUILDINGS[b.kind].cost, 0.5);
    if (has(killer, 'overgrowth')) seedCreep(world, killerTeam, b);
  }
  if (b.kind === 'heart') world.endGame(1 - b.team);
}
