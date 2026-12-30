import { describe, it, expect } from 'vitest';
import { flatWorld, grow, run, ore, paint, RI } from './helpers.js';
import { World } from '../src/sim/world.js';
import { killBuilding } from '../src/sim/build.js';

describe('placement', () => {
  it('enforces creep, ground, ore, overlap and cost', () => {
    const w = flatWorld();
    const why = (kind, x, y) => w.canPlace(0, kind, x, y).reason;
    expect(w.canPlace(0, 'synapse', 16, 12).ok).toBe(true);
    expect(why('synapse', 40, 12)).toBe('Needs creep');
    expect(why('synapse', 11, 11)).toBe('Occupied');
    expect(why('gnawer', 16, 12)).toBe('Needs an ore deposit');
    ore(w, 16, 12, 1, 1);
    expect(w.canPlace(0, 'gnawer', 16, 12).ok).toBe(true);
    w.map.tile[12 * 64 + 17] = 2;
    expect(why('synapse', 16, 12)).toBe('Blocked ground');
    expect(w.canPlace(0, 'vein', 40, 40).ok).toBe(true);
    paint(w, 40, 40, 40, 40, 1);
    expect(why('vein', 40, 40)).toBe('Enemy creep');
    expect(why('polyp', 40, 12)).toBe('Too far from your creep');
    expect(w.canPlace(0, 'polyp', 12, 24).ok).toBe(true);
    w.teams[0].pool.fill(0);
    expect(why('synapse', 12, 17)).toBe('Not enough matter');
  });

  it('charges, grows and refunds', () => {
    const w = flatWorld();
    w.issue(0, { t: 'build', kind: 'synapse', x: 16, y: 12 });
    w.step();
    const s = w.lists.synapse[0];
    expect(w.teams[0].pool[RI.calcite]).toBe(970);
    expect(s.progress).toBeLessThan(0.1);
    run(w, 7);
    expect(s.progress).toBe(1);
    expect(s.hp).toBeCloseTo(s.maxHp);
    expect(w.teams[0].psycheCap).toBe(42);
    w.issue(0, { t: 'demolish', ids: [s.id] });
    w.step();
    expect(w.teams[0].pool[RI.calcite]).toBe(988);
    expect(w.occ[12 * 64 + 16]).toBe(0);
  });
});

describe('creep and war', () => {
  it('creep spreads from a polyp and recedes when it dies', () => {
    const w = flatWorld();
    const before = w.teams[0].stats.creepTiles;
    run(w, 30);
    const heartOnly = w.teams[0].stats.creepTiles;
    expect(heartOnly).toBeGreaterThan(before * 1.6);
    const p = grow(w, 'polyp', 30, 12);
    run(w, 30);
    expect(w.creep[12 * 64 + 36]).toBe(1);
    killBuilding(w, p, 1);
    run(w, 30);
    expect(w.creep[12 * 64 + 36]).toBe(0);
    expect(w.teams[1].stats.organsKilled).toBe(1);
  });

  it('milestones offer a pick and apply it', () => {
    const w = flatWorld();
    w.teams[0].stats.delivered[RI.biomass] = 200;
    run(w, 1);
    const offer = w.events.find((e) => e.type === 'offer');
    expect(offer.options.length).toBe(3);
    w.issue(0, { t: 'pick', boon: offer.options[0] });
    w.step();
    expect(w.teams[0].boons).toEqual([offer.options[0]]);
    expect(w.teams[0].picks.length).toBe(0);
  });

  it('the death of a Heart ends the war', () => {
    const w = flatWorld();
    killBuilding(w, w.buildings.get(w.teams[1].heartId), 0);
    expect(w.over).toBe(true);
    expect(w.winner).toBe(0);
    expect(w.events.filter((e) => e.type === 'gameover').length).toBe(1);
  });

  it('runs on a generated map', () => {
    const w = new World({ seed: 7 });
    run(w, 20);
    expect(w.over).toBe(false);
    expect(w.lists.heart.length).toBe(2);
    expect(w.teams[0].stats.creepTiles).toBeGreaterThan(200);
  });
});
