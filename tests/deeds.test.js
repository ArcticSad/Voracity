import { describe, it, expect } from 'vitest';
import { DEEDS, newDeeds } from '../src/config/deeds.js';
import { BOONS } from '../src/config/boons.js';
const stats = { kills: 0, unitsLost: 99, hatchedT3: 0, organsKilled: 0, alphaKills: 0 };
const facts = (o = {}, run = {}, s = {}) => ({ won: true, type: 'battle', time: 900, hungers: 2, throes: 0, ...o, stats: { ...stats, ...s }, run: { boons: [], plasmids: [], codons: 0, strain: 'choir', depth: 0, ...run } });
const ids = (d, done = []) => newDeeds(done, d).map((x) => x.id);

describe('deeds', () => {
  it('are unique, pay, and none but the first is free', () => {
    expect(new Set(DEEDS.map((d) => d.id)).size).toBe(DEEDS.length);
    for (const d of DEEDS) expect(d.essence).toBeGreaterThan(0);
    expect(ids(facts())).toEqual(['first_meal']);
    expect(ids(facts(), ['first_meal'])).toEqual([]);
    expect(ids(facts({ won: false }))).toEqual([]);
  });
  it('can each be done', () => {
    const swarm = BOONS.filter((b) => b.family === 'swarm' && !b.cross).slice(0, 10).map((b) => b.id), by = (r) => BOONS.filter((b) => b.rarity === r).map((b) => b.id);
    const six = ['swarm', 'carapace', 'venom', 'mind', 'bloom', 'helix'].map((f) => BOONS.find((b) => b.family === f).id);
    const seen = new Set([
      facts({ type: 'elite', time: 600 }), facts({ time: 1700 }, {}, { unitsLost: 3 }), facts({ endedBy: 'omens', throes: 2, hungers: 9 }, {}, { kills: 400, organsKilled: 90, alphaKills: 1, champions: 1, hatchedT3: 7, omens: 4 }),
      facts({}, { boons: swarm }), facts({}, { boons: six }), facts({}, { boons: by('chimera').slice(0, 3), codons: 500, plasmids: Array(7).fill('x') }), facts({}, { boons: by('apex').slice(0, 3) }),
      facts({}, { sworn: { kept: true } }), facts({ type: 'boss' }, { daily: '2027-01-05' }),
      facts({ type: 'boss', face: 'mirror' }), facts({ type: 'boss', face: 'hearts' }),
      ...['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'].map((strain) => facts({ type: 'boss' }, { strain, depth: 8 })),
    ].flatMap((d) => ids(d)));
    expect(DEEDS.filter((d) => !seen.has(d.id)).map((d) => d.id)).toEqual([]);
  });
});
