import { describe, it, expect } from 'vitest';
import { World } from '../src/sim/world.js';
import { spawnUnit } from '../src/sim/units.js';
import { advise, facts, compass, findWave } from '../src/ui/advice.js';
import { gained, runSummary, sample } from '../src/meta/chronicle.js';

const make = () => new World({ seed: 3, biome: 'dunes', size: 64, strains: ['choir', 'rot'], aiTeams: [], hazards: false, start: { biomass: 200 } });
const mem = () => ({ done: {}, seen: {}, current: null, quietUntil: 0 });

describe('guide', () => {
  it('skips steps the world shows are done', () => {
    const world = make(), m = mem();
    expect(advise(m, facts(world, 0), {}, 0).id).toBe('gnaw');
    world.teams[0].stats.delivered[0] = 5;
    world.teams[0].stats.hatched = 20;
    world.teams[0].stats.kills = 9;
    const tip = advise(m, facts(world, 0), {}, 1);
    expect(['gnaw', 'pit', 'polyp']).toContain(tip.id);
    expect(m.done.war).toBe(1);
    expect(m.done.rally).toBe(1);
  });
  it('speaks of a full store once, then stays quiet', () => {
    const world = make(), m = mem();
    world.teams[0].pool[0] = 3000;
    expect(advise(m, facts(world, 0), {}, 0).id).toBe('full');
    world.teams[0].pool[0] = 10;
    expect(advise(m, facts(world, 0), {}, 1).kind).toBe('step');
    world.teams[0].pool[0] = 3000;
    expect(advise(m, facts(world, 0), {}, 100).kind).toBe('step');
  });
  it('warns of a wave when there is no army', () => {
    const world = make();
    expect(advise(mem(), facts(world, 0), { wave: { from: 'south' } }, 0).id).toBe('noarmy');
  });
  it('sees a wave only when enough bodies are in sight near my organs', () => {
    const world = make(), h = world.buildings.get(world.teams[0].heartId);
    world.vis[0].fill(2);
    expect(findWave(world, 0)).toBe(null);
    for (let i = 0; i < 6; i++) spawnUnit(world, 1, 'skitter', h.cx + 8, h.cy + i * 0.3);
    expect(findWave(world, 0).n).toBe(6);
  });
  it('names directions by the screen', () => {
    const up = { x: 0, y: -1 }, right = { x: 1, y: 0 };
    expect(compass(0, 10, up, right)).toBe('south');
    expect(compass(-10, 1, up, right)).toBe('west');
  });
});

describe('chronicle', () => {
  it('counts new evolutions including repeats', () => {
    expect(gained(['a'], ['a', 'a', 'b'])).toEqual(['a', 'b']);
  });
  it('totals the battles of a run', () => {
    const log = { samples: [] };
    sample(log, make(), true);
    expect(log.samples[0].organs).toEqual([2, 2]); // each side also has its starting Spine Cluster
    const s = runSummary({ history: [{ name: 'A', stats: { kills: 3, time: 10 } }], fallen: { name: 'B', stats: { kills: 2 } } });
    expect(s.total.kills).toBe(5);
    expect(s.rows[1].lost).toBe(true);
  });
});
