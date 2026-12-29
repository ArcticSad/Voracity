// Hand-laid veins: items ride logistics organs, spaced SPACING tiles apart.
import { BUILDINGS } from '../config/buildings.js';
import { RES, RI } from '../config/resources.js';
import { UNITS } from '../config/units.js';
import { DX, DY } from './util.js';
import { mul } from './mods.js';

export const SPACING = 0.25;
const ITEMS_PER_SEC = 8;
const EPS = 1e-6;
const DIRS = [0, 1, 2, 3];
/** Craft-input buffer, in crafts (refiners) or units (hatcheries). */
export const BUFFER = 3;

export function initLogistics(world) {
  world.logi = { topo: -1, order: [], producers: new Map() };
}

export const beltStep = (world, team, dt) => ITEMS_PER_SEC * SPACING * mul(world.teams[team], 'vein.speed') * dt;

const at = (world, x, y) => {
  if (x < 0 || y < 0 || x >= world.W || y >= world.H) return null;
  const id = world.occ[y * world.W + x];
  return id ? world.buildings.get(id) : null;
};
const ahead = (world, b, d) => at(world, b.x + DX[d], b.y + DY[d]);

/** Length in tiles of the run an item travels on an organ. */
function lengthOf(world, b) {
  if (b.kind !== 'tendon' || !b.link) return 1;
  const to = world.buildings.get(b.link);
  return to ? Math.abs(to.x - b.x) + Math.abs(to.y - b.y) : 1;
}

/** How much of resource r a consumer can hold. */
export function capacity(b, r) {
  const def = BUILDINGS[b.kind];
  if (def.recipe) return (def.recipe.in[RES[r]] ?? 0) * BUFFER;
  if (def.makes && b.make) return (UNITS[b.make].cost[RES[r]] ?? 0) * BUFFER;
  return 0;
}

/**
 * Offer one item to organ t, travelling in direction dir. `over` is the distance in tiles
 * it may already have covered inside t this tick. Returns true if t took it.
 */
export function offer(world, t, r, dir, over, team) {
  if (!t || t.team !== team) return false;
  const kind = t.kind;
  const cat = BUILDINGS[kind].cat;
  if (cat === 'core' || (kind === 'ventricle' && t.progress >= 1)) {
    const owner = world.teams[team];
    if (owner.pool[r] + 1 > (BUILDINGS.heart.storage ?? 3000)) return false;
    owner.pool[r] += 1;
    owner.stats.delivered[r] += 1;
    return true;
  }
  if (t.progress < 1) return false;
  if (cat === 'refine' || cat === 'hatch') {
    if (t.inv[r] + 1 > capacity(t, r)) return false;
    t.inv[r] += 1;
    if (t.recv) t.recv[r] += 1;
    return true;
  }
  if (cat !== 'logistics' || kind === 'siphon' || kind === 'ventricle') return false;
  if ((kind === 'vein' || kind === 'valve' || kind === 'tendon') && dir === (t.rot + 2) % 4) return false;

  // Merging veins take turns: a refused side gets priority over the last winner.
  const merge = kind === 'vein';
  if (merge && t.waitFrom >= 0 && t.waitFrom !== dir && t.lastFrom === dir && world.tick - t.waitTick <= 1) return false;

  const len = t.kind === 'tendon' ? lengthOf(world, t) : 1;
  const cross = kind === 'crossvein';
  let p = Math.max(0, over) / len;
  for (let i = t.items.length - 1; i >= 0; i--) {
    const it = t.items[i];
    if (cross && it.from !== dir) continue;
    p = Math.min(p, it.p - SPACING / len);
    break;
  }
  if (p < -EPS) {
    if (merge && t.lastFrom !== dir) { t.waitFrom = dir; t.waitTick = world.tick; }
    return false;
  }
  t.items.push({ r, p: Math.max(0, Math.min(1, p)), from: dir, k: world.tick });
  if (merge) {
    t.lastFrom = dir;
    if (t.waitFrom === dir) t.waitFrom = -1;
  }
  return true;
}

/** Directions an item on a router may leave by, in preference tiers. */
function exits(b, item) {
  if (b.kind === 'ganglion') {
    const back = (item.from + 2) % 4;
    return [DIRS.filter((d) => d !== back)];
  }
  // valve: the chosen resource goes straight, the rest turns aside
  if (b.res != null && RES[item.r] === b.res) return [[b.rot]];
  return [[(b.rot + 1) % 4, (b.rot + 3) % 4]];
}

/** Try to move the item off the far end of b. `over` = tiles past the end. */
function leave(world, b, item, over) {
  switch (b.kind) {
    case 'vein': return offer(world, ahead(world, b, b.rot), item.r, b.rot, over, b.team);
    case 'crossvein': return offer(world, ahead(world, b, item.from), item.r, item.from, over, b.team);
    case 'tendon': {
      if (!b.link) return offer(world, ahead(world, b, b.rot), item.r, b.rot, over, b.team);
      const to = world.buildings.get(b.link);
      return offer(world, to, item.r, b.rot, over, b.team);
    }
    default: {
      for (const tier of exits(b, item)) {
        for (let n = 0; n < tier.length; n++) {
          const k = (b.rr + n) % tier.length;
          const d = tier[k];
          if (offer(world, ahead(world, b, d), item.r, d, over, b.team)) {
            b.rr = (k + 1) % tier.length;
            return true;
          }
        }
      }
      return false;
    }
  }
}

/** Furthest p the front item may reach without crowding the next organ's tail. */
function frontLimit(world, b, item, len) {
  let t = null, dir = b.rot;
  if (b.kind === 'vein') t = ahead(world, b, dir);
  else if (b.kind === 'crossvein') { dir = item.from; t = ahead(world, b, dir); }
  else if (b.kind === 'tendon') t = b.link ? world.buildings.get(b.link) : ahead(world, b, dir);
  if (!t || t.team !== b.team || BUILDINGS[t.kind].cat !== 'logistics') return 1;
  if ((t.kind === 'vein' || t.kind === 'valve' || t.kind === 'tendon') && dir === (t.rot + 2) % 4) return 1;
  const cross = t.kind === 'crossvein';
  for (let i = t.items.length - 1; i >= 0; i--) {
    const it = t.items[i];
    if (cross && it.from !== dir) continue;
    const tl = t.kind === 'tendon' ? lengthOf(world, t) : 1;
    return Math.min(1, 1 + (it.p * tl - SPACING) / len);
  }
  return 1;
}

function advance(world, b, dt) {
  const items = b.items;
  if (!items.length) return;
  const len = b.kind === 'tendon' ? lengthOf(world, b) : 1;
  const step = beltStep(world, b.team, dt) / len;
  const gap = SPACING / len;
  const cross = b.kind === 'crossvein';
  const done = b.progress >= 1;
  if (!done) return;
  // items[] is ordered front to back (per lane on a crossvein)
  const lead = cross ? [null, null, null, null] : null;
  let prev = null;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const front = cross ? lead[it.from] : prev;
    if (it.k !== world.tick) {
      let p = it.p + step;
      if (front) {
        p = Math.min(p, front.p - gap);
      } else {
        p = Math.min(p, Math.max(it.p, frontLimit(world, b, it, len) + step));
        if (p >= 1 - EPS && leave(world, b, it, Math.max(0, p - 1) * len)) {
          items.splice(i--, 1);
          continue;
        }
        p = Math.min(p, Math.max(it.p, frontLimit(world, b, it, len)));
      }
      it.p = Math.max(it.p, Math.min(1, p));
      it.k = world.tick;
    }
    if (cross) lead[it.from] = it;
    else prev = it;
  }
}

/** Organs reachable by items leaving b (used to order updates downstream-first). */
function downstream(world, b) {
  const out = [];
  const push = (t) => { if (t && t.team === b.team && BUILDINGS[t.kind].cat === 'logistics') out.push(t); };
  if (b.kind === 'vein') push(ahead(world, b, b.rot));
  else if (b.kind === 'tendon') push(b.link ? world.buildings.get(b.link) : ahead(world, b, b.rot));
  else if (b.kind !== 'siphon' && b.kind !== 'ventricle') {
    for (const d of DIRS) {
      const t = ahead(world, b, d);
      if (t && !(t.kind === 'vein' && t.rot === (d + 2) % 4)) push(t);
    }
  }
  return out;
}

/** Post-order walk so every organ updates after the ones it feeds. Loops are cut. */
function sortBelts(world) {
  const seen = new Set();
  const order = [];
  for (const kind of ['vein', 'crossvein', 'ganglion', 'valve', 'tendon']) {
    for (const root of world.lists[kind]) {
      if (seen.has(root.id)) continue;
      seen.add(root.id);
      const stack = [[root, downstream(world, root), 0]];
      while (stack.length) {
        const top = stack[stack.length - 1];
        if (top[2] < top[1].length) {
          const n = top[1][top[2]++];
          if (!seen.has(n.id)) { seen.add(n.id); stack.push([n, downstream(world, n), 0]); }
        } else {
          order.push(top[0]);
          stack.pop();
        }
      }
    }
  }
  return order;
}

/** Distinct friendly organs on the rim of b, with the outward direction. */
export function neighbours(world, b) {
  const cache = world.logi.producers;
  let list = cache.get(b.id);
  if (list) return list;
  list = [];
  const seen = new Set();
  for (const d of DIRS) {
    for (let k = 0; k < b.size; k++) {
      const x = d === 0 ? b.x + b.size : d === 2 ? b.x - 1 : b.x + k;
      const y = d === 1 ? b.y + b.size : d === 3 ? b.y - 1 : b.y + k;
      const t = at(world, x, y);
      if (!t || t.team !== b.team || seen.has(t.id)) continue;
      const cat = BUILDINGS[t.kind].cat;
      if (cat !== 'logistics' && cat !== 'core' && cat !== 'refine' && cat !== 'hatch') continue;
      seen.add(t.id);
      list.push({ t, d });
    }
  }
  cache.set(b.id, list);
  return list;
}

export function refreshTopology(world) {
  const l = world.logi;
  if (l.topo === world.topo) return;
  l.topo = world.topo;
  l.producers.clear();
  l.order = sortBelts(world);
}

/**
 * Hand at most one item of resource r per neighbour out of producer b, round robin.
 * `budget` limits the total; returns how many left.
 */
export function offload(world, b, r, budget, dt, skip = null) {
  const list = neighbours(world, b);
  const n = list.length;
  if (!n || budget < 1) return 0;
  const over = beltStep(world, b.team, dt);
  let sent = 0;
  const start = b.rr % n;
  for (let i = 0; i < n && sent + 1 <= budget; i++) {
    const k = (start + i) % n;
    const { t, d } = list[k];
    if (skip && skip(t)) continue;
    if (offer(world, t, r, d, over, b.team)) { sent++; b.rr = (k + 1) % n; }
  }
  return sent;
}

function stepSiphon(world, b, dt) {
  b.working = false;
  if (b.progress < 1 || b.res == null) return;
  const r = RI[b.res];
  if (r === undefined) return;
  // a Ventricle may die, or still be growing, with the siphon beside it
  const port = ({ t }) => t.kind === 'heart' || (t.kind === 'ventricle' && t.progress >= 1);
  if (!neighbours(world, b).some(port)) return;
  const pool = world.teams[b.team].pool;
  b.craft = Math.min(2, b.craft + (BUILDINGS.siphon.rate ?? 6) * dt);
  const budget = Math.floor(Math.min(b.craft, pool[r]) + EPS);
  if (budget < 1) return;
  const sent = offload(world, b, r, budget, dt, (t) => t.kind === 'heart' || t.kind === 'siphon' || t.kind === 'ventricle');
  pool[r] -= sent;
  b.craft -= sent;
  b.working = sent > 0;
}

export function stepLogistics(world, dt) {
  refreshTopology(world);
  for (const b of world.logi.order) advance(world, b, dt);
  for (const b of world.lists.siphon) stepSiphon(world, b, dt);
}
