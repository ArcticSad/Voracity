// What machines need, what reaches them, and what a new siphon should draw. No DOM.
import { BUILDINGS } from '../config/buildings.js';
import { UNITS } from '../config/units.js';
import { RES, RI } from '../config/resources.js';

/** [[resId, amount]] one cycle of b consumes. */
export function needsOf(b) {
  const def = BUILDINGS[b.kind];
  if (def.recipe) return Object.entries(def.recipe.in);
  if (def.makes && b.make) return Object.entries(UNITS[b.make].cost);
  return [];
}

/** Rolling incoming rate per building, from the cumulative `recv` counters. */
export function createMeter(window = 8) {
  const hist = new Map();
  return {
    sample(b, time) {
      if (!b.recv) return;
      let h = hist.get(b.id);
      if (!h) hist.set(b.id, h = []);
      const last = h[h.length - 1];
      if (last && time - last.t < 0.5) return;
      h.push({ t: time, v: Array.from(b.recv) });
      while (h.length > 2 && time - h[1].t >= window) h.shift();
    },
    /** items/s of resource index r, or null until measured */
    rate(b, r) {
      const h = hist.get(b.id);
      if (!h || h.length < 2 || !b.recv) return null;
      const a = h[0], z = h[h.length - 1];
      return z.t - a.t < 1.5 ? null : (z.v[r] - a.v[r]) / (z.t - a.t);
    },
    clear() { hist.clear(); },
  };
}

const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const rim = (b) => {
  const out = [];
  for (let k = 0; k < b.size; k++) out.push([b.x + b.size, b.y + k, 2], [b.x + k, b.y + b.size, 3], [b.x - 1, b.y + k, 0], [b.x + k, b.y - 1, 1]);
  return out; // [x, y, direction from that tile back into b]
};

/** Resource ids that some source can actually send to b along the veins laid now. */
export function suppliedTo(world, b) {
  const got = new Set(), seen = new Set([b.id]), stack = [b];
  while (stack.length) {
    const cur = stack.pop();
    for (const [x, y, into] of rim(cur)) {
      if (x < 0 || y < 0 || x >= world.W || y >= world.H) continue;
      const t = world.buildings.get(world.occ[y * world.W + x]);
      if (!t || t.team !== b.team || seen.has(t.id)) continue;
      const def = BUILDINGS[t.kind];
      if (def.ores) {
        for (let j = 0; j < t.size; j++) for (let i = 0; i < t.size; i++) {
          const o = world.map.ore[(t.y + j) * world.W + t.x + i];
          if (def.ores.includes(o)) got.add(RES[o - 1]);
        }
      } else if (t.kind === 'siphon') {
        if (t.res != null) got.add(typeof t.res === 'number' ? RES[t.res] : t.res);
      } else if (def.recipe) {
        for (const r in def.recipe.out) got.add(r);
      } else if (((t.kind === 'vein' || t.kind === 'tendon') && t.rot === into) || t.kind === 'crossvein' || t.kind === 'ganglion' || t.kind === 'valve') {
        seen.add(t.id);
        stack.push(t);
        const from = t.kind === 'tendon' && t.linkFrom && world.buildings.get(t.linkFrom);
        if (from) { seen.add(from.id); stack.push(from); }
      }
    }
  }
  return got;
}

/** The resource most needed by the nearest consumer that is going without. */
export function suggestRes(world, team, x, y) {
  const pool = world.teams[team].pool;
  let best = null, bd = Infinity;
  for (const b of world.buildings.values()) {
    if (b.team !== team) continue;
    const needs = needsOf(b);
    if (!needs.length) continue;
    // most lacking input, in cycles held; stored matter wins ties
    let res = null, score = Infinity;
    const lines = suppliedTo(world, b);
    for (const [r, n] of needs) {
      const s = (lines.has(r) ? 10 : 0) + b.inv[RI[r]] / n + (pool[RI[r]] >= 1 ? 0 : 0.5);
      if (s < score) { score = s; res = r; }
    }
    const fed = score >= 2; // everything it needs is held or on its way
    const d = Math.hypot(b.cx - x, b.cy - y) + (fed ? 1000 : 0);
    if (d < bd) { bd = d; best = res; }
  }
  return best ?? RES[0];
}
