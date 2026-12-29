import { mulberry32 } from '../src/sim/util.js';
import { stepUnits, stepTurrets, spawnUnit } from '../src/sim/units.js';
import { stepProjectiles } from '../src/sim/projectiles.js';

export function fakeWorld({ W = 48, H = 48, flags = [[], []] } = {}) {
  const team = (id) => ({ id, pool: new Float64Array(8), mods: {}, flags: new Set(flags[id] ?? []), stats: {}, powers: [] });
  return {
    W, H, time: 0, tick: 0, rng: mulberry32(7), events: [], projectiles: [],
    map: { tile: new Uint8Array(W * H), nests: [] },
    teams: [team(0), team(1), team(2)],
    units: new Map(), buildings: new Map(), occ: new Int32Array(W * H), creep: new Uint8Array(W * H),
    vis: null,
  };
}

export function organ(world, team, kind, x, y, size, hp = 100) {
  const id = 10000 + world.buildings.size;
  const b = { id, team, kind, x, y, size, cx: x + size / 2, cy: y + size / 2, hp, maxHp: hp, progress: 1, cd: 0, dead: false };
  world.buildings.set(id, b);
  for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) world.occ[j * world.W + i] = id;
  return b;
}

export function run(world, seconds) {
  const dt = 1 / 20;
  for (let t = 0; t < seconds; t += dt) {
    world.time += dt;
    stepUnits(world, dt);
    stepTurrets(world, dt);
    stepProjectiles(world, dt);
  }
}

export const spawn = (world, team, kind, x, y) => spawnUnit(world, team, kind, x, y);
