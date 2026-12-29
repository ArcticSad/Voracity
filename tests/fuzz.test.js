// Random valid and junk commands from every side, then check the world still makes sense.
import { describe, it, expect } from 'vitest';
import { World } from '../src/sim/world.js';
import { stepPsyche } from '../src/sim/production.js';
import { spawnUnit } from '../src/sim/units.js';
import { mulberry32 } from '../src/sim/util.js';
import { BUILDINGS } from '../src/config/buildings.js';
import { UNITS } from '../src/config/units.js';
import { BOONS, POWERS } from '../src/config/boons.js';
import { RES } from '../src/config/resources.js';

function fuzzer(w, rng) {
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const junk = () => pick([undefined, null, NaN, Infinity, -1, 0, 1.5, 1e9, 'x', 'constructor', {}, []]);
  const maybe = (v) => (rng() < 0.08 ? junk() : v);
  const near = (team) => {
    const s = w.map.starts[team] ?? w.map.starts[0];
    return rng() < 0.8 ? [Math.floor(s.x + (rng() - 0.5) * 30), Math.floor(s.y + (rng() - 0.5) * 30)] : [Math.floor(rng() * w.W), Math.floor(rng() * w.H)];
  };
  const ids = (map) => {
    const all = [...map.keys()];
    return maybe(Array.from({ length: 1 + Math.floor(rng() * 6) }, () => maybe(pick(all) ?? 1)));
  };
  const kinds = Object.keys(BUILDINGS), units = Object.keys(UNITS);
  return () => {
    const team = rng() < 0.05 ? pick([2, 3, -1, 'x']) : pick([0, 1]);
    const [x, y] = near(team);
    const organ = pick([...w.buildings.keys()]), rot = maybe(Math.floor(rng() * 4));
    const cmd = pick([
      () => ({ t: 'build', kind: maybe(pick(kinds)), x: maybe(x), y: maybe(y), rot, res: maybe(pick(RES)) }),
      () => ({ t: 'build', kind: maybe(pick(kinds)), x, y, rot }),
      () => {
        const cells = [[maybe(x), maybe(y)]];
        cells.push([maybe(x + Math.floor((rng() - 0.5) * 12)), maybe(y + Math.floor((rng() - 0.5) * 12))]);
        return { t: 'veinPath', cells: maybe(cells) };
      },
      () => ({ t: 'demolish', ids: ids(w.buildings) }),
      () => ({ t: pick(['move', 'amove']), units: ids(w.units), x: maybe(rng() * w.W), y: maybe(rng() * w.H), queue: rng() < 0.3 }),
      () => ({ t: 'attack', units: ids(w.units), target: maybe(pick([...w.units.keys(), ...w.buildings.keys()])), queue: rng() < 0.3 }),
      () => ({ t: pick(['stop', 'hold']), units: ids(w.units) }),
      () => ({ t: 'rally', ids: ids(w.buildings), x: maybe(x), y: maybe(y) }),
      () => ({ t: 'make', id: maybe(organ), unit: maybe(pick(units)) }),
      () => ({ t: 'config', id: maybe(organ), res: maybe(pick(RES)) }),
      () => ({ t: 'aim', id: maybe(organ), rot }),
      () => ({ t: 'pick', boon: maybe(pick(w.teams[0].picks[0] ?? [pick(BOONS).id])) }),
      () => ({ t: pick(['reroll', 'banish']), boon: maybe(pick(BOONS).id) }),
      () => ({ t: 'power', id: maybe(pick(Object.keys(POWERS))), x: maybe(x), y: maybe(y) }),
      () => junk(),
    ])();
    w.issue(team, cmd);
  };
}

function invariants(w, where) {
  const bad = [];
  const covered = new Int32Array(w.W * w.H);
  for (const b of w.buildings.values()) {
    for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) covered[y * w.W + x] = b.id;
    if (!(b.hp > 0 && b.hp <= b.maxHp + 1e-6)) bad.push(`${b.kind} hp ${b.hp}/${b.maxHp}`);
    if (b.inv.some((v) => !(v >= -1e-4))) bad.push(`${b.kind} inv ${[...b.inv]}`);
    if (!(b.rot >= 0 && b.rot < 4 && Number.isInteger(b.rot))) bad.push(`${b.kind} rot ${b.rot}`);
    if (!w.lists[b.kind].includes(b)) bad.push(`${b.kind} missing from list`);
  }
  if (covered.some((id, i) => w.occ[i] !== id)) bad.push('occ does not match organs');
  const psyche = [0, 0, 0];
  for (const u of w.units.values()) {
    psyche[u.team] += UNITS[u.kind].psyche;
    if (!(u.hp > 0 && u.hp <= u.maxHp + 1e-6)) bad.push(`${u.kind} hp ${u.hp}/${u.maxHp}`);
    if (!(u.x >= 0 && u.y >= 0 && u.x < w.W && u.y < w.H)) bad.push(`${u.kind} at ${u.x},${u.y}`);
    else if (!UNITS[u.kind].fly) {
      const i = Math.floor(u.y) * w.W + Math.floor(u.x), b = w.buildings.get(w.occ[i]);
      // the brood crosses its own living organs; rock, walls and foreign organs stay shut
      if (w.map.tile[i] || (b && BUILDINGS[b.kind].cat !== 'logistics' && (b.team !== u.team || b.kind === 'carapace'))) bad.push(`${u.kind} inside ${b?.kind ?? 'rock'}`);
    }
  }
  stepPsyche(w);
  for (const t of w.teams) {
    if (t.psyche !== psyche[t.id] || !(t.psycheCap >= 0 && t.psycheCap <= 160)) bad.push(`psyche ${t.psyche}/${t.psycheCap}`);
    if (t.pool.some((v) => !(v >= -1e-4))) bad.push(`pool ${[...t.pool]}`);
    if (Object.keys(t.pool).length !== RES.length) bad.push('stray pool keys');
  }
  expect(bad.slice(0, 5), where).toEqual([]);
}

describe('fuzz', () => {
  it.each([3, 11, 27])('seed %i survives random commands', (seed) => {
    const w = new World({
      seed, size: 96, biome: ['dunes', 'redmarsh', 'caldera'][seed % 3], aiTeams: [], boss: seed === 27,
      boons: [['war_cry', 'sunder', 'brood_rain'], ['miasma', 'split_shell', 'volatile_brood']],
      affixes: ['venom_ground'],
    });
    const rng = mulberry32(seed * 977), poke = fuzzer(w, rng);
    for (let i = 0; i < 4000 && !w.over; i++) {
      // keep both sides supplied and fighting so that there is something to break
      if (i % 200 === 0) for (const t of [0, 1]) for (let r = 0; r < RES.length; r++) w.teams[t].pool[r] = Math.max(w.teams[t].pool[r], 600);
      if (i % 300 === 0) {
        for (const t of [0, 1]) for (const kind of ['skitter', 'ravager', 'quill', 'bombard', 'weaver', 'behemoth', 'mindreaver']) {
          const s = w.map.starts[t];
          spawnUnit(w, t, kind, s.x + (rng() - 0.5) * 16, s.y + (rng() - 0.5) * 16);
        }
      }
      for (let n = 0; n < 3; n++) poke();
      w.step();
      w.events.length = 0;
      if (i % 50 === 0) invariants(w, `seed ${seed} tick ${w.tick}`);
    }
    invariants(w, `seed ${seed} end`);
  }, 30000);
});
