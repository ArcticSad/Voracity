import { describe, it, expect } from 'vitest';
import { flatWorld, run, RI } from './helpers.js';
import { World } from '../src/sim/world.js';
import { LAWS } from '../src/config/laws.js';
import { spawnUnit } from '../src/sim/units.js';
import { triggerOmen } from '../src/sim/omens.js';

describe('laws of the ground', () => {
  it('bind both broods alike', () => {
    const base = flatWorld({ hazards: false });
    for (const l of LAWS) {
      const w = flatWorld({ hazards: false, law: l.id });
      for (const t of [0, 1]) {
        const a = w.teams[t], b = base.teams[t];
        for (const [k, v] of Object.entries(l.mods)) expect(a.mods.mul[k] / (b.mods.mul[k] ?? 1)).toBeCloseTo(v);
        for (const [k, v] of Object.entries(l.adds)) expect(a.mods.add[k] - (b.mods.add[k] ?? 0)).toBeCloseTo(v);
        for (const f of l.flags) expect(a.flags.has(f)).toBe(true);
      }
    }
  });
  it('Fat Ground feeds both stores', () => {
    const [a, b] = [null, 'fat'].map((law) => new World({ seed: 3, size: 96, hazards: false, law }));
    for (const t of [0, 1]) expect(b.teams[t].pool[RI.biomass] - a.teams[t].pool[RI.biomass]).toBe(300);
  });
  it('the Listening Ground ends the battle for the first brood to claim four Omens', () => {
    for (const team of [0, 1]) {
      const w = flatWorld({ hazards: false, law: 'oracle' });
      for (let n = 1; n <= 4; n++) {
        expect(w.over).toBe(false);
        const a = triggerOmen(w, 'cyst');
        a.phase = 'open'; a.left = 95; a.claim = 0.99; a.by = team;
        for (let i = 0; i < 4; i++) spawnUnit(w, team, 'ravager', a.x + i * 0.4, a.y);
        run(w, 1);
        expect(w.teams[team].stats.omens).toBe(n);
        for (const u of w.units.values()) if (u.team < 2) u.x = 3;
      }
      expect(w.over).toBe(true);
      expect(w.winner).toBe(team);
      expect(w.endedBy).toBe('omens');
    }
  });
});
