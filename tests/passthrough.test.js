import { describe, it, expect } from 'vitest';
import { flatWorld } from './helpers.js';
import { addBuilding } from '../src/sim/build.js';
import { spawnUnit } from '../src/sim/units.js';
import { mulberry32 } from '../src/sim/util.js';

describe('own flesh', () => {
  const solid = (w, x, y, team) => {
    if (w.map.tile[y * w.W + x]) return true;
    const b = w.buildings.get(w.occ[y * w.W + x]);
    return !!b && !b.kind.startsWith('vein') && b.cat !== 'logistics' && (b.team !== team || b.kind === 'carapace');
  };

  it('lets the brood cross its own organs but not rest in them', () => {
    const w = flatWorld();
    for (let y = 20; y < 44; y += 3) addBuilding(w, 0, 'spine', 30, y, { done: true });
    const u = spawnUnit(w, 0, 'skitter', 26.5, 31.5);
    w.issue(0, { t: 'move', units: [u.id], x: 36.5, y: 31.5 });
    for (let i = 0; i < 70; i++) w.step(); // 3.5 s: only the straight way through is that quick
    expect(u.x).toBeGreaterThan(34);
    u.x = 31; u.y = 33; u.order = { t: 'idle' };
    for (let i = 0; i < 60; i++) w.step();
    expect(w.occ[Math.floor(u.y) * w.W + Math.floor(u.x)]).toBe(0);
  });

  it('keeps every body off rock, walls and foreign organs (fuzz)', () => {
    const w = flatWorld(), rng = mulberry32(11);
    for (let i = 0; i < 70; i++) {
      const x = 18 + Math.floor(rng() * 28), y = 18 + Math.floor(rng() * 28);
      // (rock is covered by tests/fuzz.test.js on generated maps)
      if (!w.occ[y * w.W + x]) addBuilding(w, i % 3 === 0 ? 1 : 0, 'carapace', x, y, { done: true });
    }
    for (let i = 0; i < 10; i++) {
      const x = 19 + Math.floor(rng() * 24), y = 19 + Math.floor(rng() * 24);
      if (!w.occ[y * w.W + x] && !w.occ[y * w.W + x + 1] && !w.occ[(y + 1) * w.W + x] && !w.occ[(y + 1) * w.W + x + 1]) {
        addBuilding(w, 0, 'synapse', x, y, { done: true });
      }
    }
    const mine = Array.from({ length: 30 }, () => spawnUnit(w, 0, 'skitter', 20 + rng() * 24, 20 + rng() * 24));
    for (let k = 0; k < 600; k++) {
      if (k % 60 === 0) w.issue(0, { t: 'move', units: mine.map((u) => u.id), x: 18 + rng() * 28, y: 18 + rng() * 28 });
      w.step();
      for (const u of w.units.values()) if (u.team === 0 && solid(w, Math.floor(u.x), Math.floor(u.y), 0)) { const i = Math.floor(u.y) * w.W + Math.floor(u.x); expect.fail(`k${k} ${u.x.toFixed(2)},${u.y.toFixed(2)} from ${u.px.toFixed(2)},${u.py.toFixed(2)} tile ${w.map.tile[i]} ${w.buildings.get(w.occ[i])?.kind} ${w.buildings.get(w.occ[i])?.team}`); }
    }
  });
});
