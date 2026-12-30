import { describe, it, expect } from 'vitest';
import { MEMORY, MEMORY_BY_ID, memoryEffects, canRemember } from '../src/config/memory.js';
import { BOONS, rollBoons } from '../src/config/boons.js';
import { newRun, battleConfig, reprieve } from '../src/meta/run.js';
import { World } from '../src/sim/world.js';
import { mulberry32 } from '../src/sim/util.js';

const all = MEMORY.map((m) => m.id);

describe('ancestral memory', () => {
  it('is eight chromosomes of eight genes', () => {
    expect(MEMORY.length).toBe(64);
    expect(new Set(MEMORY.map((m) => m.branch)).size).toBe(8);
    for (const m of MEMORY) {
      expect(m.cost).toBeGreaterThanOrEqual(2);
      expect(m.cost).toBeLessThanOrEqual(16);
      for (const q of m.needs) expect(MEMORY_BY_ID[q]).toBeTruthy();
    }
    expect(canRemember([], 99, 'silence').ok).toBe(false);
    expect(canRemember(['bloomkin'], 99, 'silence').ok).toBe(true);
    expect(canRemember([], 1, 'calcite').ok).toBe(false);
  });

  it('keeps locked evolutions out until remembered, and banished ones for good', () => {
    const locked = BOONS.filter((b) => b.locked);
    expect(locked.length).toBeGreaterThanOrEqual(10);
    for (const b of locked) expect(MEMORY_BY_ID[b.locked]).toBeTruthy();
    const roll = (team) => new Set(Array.from({ length: 800 }, (_, i) => rollBoons(mulberry32(i + 1), team, 3)).flat());
    expect(locked.some((b) => roll({ boons: [] }).has(b.id))).toBe(false);
    const open = roll({ boons: [], unlocked: memoryEffects(all).unlocked, banished: ['thick_hide'] });
    expect(locked.every((b) => open.has(b.id))).toBe(true);
    expect(open.has('thick_hide')).toBe(false);
  });

  it('shapes a battle: starting matter, free organs, rerolls and banishes', () => {
    const run = newRun(5, 'choir', all);
    expect(run.plasmids.length).toBe(1);
    run.plasmids = []; run.vials = []; // whichever they were, they could add to the starting matter
    const cfg = battleConfig(run, run.nodes[0]);
    expect(cfg.start).toEqual({ biomass: 340, calcite: 140, chitin: 45, neurogel: 40, ...(run.vials.includes('vial_glut') && { biomass: 640, calcite: 260 }), ...(run.vials.includes('vial_strand') && { strand: 12 }) });
    const world = new World({ ...cfg, hazards: false });
    const team = world.teams[0];
    expect(team.rerolls).toBe(3);
    expect(run.codons).toBe(160);
    expect(run.reward.choices.length).toBe(4);
    expect(team.flags.has('thirdeye')).toBe(true);
    expect(world.teams[1].rerolls).toBeUndefined();
    const ids = ['thick_hide', 'fat_roots', 'deep_well'];
    team.picks = [[...ids]];
    world.runCommand(0, { t: 'reroll' });
    expect(team.rerolls).toBe(2);
    expect(team.picks[0].some((id) => ids.includes(id))).toBe(false);
    const gone = team.picks[0][0];
    world.runCommand(0, { t: 'banish', boon: gone });
    expect(team.banished).toEqual([gone]);
    expect(team.picks[0].length).toBe(3);
    expect(team.picks[0]).not.toContain(gone);
    const heart = world.buildings.get(team.heartId);
    const pool = [...team.pool];
    world.runCommand(0, { t: 'veinPath', cells: [[heart.x - 8, heart.y], [heart.x - 2, heart.y]] });
    expect(team.free.vein).toBeLessThan(20);
    expect([...team.pool]).toEqual(pool);
  });

  it('spares one lost battle per run, at the price of an evolution', () => {
    expect(reprieve(newRun(5, 'choir'))).toBe(null);
    const run = newRun(5, 'choir', all);
    run.boons = ['thick_hide', 'fat_roots'];
    run.pending = run.nodes[0].id;
    const out = reprieve(run);
    expect(run.boons.length).toBe(1);
    expect(run.boons).not.toContain(out.lost);
    expect(run.pending).toBe(null);
    expect(reprieve(run)).toBe(null);
    const once = newRun(5, 'choir', ['chance']);
    once.boons = ['thick_hide', 'fat_roots'];
    expect(reprieve(once)).toBeTruthy();
    expect(reprieve(once)).toBe(null);
  });
});
