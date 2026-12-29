import { describe, it, expect } from 'vitest';
import { World } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';

function hash(w) {
  let h = 2166136261;
  const eat = (v) => {
    const s = typeof v === 'number' ? v.toString() : String(v);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  };
  eat(w.tick);
  for (const u of w.units.values()) { eat(u.id); eat(u.kind); eat(u.x); eat(u.y); eat(u.hp); eat(u.order.t); }
  for (const b of w.buildings.values()) { eat(b.id); eat(b.kind); eat(b.hp); eat(b.progress); eat(b.craft); for (const i of b.items) { eat(i.r); eat(i.p); } }
  for (const t of w.teams) { t.pool.forEach(eat); eat(t.boons.join()); }
  w.creep.forEach(eat);
  eat(w.rng());
  return h >>> 0;
}

function play() {
  const w = new World({ seed: 41, biome: 'dunes', size: 96, aiTeams: [0, 1], aiFactory: createAI });
  for (let i = 0; i < 5 * 60 * 20; i++) {
    if (i === 1000) w.issue(0, { t: 'amove', units: [...w.units.keys()], x: 48, y: 48 });
    w.step();
    w.events.length = 0;
  }
  return { hash: hash(w), units: w.units.size, organs: w.buildings.size };
}

describe('determinism', () => {
  it('same seed and commands give the same state after five minutes', () => {
    const a = play();
    expect(play()).toEqual(a);
  }, 30000);
});
