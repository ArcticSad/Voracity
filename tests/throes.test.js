import { describe, it, expect } from 'vitest';
import { flatWorld, run } from './helpers.js';
import { spawnUnit } from '../src/sim/units.js';
import { damageBuilding } from '../src/sim/combat.js';
import { lastBrood, THROES } from '../src/sim/throes.js';
import { UNITS } from '../src/config/units.js';

const heart = (w, t) => w.buildings.get(w.teams[t].heartId);
const bodies = (w, t) => [...w.units.values()].filter((u) => u.team === t).length;

describe('throes', () => {
  it('each Heart clenches twice, births a brood each time, and then can die', () => {
    for (const team of [0, 1]) {
      const w = flatWorld({ hazards: false }), h = heart(w, team), foe = spawnUnit(w, 1 - team, 'ravager', h.cx + 5, h.cy);
      for (const [i, at] of THROES.at.entries()) {
        const before = bodies(w, team);
        h.hp = h.maxHp * at - 1;
        run(w, 0.05);
        expect(h.throes).toBe(i + 1);
        expect(bodies(w, team)).toBeGreaterThan(before + 6);
        expect(damageBuilding(w, h, 500, { team: 1 - team, kind: 'behemoth' })).toBe(0);
        if (!i) expect(foe.stunT > 0 || foe.dead).toBe(true);
        w.time += THROES.clench + 1;
        expect(damageBuilding(w, h, 500, { team: 1 - team, kind: 'behemoth' })).toBeGreaterThan(0);
      }
      h.hp = 5; run(w, 0.05);
      expect(h.throes).toBe(2);
      damageBuilding(w, h, 5000, { team: 1 - team, kind: 'behemoth' });
      run(w, 0.05);
      expect(w.winner).toBe(1 - team);
    }
  });
  it('sizes the brood to what stands on the Heart, within bounds', () => {
    const w = flatWorld({ strains: ['silence', 'rot'] }), worth = (n, t = 0) => lastBrood(w, t, n).reduce((s, k) => s + UNITS[k].psyche, 0);
    for (const n of [14, 30, 60]) for (const t of [0, 1]) expect(Math.abs(worth(n, t) - n)).toBeLessThan(2);
    expect(lastBrood(w, 0, 40)).toContain('hollow');
    expect(lastBrood(w, 1, 40)).not.toContain('hollow');
    w.time = 700;
    expect(lastBrood(w, 1, 40)).toContain('behemoth');
  });
});
