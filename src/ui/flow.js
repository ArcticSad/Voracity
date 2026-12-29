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
    for (const [r, n] of needs) {
      const s = b.inv[RI[r]] / n + (pool[RI[r]] >= 1 ? 0 : 0.5);
      if (s < score) { score = s; res = r; }
    }
    const fed = score >= 2;
    const d = Math.hypot(b.cx - x, b.cy - y) + (fed ? 1000 : 0);
    if (d < bd) { bd = d; best = res; }
  }
  return best ?? RES[0];
}
