import { describe, it, expect } from 'vitest';
import { markOf, withGrowths } from '../src/render/models/growths.js';
import { getUnitModel, UNIT_KINDS } from '../src/render/models.js';
import { BOONS, FAMILIES } from '../src/config/boons.js';
const of = (f, n) => BOONS.filter((b) => b.family === f && !b.cross).slice(0, n).map((b) => b.id);

describe('growths', () => {
  it('come with traits, at most two lineages at once', () => {
    expect(markOf([])).toBe('');
    expect(markOf(of('venom', 2))).toBe('');
    expect(markOf(of('venom', 3))).toBe('venom1');
    expect(markOf([...of('venom', 6), ...of('mind', 3)])).toBe('mind1+venom2');
    expect(markOf([...of('venom', 6), ...of('mind', 4), ...of('bloom', 3)])).toBe('mind1+venom2');
  });
  it('fit every creature', () => {
    for (const kind of UNIT_KINDS) {
      const base = getUnitModel(kind).geometry;
      for (const f of FAMILIES) {
        const g = withGrowths(base, f + '2'), n = g.attributes.position.count;
        expect(n, `${kind} ${f}`).toBeGreaterThan(base.attributes.position.count);
        for (const a of Object.values(g.attributes)) { expect(a.count).toBe(n); expect(a.array.every(Number.isFinite), `${kind} ${f}`).toBe(true); }
        const [hi, lo] = g.userData.ranges;
        expect(hi[1] + lo[1]).toBe(g.index.count);
        expect(Math.max(...[g.index.array.reduce((m, i) => Math.max(m, i), 0)])).toBeLessThan(n);
        g.dispose();
      }
    }
  });
});
