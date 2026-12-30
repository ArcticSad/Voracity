import { describe, it, expect } from 'vitest';
import { flatWorld, grow, run, paint, RI } from './helpers.js';
import { World } from '../src/sim/world.js';
import { spawnUnit } from '../src/sim/units.js';
import { triggerHazard, hazardSight } from '../src/sim/hazards.js';
import { stats, prepareCombat } from '../src/sim/combat.js';
import { HAZARDS } from '../src/config/hazards.js';

const heartHp = (w) => [0, 1].map((t) => w.buildings.get(w.teams[t].heartId).hp);
const at = (line, s) => ({ x: line.x0 + (line.x1 - line.x0) * s, y: line.y0 + (line.y1 - line.y0) * s });

describe('hazard schedule', () => {
  it('waits at least 2:30, warns at least 4s, then repeats every 75-120s', () => {
    const w = flatWorld({ biome: 'boneflats' });
    const seen = [];
    for (let i = 0; i < 20 * 420; i++) {
      w.step();
      for (const e of w.events) if (e.type === 'hazard') seen.push([e.phase, w.time]);
      w.events.length = 0;
    }
    const warns = seen.filter((e) => e[0] === 'warn').map((e) => e[1]);
    const strikes = seen.filter((e) => e[0] === 'strike').map((e) => e[1]);
    expect(warns[0]).toBeGreaterThanOrEqual(150);
    expect(warns.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < warns.length; i++) {
      expect(warns[i] - warns[i - 1]).toBeGreaterThanOrEqual(74.9);
      expect(warns[i] - warns[i - 1]).toBeLessThanOrEqual(120.1);
    }
    strikes.forEach((t, i) => expect(t - warns[i]).toBeGreaterThanOrEqual(4));
    for (const d of Object.values(HAZARDS)) expect(d.warn).toBeGreaterThanOrEqual(4);
  });

  it('is deterministic and point-symmetric', () => {
    const make = () => {
      const w = new World({ seed: 11, biome: 'caldera', size: 96, aiTeams: [] });
      return triggerHazard(w).circles;
    };
    expect(make()).toEqual(make());
    for (const c of make()) expect(make().some((d) => Math.abs(d.x - (96 - c.x)) < 1e-6 && Math.abs(d.y - (96 - c.y)) < 1e-6)).toBe(true);
  });
});

describe('hazard effects', () => {
  it('worm: nothing during the warning, then both teams are hit, Hearts never, carrion is left', () => {
    const w = flatWorld({ biome: 'dunes' });
    const a = triggerHazard(w);
    expect(a.kind).toBe('worm');
    const mine = spawnUnit(w, 0, 'ravager', at(a.line, 0.4).x, at(a.line, 0.4).y);
    const theirs = spawnUnit(w, 1, 'ravager', at(a.line, 0.6).x, at(a.line, 0.6).y);
    const flyer = spawnUnit(w, 0, 'stinger', at(a.line, 0.5).x, at(a.line, 0.5).y);
    mine.stunT = theirs.stunT = flyer.stunT = 99;
    const p = at(a.line, 0.5);
    const wall = grow(w, 'carapace', Math.floor(p.x), Math.floor(p.y));
    const hearts = heartHp(w);
    run(w, HAZARDS.worm.warn - 0.2);
    expect(mine.hp).toBe(mine.maxHp);
    run(w, HAZARDS.worm.strike + 0.5);
    expect(mine.hp).toBeLessThan(mine.maxHp - 100);
    expect(theirs.hp).toBeLessThan(theirs.maxHp - 100);
    expect(flyer.hp).toBe(flyer.maxHp);
    expect(w.buildings.has(wall.id) && wall.hp === wall.maxHp).toBe(false);
    expect(heartHp(w)).toEqual(hearts);
    expect(w.hazards.heaps.length).toBe(HAZARDS.worm.heapAt.length);
    const heap = w.hazards.heaps[0];
    paint(w, Math.floor(heap.x), Math.floor(heap.y), Math.floor(heap.x), Math.floor(heap.y), 1);
    const before = w.teams[1].pool[RI.biomass];
    w.creepSeeds.push({ team: 1, x: heap.x, y: heap.y, r: 2 });
    run(w, 3);
    expect(w.teams[1].pool[RI.biomass]).toBeGreaterThan(before + 10);
    run(w, HAZARDS.worm.heapLife);
    expect(w.hazards.heaps.length).toBe(0);
  });

  it('eruption burns what stands in a circle', () => {
    const w = flatWorld({ biome: 'caldera' });
    const c = triggerHazard(w).circles[0];
    const u = spawnUnit(w, 0, 'ravager', c.x, c.y);
    u.stunT = 99;
    run(w, HAZARDS.eruption.warn + HAZARDS.eruption.strike + 0.2);
    expect(u.hp).toBeLessThan(u.maxHp - 100);
    expect(w.hazards.active).toBe(null);
  });

  it('leech tide slows and drains only bodies near water', () => {
    const w = flatWorld({ biome: 'redmarsh' });
    w.map.tile[30 * 64 + 30] = 2;
    const wet = spawnUnit(w, 0, 'skitter', 32.5, 30.5), dry = spawnUnit(w, 1, 'skitter', 40.5, 30.5);
    wet.stunT = dry.stunT = 99;
    triggerHazard(w);
    run(w, HAZARDS.leech.warn + 5);
    expect(wet.slow).toBeGreaterThan(0);
    expect(wet.hp).toBeLessThan(wet.maxHp);
    expect(dry.hp).toBe(dry.maxHp);
  });

  it('spores blind, sting bodies and mend organs', () => {
    const w = flatWorld({ biome: 'fungal' });
    const a = triggerHazard(w);
    for (const c of a.clouds) c.vx = c.vy = 0;
    const c = a.clouds[0];
    const organ = grow(w, 'synapse', Math.floor(c.x) - 1, Math.floor(c.y) - 1);
    organ.hp = 50;
    const u = spawnUnit(w, 0, 'ravager', c.x + 2, c.y);
    u.stunT = 99;
    run(w, HAZARDS.spores.warn + 4);
    expect(hazardSight(w, c.x, c.y)).toBe(0.5);
    expect(u.hp).toBeLessThan(u.maxHp);
    expect(organ.hp).toBeGreaterThan(65);
  });

  it('bone wind halves reach and speeds teeth, then passes', () => {
    const w = flatWorld({ biome: 'boneflats' });
    const get = () => { prepareCombat(w); return [stats(w, 0, 'quill').range, stats(w, 0, 'skitter').speed]; };
    const [range, speed] = get();
    triggerHazard(w);
    run(w, HAZARDS.bonewind.warn + 1);
    expect(get()[0]).toBeCloseTo(range * 0.5);
    expect(get()[1]).toBeCloseTo(speed * 1.1);
    run(w, HAZARDS.bonewind.strike);
    expect(get()).toEqual([range, speed]);
  });
});

describe('the two newer regions', () => {
  it('crossing over trades the ground bodies of facing rings, and only those', () => {
    const w = new World({ seed: 5, biome: 'reef', size: 96, strains: ['choir', 'rot'], omens: false });
    const a = triggerHazard(w), [c] = a.circles;
    expect(a.kind).toBe('crossing');
    for (const x of a.circles) expect(a.circles.some((y) => Math.abs(y.x - (w.W - x.x)) < 1e-6 && Math.abs(y.y - (w.H - x.y)) < 1e-6)).toBe(true);
    const foot = spawnUnit(w, 0, 'ravager', c.x, c.y), wing = spawnUnit(w, 0, 'stinger', c.x, c.y), far = spawnUnit(w, 0, 'ravager', w.map.starts[0].x + 5, w.map.starts[0].y + 5);
    const fx = far.x;
    foot.stunT = wing.stunT = 99;
    for (let i = 0; i < (HAZARDS.crossing.warn + 0.3) * 20; i++) w.step();
    expect(Math.hypot(foot.x - (w.W - c.x), foot.y - (w.H - c.y))).toBeLessThan(3);
    expect(Math.hypot(wing.x - c.x, wing.y - c.y)).toBeLessThan(3);
    expect(Math.abs(far.x - fx)).toBeLessThan(6);
  });
  it('a whiteout slows bodies off their own creep', () => {
    const w = new World({ seed: 5, biome: 'archive', size: 96, strains: ['choir', 'rot'], omens: false }), s = w.map.starts[0];
    const home = spawnUnit(w, 0, 'ravager', s.x + 4, s.y + 4), out = spawnUnit(w, 0, 'ravager', w.W / 2, w.H / 2);
    triggerHazard(w);
    for (let i = 0; i < (HAZARDS.whiteout.warn + 1) * 20; i++) w.step();
    expect(out.slow).toBeGreaterThan(0);
    expect(home.slow).toBe(0);
  });
});
