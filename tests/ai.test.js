import { describe, it, expect } from 'vitest';
import { World, DT } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';

function bots(seed, seconds, strains = ['choir', 'rot']) {
  const ais = [];
  const world = new World({
    seed, strains, aiTeams: [0, 1],
    aiFactory: (w, id) => (ais[id] = createAI(w, id)),
  });
  for (let i = 0; i < seconds / DT && !world.over; i++) {
    world.step();
    world.events.length = 0;
  }
  return { world, ais };
}

describe('ai', () => {
  it('grows a working factory and attacks, on both teams', () => {
    const { world, ais } = bots(1, 390);
    for (const id of [0, 1]) {
      const reached = ais[id].debug.reached;
      expect(reached.broodpit).toBeLessThan(60);
      expect(reached.gizzard).toBeLessThan(300);
      expect(reached.warden).toBeLessThan(420);
      expect(world.teams[id].stats.produced[4]).toBeGreaterThan(20); // chitin
      expect(world.teams[id].stats.hatched).toBeGreaterThan(20);
      expect(ais[id].debug.army.waves).toBeGreaterThan(0);
    }
  }, 60000);

  it('rebuilds a destroyed vein', () => {
    const { world, ais } = bots(2, 40);
    const piece = ais[0].debug.projects.flatMap((p) => p.pieces).find((q) => q.kind === 'vein');
    const vein = world.buildings.get(world.occ[piece.y * world.W + piece.x]);
    world.issue(0, { t: 'demolish', ids: [vein.id] });
    for (let i = 0; i < 100; i++) world.step();
    expect(world.occ[piece.y * world.W + piece.x]).toBeGreaterThan(0);
  }, 30000);

  it('is deterministic', () => {
    const a = bots(3, 120).world;
    const b = bots(3, 120).world;
    expect([...a.teams[0].pool, ...a.teams[1].pool]).toEqual([...b.teams[0].pool, ...b.teams[1].pool]);
    expect(a.units.size).toBe(b.units.size);
  }, 60000);
});
