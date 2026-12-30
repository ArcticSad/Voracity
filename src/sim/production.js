// Extractors, refiners, hatcheries, Heart income and psyche.
import { BUILDINGS } from '../config/buildings.js';
import { RES, RI } from '../config/resources.js';
import { UNITS } from '../config/units.js';
import { emit } from './util.js';
import { QUICKENING } from './world.js';
import { mul, add, has, FIRST } from './mods.js';
import { spawnUnit, handleUnitCommand, queryUnits } from './units.js';
import { offload, refreshTopology, BUFFER } from './logistics.js';

const EXTRACT_BUFFER = 8;
const OUTPUT_BUFFER = 5;
export const PSYCHE_MAX = 160;

export function initProduction(world) {
  world.used = [0, 0, 0];
}

/** Recount psyche: living units, plus what hatcheries have already reserved. */
export function stepPsyche(world) {
  const used = [0, 0, 0];
  for (const u of world.units.values()) used[u.team] += UNITS[u.kind]?.psyche ?? 0;
  const cap = [30, 30, 0];
  for (const b of world.lists.synapse) if (b.progress >= 1) cap[b.team] += BUILDINGS.synapse.psyche;
  for (const team of world.teams) {
    team.psyche = used[team.id];
    team.psycheCap = team.id < 2 ? Math.min(PSYCHE_MAX, Math.round(cap[team.id] + add(team, 'psyche.cap'))) : 0;
  }
  for (const kind of ['broodpit', 'warden', 'crucible']) {
    for (const b of world.lists[kind]) if (b.crafting && b.make) used[b.team] += UNITS[b.make].psyche;
  }
  world.used = used;
}

/** Majority ore under an extractor: {r, n}. */
export function oreUnder(world, b) {
  const counts = new Map();
  for (let y = b.y; y < b.y + b.size; y++) {
    for (let x = b.x; x < b.x + b.size; x++) {
      const o = world.map.ore[y * world.W + x];
      if (BUILDINGS[b.kind].ores.includes(o)) counts.set(o, (counts.get(o) ?? 0) + 1);
    }
  }
  let r = -1, n = 0;
  for (const [o, c] of counts) if (c > n) { n = c; r = o - 1; }
  return { r, n };
}

/** One cycle of yield, honouring the every-4th-craft-doubles boon. */
function yieldFor(world, b, amount) {
  b.crafts++;
  return has(world.teams[b.team], 'symbiosis') && b.crafts % 4 === 0 ? amount * 2 : amount;
}

function stepExtractor(world, b, dt) {
  if (b.progress < 1) { b.working = false; return; }
  b.oreInfo ??= oreUnder(world, b);
  const { r, n } = b.oreInfo;
  if (r < 0) return;
  b.working = b.inv[r] < EXTRACT_BUFFER;
  b.stall = b.working ? null : 'blocked';
  if (b.working) {
    b.craft += BUILDINGS[b.kind].rate * (r === RI.biomass ? 1.2 : 1) * n * mul(world.teams[b.team], 'extract.rate') * mul(world.teams[b.team], 'extract.' + RES[r]) * dt;
    while (b.craft >= 1 - 1e-9) {
      b.craft -= 1;
      const got = yieldFor(world, b, 1);
      b.inv[r] += got;
      world.teams[b.team].stats.extracted = (world.teams[b.team].stats.extracted ?? 0) + got;
    }
  }
  if (b.inv[r] >= 1) b.inv[r] -= offload(world, b, r, b.inv[r], dt);
}

function stepRefiner(world, b, dt) {
  if (b.progress < 1) { b.working = false; return; }
  const { recipe } = BUILDINGS[b.kind];
  const team = world.teams[b.team];
  let blocked = false;
  if (!b.crafting) {
    for (const o in recipe.out) if (b.inv[RI[o]] >= OUTPUT_BUFFER) blocked = true;
    let fed = true;
    for (const i in recipe.in) if (b.inv[RI[i]] < recipe.in[i]) fed = false;
    b.stall = blocked ? 'blocked' : fed ? null : 'inputs';
    if (fed && !blocked) {
      for (const i in recipe.in) b.inv[RI[i]] -= recipe.in[i];
      b.crafting = true;
    }
  }
  b.working = b.crafting;
  if (b.crafting) {
    b.craft += (dt / recipe.time) * mul(team, 'refine.rate') * mul(team, 'refine.' + b.kind);
    if (b.craft >= 1 - 1e-9) {
      // keep the overshoot only if another cycle can start at once
      let again = true;
      for (const i in recipe.in) if (b.inv[RI[i]] < recipe.in[i]) again = false;
      b.craft = again ? Math.max(0, b.craft - 1) : 0;
      b.crafting = false;
      const bonus = yieldFor(world, b, 1);
      for (const o in recipe.out) {
        const n = recipe.out[o] * bonus;
        b.inv[RI[o]] += n;
        team.stats.produced[RI[o]] += n;
      }
      emit(world, 'craft', { id: b.id, kind: b.kind, team: b.team, x: b.cx, y: b.cy });
    }
  }
  for (const o in recipe.out) {
    const r = RI[o];
    if (b.inv[r] >= 1) b.inv[r] -= offload(world, b, r, b.inv[r], dt);
  }
}

/** Open tile on the rim of b closest to (tx, ty). */
function exitTile(world, b, tx, ty) {
  let best = null, bd = Infinity;
  for (let y = b.y - 1; y <= b.y + b.size; y++) {
    for (let x = b.x - 1; x <= b.x + b.size; x++) {
      const rim = x === b.x - 1 || x === b.x + b.size || y === b.y - 1 || y === b.y + b.size;
      if (!rim || x < 0 || y < 0 || x >= world.W || y >= world.H) continue;
      const i = y * world.W + x;
      if (world.map.tile[i] !== 0) continue;
      const id = world.occ[i];
      // veins and other logistics are flat enough to walk over
      const o = id && world.buildings.get(id);
      if (o && (BUILDINGS[o.kind].cat !== 'logistics' || o.kind === 'ventricle')) continue;
      const d = (x + 0.5 - tx) ** 2 + (y + 0.5 - ty) ** 2 + (id ? 0.5 : 0);
      if (d < bd) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; }
    }
  }
  return best;
}

function hatch(world, b) {
  const team = world.teams[b.team];
  const enemy = world.buildings.get(world.teams[1 - b.team].heartId);
  const goal = b.rally ?? (enemy ? { x: enemy.cx, y: enemy.cy } : { x: world.W / 2, y: world.H / 2 });
  const spot = exitTile(world, b, goal.x, goal.y);
  if (!spot) return false;
  const kind = b.make;
  const spawn = () => {
    const u = spawnUnit(world, b.team, kind, spot.x, spot.y);
    if (!u) return;
    if (b.rally) handleUnitCommand(world, b.team, { t: 'amove', units: [u.id], x: b.rally.x, y: b.rally.y });
    if (has(team, 'firstborn') && !(team.firsts ??= {})[kind]) { team.firsts[kind] = u.first = true; u.maxHp *= FIRST; u.hp = u.maxHp; }
    team.stats.hatched++;
    if (UNITS[kind].tier === 3) team.stats.hatchedT3++;
    emit(world, 'hatch', { id: u.id, kind, from: b.id, team: b.team, x: spot.x, y: spot.y });
  };
  spawn();
  if (kind === 'skitter' && has(team, 'twinbirth') && world.rng() < 0.3) spawn();
  if (UNITS[kind].tier < 3 && has(team, 'perfectcopy') && world.rng() < 0.12) spawn();
  if (UNITS[kind].tier === 3 && has(team, 'genesis')) {
    for (const u of world.units.values()) if (u.team === b.team) { u.hp = u.maxHp; u.rageT = 12; }
    emit(world, 'power', { id: 'graft', x: b.cx, y: b.cy, r: 6, team: b.team });
  }
  return true;
}

function stepHatchery(world, b, dt) {
  if (b.progress < 1 || !b.make) { b.working = false; b.stall = null; return; }
  const def = UNITS[b.make];
  const team = world.teams[b.team];
  if (!b.crafting) {
    b.working = false;
    for (const r in def.cost) if (b.inv[RI[r]] < def.cost[r]) { b.stall = 'inputs'; return; }
    if (world.used[b.team] + def.psyche > team.psycheCap) { b.stall = 'psyche'; return; }
    for (const r in def.cost) b.inv[RI[r]] -= def.cost[r];
    world.used[b.team] += def.psyche;
    b.crafting = true;
    b.craft = 0;
  }
  b.working = true;
  b.stall = null;
  const time = def.time * mul(team, 'hatch.time') * mul(team, 'hatch.t' + def.tier) * mul(team, 'hatch.' + b.make) / (world.quickening ? QUICKENING.hatchRate : 1);
  b.craft = Math.min(1, b.craft + (time > 0 ? dt / time : 1));
  if (b.craft < 1 - 1e-9) return;
  if (!hatch(world, b)) { b.working = false; b.stall = 'blocked'; return; }
  b.craft = 0;
  b.crafting = false;
}

/** Weeping Glands knit friendly flesh nearby, pulsing twice a second. */
function stepMenders(world, dt) {
  if (!world.lists.mender.length || world.tick % 10) return;
  const { radius, rate } = BUILDINGS.mender.heal;
  for (const m of world.lists.mender) {
    if (m.progress < 1) continue;
    const amount = rate * mul(world.teams[m.team], 'heal.rate') * dt * 10;
    let healed = false;
    const mend = (e) => {
      if (e.team !== m.team || e.hp >= e.maxHp) return;
      e.hp = Math.min(e.maxHp, e.hp + amount);
      healed = true;
    };
    queryUnits(world, m.cx, m.cy, radius, mend);
    for (const b of world.buildings.values()) {
      if (b.progress >= 1 && (b.cx - m.cx) ** 2 + (b.cy - m.cy) ** 2 <= radius * radius) mend(b);
    }
    m.working = healed;
    if (healed) emit(world, 'heal', { x: m.cx, y: m.cy, team: m.team });
  }
}

export function stepProduction(world, dt) {
  stepMenders(world, dt);
  refreshTopology(world);
  for (const b of world.lists.heart) {
    const pool = world.teams[b.team].pool;
    const def = BUILDINGS.heart;
    if (!world.quickening && b.hp < b.maxHp && world.time - (b.hurtAt ?? -99) >= def.regen.after) b.hp = Math.min(b.maxHp, b.hp + def.regen.rate * mul(world.teams[b.team], 'heart.regen') * dt);
    for (const r in def.income) {
      const rate = r === 'biomass' && world.teams[b.team].psyche < def.desperate.psyche ? def.desperate.biomass : def.income[r];
      const more = r === 'biomass' ? add(world.teams[b.team], 'heart.income') : 0;
      pool[RI[r]] = Math.max(pool[RI[r]], Math.min(def.storage, pool[RI[r]] + (rate + more) * dt));
    }
  }
  for (const kind of ['gnawer', 'proboscis']) for (const b of world.lists[kind]) stepExtractor(world, b, dt);
  for (const kind of ['gizzard', 'cortex', 'bilevat', 'helix']) for (const b of world.lists[kind]) stepRefiner(world, b, dt);
  for (const kind of ['broodpit', 'warden', 'crucible']) for (const b of world.lists[kind]) stepHatchery(world, b, dt);
}
