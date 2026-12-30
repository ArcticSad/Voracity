import { describe, it, expect } from 'vitest';
import { World } from '../src/sim/world.js';
import { triggerOmen, stepOmens } from '../src/sim/omens.js';
import { OMENS, OMEN_TIMING as T } from '../src/config/omens.js';
import { spawnUnit } from '../src/sim/units.js';
import { RI } from '../src/config/resources.js';

const make = (seed = 5) => new World({ seed, biome: 'dunes', size: 96, strains: ['choir', 'rot'], aiTeams: [], hazards: false });
const open = (w, id) => { const a = triggerOmen(w, id); a.phase = 'open'; a.left = T.open; return a; };
const run = (w, s) => { for (let i = 0; i < s * 20; i++) stepOmens(w, 0.05); };

describe('omens', () => {
  it('stand as far from one Heart as the other, on open ground', () => {
    for (let seed = 1; seed < 9; seed++) {
      const w = make(seed), a = triggerOmen(w, 'bloom'), [p, q] = w.map.starts;
      expect(Math.abs(Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(a.x - q.x, a.y - q.y))).toBeLessThan(8);
      expect(w.map.tile[Math.floor(a.y) * w.W + Math.floor(a.x)]).toBe(0);
    }
  });
  it('go to whoever holds the circle, and each pays what it says', () => {
    for (const { id } of OMENS) for (const team of [0, 1]) {
      const w = make(), a = open(w, id), t = w.teams[team];
      const u = spawnUnit(w, team, 'behemoth', a.x, a.y);
      u.hp = u.maxHp * 0.4;
      const before = { bio: t.pool[RI.biomass], strand: t.pool[RI.strand], units: w.units.size, picks: t.picks.length + t.boons.length };
      run(w, T.claim * 2);
      expect(w.omens.active).toBe(null);
      expect(t.stats.omens).toBe(1);
      if (id === 'bloom') expect(t.picks.length + t.boons.length).toBeGreaterThan(before.picks);
      if (id === 'carcass') expect(t.pool[RI.biomass]).toBeGreaterThan(before.bio + 200);
      if (id === 'geyser') expect(t.pool[RI.strand]).toBeGreaterThan(before.strand);
      if (id === 'strays') expect(w.units.size).toBe(before.units + 6);
      if (id === 'salve') expect(u.hp / u.maxHp).toBeCloseTo(0.9);
      if (id === 'cyst') expect(t.stats.codons).toBe(40);
    }
  });
  it('hold still while contested, and fade when nobody comes', () => {
    const w = make(), a = open(w, 'carcass');
    spawnUnit(w, 0, 'ravager', a.x, a.y); const foe = spawnUnit(w, 1, 'ravager', a.x + 1, a.y);
    run(w, 30);
    expect(a.claim).toBe(0); expect(a.contested).toBe(true);
    w.units.delete(foe.id); run(w, 3);
    expect(a.claim).toBeGreaterThan(0); expect(a.by).toBe(0);
    const v = make(); open(v, 'bloom'); run(v, T.open + 1);
    expect(v.omens.active).toBe(null);
    expect(v.teams[0].stats.omens ?? 0).toBe(0);
  });
});
