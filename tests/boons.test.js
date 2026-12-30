import { recompute } from '../src/sim/mods.js';
// Every evolution and elite affix must change the simulation, in the direction its numbers say.
import { describe, it, expect } from 'vitest';
import { flatWorld, grow, run, ore, paint, RI } from './helpers.js';
import { spawnUnit } from '../src/sim/units.js';
import { damageUnit, killUnit, damageBuilding } from '../src/sim/combat.js';
import { killBuilding, costOf } from '../src/sim/build.js';
import { BOONS, BOON_BY_ID, rollBoons, traitsOf } from '../src/config/boons.js';
import { PLASMIDS, VIALS } from '../src/config/plasmids.js';
import { applyBoon } from '../src/sim/mods.js';
import { goalOf } from '../src/sim/milestones.js';
import { mulberry32 } from '../src/sim/util.js';
import { stepOmens } from '../src/sim/omens.js';
import { initChampion } from '../src/sim/champion.js';
import { stepThroes } from '../src/sim/throes.js';
import { AFFIXES } from '../src/config/affixes.js';
import { BUILDINGS } from '../src/config/buildings.js';
import { UNITS } from '../src/config/units.js';

// Each probe takes (make, T): make() builds a fresh world, T is the team that holds the evolution.
const solo = (w, T, kind, x, y) => spawnUnit(w, T, kind, x, y);
const order = (w, T, t, units, x, y, extra) => w.issue(T, { t, units: units.map((u) => u.id), x, y, ...extra });
const until = (w, done, max = 2000) => { let n = 0; while (!done() && n < max) { w.step(); n++; } return n; };
/** Push a team's Heart into its throes. */
const throe = (w, team) => {
  const heart = w.buildings.get(w.teams[team].heartId), old = new Set(w.units.keys());
  heart.hp = heart.maxHp * 0.6;
  stepThroes(w);
  const brood = [...w.units.values()].filter((u) => !old.has(u.id));
  return { heart, born: brood.length, health: brood.reduce((s, u) => s + u.hp, 0) };
};
/** A sturdy enemy organ in open ground, and a body ordered to attack it. */
function duel(make, T, kind, from = 27) {
  const w = make(), target = grow(w, 'synapse', 34, 31, {}, 1 - T);
  target.hp = target.maxHp = 1e6;
  const u = solo(w, T, kind, UNITS[kind].range > 2 ? from : 32.5, 32);
  order(w, T, 'attack', [u], 0, 0, { target: target.id });
  return { w, u, target };
}
const firstHit = (make, T, kind) => {
  const { w, target } = duel(make, T, kind);
  until(w, () => target.hp < 1e6);
  return 1e6 - target.hp;
};
const reload = (make, T, kind) => {
  const { w, u } = duel(make, T, kind);
  let shots = 0, first = 0;
  return until(w, () => {
    if (u.atk === 1 && ++shots === 1) first = w.tick;
    return shots === 8;
  }) - first;
};
const distance = (make, T, kind) => {
  const w = make(), u = solo(w, T, kind, 24, 32);
  order(w, T, 'move', [u], 60, 32);
  run(w, 3);
  return u.x - 24;
};
/** How far from the target's edge the body stops to work. */
const reach = (make, T, kind) => {
  if (UNITS[kind].heal) {
    const w = make(), ally = solo(w, T, 'ravager', 40, 32), u = solo(w, T, kind, 33, 32);
    ally.hp = 1;
    order(w, T, 'hold', [ally]);
    run(w, 10);
    return Math.hypot(ally.x - u.x, ally.y - u.y);
  }
  const { w, u, target } = duel(make, T, kind, 15);
  until(w, () => target.hp < 1e6);
  return 34 - u.x;
};
const turretHit = (make, T, gap) => {
  const w = make();
  grow(w, 'spine', 30, 31, {}, T);
  const foe = grow(w, 'synapse', 32 + gap, 31, {}, 1 - T);
  foe.hp = foe.maxHp = 1e6;
  run(w, 1.5);
  return 1e6 - foe.hp;
};
const firstShot = (make, T) => {
  const w = make();
  grow(w, 'spine', 30, 31, {}, T);
  const foe = grow(w, 'synapse', 36, 31, {}, 1 - T);
  foe.hp = foe.maxHp = 1e6;
  until(w, () => foe.hp < 1e6);
  return 1e6 - foe.hp;
};

const MODS = {
  'build.cost': (make, T) => costOf(make(), T, 'gizzard').biomass,
  'build.hp': (make, T) => grow(make(), 'synapse', 30, 30, {}, T).maxHp,
  'build.time': (make, T) => {
    const w = make(), b = grow(w, 'synapse', 30, 30, { done: false }, T);
    return until(w, () => b.progress >= 1);
  },
  'extract.rate': (make, T) => {
    const w = make();
    ore(w, 30, 30, 2, 1);
    const b = grow(w, 'gnawer', 30, 30, {}, T);
    for (let i = 0; i < 600; i++) { w.step(); b.inv.fill(0); }
    return w.teams[T].stats.extracted;
  },
  'refine.rate': (make, T) => refined(make, T),
  'hatch.time': (make, T) => {
    const w = make(), b = grow(w, 'broodpit', 30, 30, {}, T);
    b.inv[RI.biomass] = 24;
    return until(w, () => w.teams[T].stats.hatched >= 1);
  },
  'vein.speed': (make, T) => {
    const w = make();
    for (let x = 20; x < 44; x++) grow(w, 'vein', x, 32, { rot: 0 }, T);
    w.lists.vein[0].items.push({ r: 0, p: 0, from: 0, k: 0 });
    run(w, 1);
    const b = w.lists.vein.find((v) => v.items.length);
    return b.x + b.items[0].p;
  },
  'hazard.dmg': (make, T) => { const w = make(); return damageUnit(w, solo(w, T, 'behemoth', 30, 30), 100, { team: -1, kind: 'hazard' }); },
  'omen.claim': (make, T) => {
    const w = make();
    w.omens = { active: { id: 'x', x: 32, y: 32, r: 3, phase: 'open', left: 99, claim: 0, by: T } };
    solo(w, T, 'ravager', 32, 32);
    stepOmens(w, 0.05);
    return w.omens.active.claim;
  },
  'creep.radius': (make, T) => { const w = make(); run(w, 60); return w.teams[T].stats.creepTiles; },
  'turret.dmg': firstShot,
  'turret.range': (make, T) => [6, 7, 8, 9, 10, 11].filter((g) => turretHit(make, T, g) > 0).length,
  'heal.rate': (make, T) => {
    const w = make(), ally = solo(w, T, 'behemoth', 33, 32);
    solo(w, T, 'weaver', 30, 32);
    ally.hp = 1;
    run(w, 3);
    return ally.hp;
  },
};
function refined(make, T) {
  const w = make(), b = grow(w, 'gizzard', 30, 30, {}, T);
  for (let i = 0; i < 1200; i++) {
    b.inv[RI.biomass] = 3; b.inv[RI.calcite] = 6; b.inv[RI.chitin] = 0;
    w.step();
  }
  return w.teams[T].stats.produced[RI.chitin];
}
const UNIT_PROBE = {
  hp: (make, T, kind) => solo(make(), T, kind, 30, 30).maxHp,
  dmg: firstHit, cd: reload, speed: distance, range: reach,
};
// generic "unit.*" keys are measured on one representative body
const SAMPLE = { hp: 'skitter', dmg: 'ravager', cd: 'ravager', speed: 'skitter', range: 'quill' };

const REFINER = { gizzard: [30, 'chitin'], cortex: [30, 'neurogel'], bilevat: [30, 'acid'], helix: [60, 'strand'] };
const HATCHER = { t1: ['broodpit', 'skitter'], t2: ['warden', 'ravager'], t3: ['crucible', 'behemoth'], ravager: ['warden', 'ravager'] };
function groupProbe(group, what) {
  if (group === 'refine' && REFINER[what]) return (make, T) => {
    const w = make(), b = grow(w, what, 30, 30, {}, T), [secs, out] = REFINER[what];
    for (let i = 0; i < secs * 20; i++) { for (const r in BUILDINGS[what].recipe.in) b.inv[RI[r]] = 30; b.inv[RI[out]] = 0; w.step(); }
    return w.teams[T].stats.produced[RI[out]];
  };
  if (group === 'hatch' && HATCHER[what]) return (make, T) => {
    const [kind, unit] = HATCHER[what], w = make(), b = grow(w, kind, 30, 30, {}, T);
    b.make = unit;
    for (const r in UNITS[unit].cost) b.inv[RI[r]] = UNITS[unit].cost[r];
    return until(w, () => w.teams[T].stats.hatched >= 1);
  };
  if (group === 'extract') return (make, T) => {
    const w = make();
    ore(w, 30, 30, 2, RI[what] + 1);
    const b = grow(w, 'gnawer', 30, 30, {}, T);
    for (let i = 0; i < 600; i++) { w.step(); b.inv.fill(0); }
    return w.teams[T].stats.extracted;
  };
  if (what === 'organhp') return (make, T) => (group === 'heart' ? (() => { const w = make(); return w.buildings.get(w.teams[T].heartId).maxHp; })() : grow(make(), group, 30, 30, {}, T).maxHp);
  if (group === 'heart' && what === 'regen') return (make, T) => { const w = make(), h = w.buildings.get(w.teams[T].heartId); h.hp = 100; run(w, 5); return h.hp; };
  if (group === 'power') return (make, T) => { const w = make(); applyBoon(w, T, 'sunder'); w.issue(T, { t: 'power', id: 'quake', x: 30, y: 30 }); w.step(); return w.teams[T].powers.find((p) => p.id === 'quake').cd; };
  if (group === 'siege') return (make, T) => firstHit(make, T, 'ravager');
  return null;
}
function modProbe(key) {
  if (MODS[key]) return MODS[key];
  const [kind, stat] = key.split('.');
  const group = groupProbe(kind, stat);
  if (group) return group;
  if ((kind !== 'unit' && !UNITS[kind]) || !UNIT_PROBE[stat]) return null;
  return (make, T) => UNIT_PROBE[stat](make, T, kind === 'unit' ? SAMPLE[stat] : kind);
}
function addProbe(key) {
  if (key === 'psyche.cap') return (make, T) => { const w = make(); w.step(); return w.teams[T].psycheCap; };
  if (key === 'heart.income') return (make, T) => { const w = make(); w.teams[T].pool[RI.biomass] = 0; run(w, 5); return w.teams[T].pool[RI.biomass]; };
  if (key === 'champion.prize') return (make) => {
    const w = make(); initChampion(w, { id: 'ash_king', front: 1 }); w.champion.at = 0;
    run(w, 1); killUnit(w, w.champion.unit, null); run(w, 1);
    return w.teams[0].stats.codons;
  };
  if (key === 'champion.late') return (make) => {
    const w = make(); initChampion(w, { id: 'ash_king', front: 1 }); w.champion.at = 1;
    for (let t = 1; t < 400; t += 10) { w.time = t; w.step(); if (w.champion.unit) return t; }
    return 400;
  };
  const [kind, stat] = key.split('.');
  if (stat !== 'armor') return null;
  // damage turned aside
  return (make, T) => 40 - damageUnit(make(), solo(make(), T, kind === 'unit' ? 'skitter' : kind, 30, 30), 40, null);
}

// Flags and powers: each probe returns a number that must be larger with the evolution than without.
const FLAGS = {
  immune: (make, T) => {
    const w = make(), u = solo(w, T, 'behemoth', 30, 30);
    for (let i = 0; i < 10; i++) killUnit(w, solo(w, 1 - T, 'ravager', 31, 30), u);
    return -damageUnit(w, u, 60, { team: 1 - T, kind: 'ravager' });
  },
  bottleneck: (make, T) => {
    const w = make(), a = solo(w, T, 'ravager', 30, 30), u = solo(w, 1 - T, 'behemoth', 50, 50);
    run(w, 2);
    return damageUnit(w, u, 40, a) - damageUnit(w, a, 40, u);
  },
  drift: (make, T) => { const w = make(); w.time = 1; run(w, 2); w.time = 130; run(w, 2); return Object.values(w.teams[T].mods.mul).reduce((s, v) => s + v - 1, 0); },
  samples: (make, T) => {
    const w = make(), u = solo(w, T, 'behemoth', 30, 30), had = w.teams[T].pool[RI.strand];
    for (let i = 0; i < 20; i++) killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u);
    return w.teams[T].pool[RI.strand] - had;
  },
  scarred: (make, T) => {
    const w = make(), a = solo(w, T, 'ravager', 30, 30), u = solo(w, 1 - T, 'behemoth', 31, 30);
    damageUnit(w, a, a.maxHp * 0.7, u, { pierceArmor: true }); a.hp = a.maxHp;
    return damageUnit(w, u, 40, a);
  },
  firstborn: (make, T) => {
    const w = make(), b = grow(w, 'broodpit', 30, 30, {}, T);
    for (let i = 0; i < 2000; i++) { b.inv[RI.biomass] = 24; w.step(); const u = [...w.units.values()].find((x) => x.team === T); if (u) return u.maxHp; }
    return 0;
  },
  letters: (make, T) => {
    const w = make(), u = solo(w, T, 'behemoth', 30, 30);
    for (let i = 0; i < 400; i++) killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u);
    const n = w.teams[T].stats.codons ?? 0;
    expect(n).toBeLessThanOrEqual(30);
    return n;
  },
  directed: (make, T) => { const w = make(); run(w, 2); w.time = 365; run(w, 2); return (w.teams[T].picks?.length ?? 0) + (w.teams[T].pending?.length ?? 0) + w.teams[T].boons.length; },
  avenge: (make, T) => {
    const w = make(), a = solo(w, T, 'skitter', 30, 30), b = solo(w, T, 'skitter', 32, 30);
    killUnit(w, a, { team: 1 - T, kind: 'x' });
    return b.grief ?? 0;
  },
  stonestill: (make, T) => {
    const w = make(), u = solo(w, T, 'behemoth', 30, 30);
    w.time = 100; u.movedAt = 90;
    return -damageUnit(w, u, 60, { team: 1 - T, kind: 'x' });
  },
  mercy: (make, T) => {
    const w = make(), a = solo(w, T, 'ravager', 30, 30), u = solo(w, 1 - T, 'behemoth', 31, 30);
    u.hp = u.maxHp * 0.3;
    return damageUnit(w, u, 40, a);
  },
  lodestone: (make, T) => {
    const w = make();
    w.teams[T].stats.omens = 2;
    recompute(w, T);
    return w.teams[T].mods.add['psyche.cap'] ?? 0;
  },
  ossuary: (make, T) => {
    const w = make(), u = solo(w, T, 'skitter', 30, 30), had = w.teams[T].pool[RI.calcite];
    killUnit(w, u, { team: 1 - T, kind: 'x' });
    return w.teams[T].pool[RI.calcite] - had;
  },
  native: (make, T) => {
    const w = make(), u = solo(w, T, 'ravager', 30, 30);
    return -damageUnit(w, u, 50, { team: -1, kind: 'hazard' });
  },
  expressed: (make, T) => {
    const w = make(), t = w.teams[T];
    t.boons = [...t.boons, 'base_pairs', 'polymerase', 'silent_mutation'];
    recompute(w, T);
    return solo(w, T, 'skitter', 30, 30).maxHp;
  },
  symbiosis: refined,
  twinbirth: (make, T) => {
    const w = make(), b = grow(w, 'broodpit', 30, 30, {}, T);
    for (let i = 0; i < 2000; i++) {
      b.inv[RI.biomass] = 24;
      w.step();
      for (const u of [...w.units.values()]) killUnit(w, u, null);
    }
    return w.teams[T].stats.hatched;
  },
  scavenger: (make, T) => {
    const w = make(), foe = grow(w, 'gizzard', 30, 30, {}, 1 - T), before = w.teams[T].pool[RI.biomass];
    killBuilding(w, foe, T);
    return w.teams[T].pool[RI.biomass] - before;
  },
  overgrowth: (make, T) => {
    const w = make();
    paint(w, 26, 26, 38, 38, 1 - T);
    killBuilding(w, grow(w, 'gizzard', 30, 30, {}, 1 - T), T);
    return w.creep.reduce((n, o, i) => n + (o === T + 1 && i % 64 >= 30 && i % 64 < 33 && ((i / 64) | 0) >= 30 && ((i / 64) | 0) < 33 ? 1 : 0), 0);
  },
  phoenixheart: (make, T) => {
    const w = make(), h = w.buildings.get(w.teams[T].heartId);
    killBuilding(w, h, 1 - T);
    return h.dead ? 0 : h.hp;
  },
  thirdeye: (make, T) => {
    const w = make();
    w.teams[T].stats.delivered[RI.biomass] = 1e4;
    run(w, 0.5);
    return w.teams[T].picks[0].length;
  },
  bloodtithe: (make, T) => {
    const w = make(), u = solo(w, T, 'skitter', 30, 30), before = w.teams[T].pool[RI.biomass];
    killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u);
    return w.teams[T].pool[RI.biomass] - before;
  },
  cannibal: (make, T) => {
    const w = make(), u = solo(w, T, 'ravager', 30, 30);
    u.hp = 10;
    killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u);
    return u.hp;
  },
  volatile: (make, T) => {
    const w = make(), u = solo(w, T, 'skitter', 30, 30), foe = solo(w, 1 - T, 'ravager', 30.8, 30);
    w.step();
    const before = foe.hp;
    u.x = foe.x - 0.5; u.y = foe.y;
    damageUnit(w, u, 1e4, null);
    return before - foe.hp;
  },
  mirecreep: (make, T) => {
    const w = make();
    paint(w, 20, 26, 50, 38, T);
    const u = solo(w, 1 - T, 'skitter', 24, 32);
    order(w, 1 - T, 'move', [u], 60, 32);
    run(w, 3);
    return 100 - u.x; // ground lost
  },
  corrosive: (make, T) => {
    const w = make(), foe = solo(w, 1 - T, 'behemoth', 34, 32);
    solo(w, T, 'quill', 30, 32);
    order(w, 1 - T, 'hold', [foe]);
    until(w, () => foe.hp < foe.maxHp);
    run(w, 1);
    return foe.dot > 0 ? foe.maxHp - foe.hp : 0;
  },
  thorns: (make, T) => {
    const { w, u } = duel(make, 1 - T, 'ravager');
    run(w, 6);
    return u.maxHp - u.hp;
  },
  regrowth: (make, T) => {
    const w = make(), u = solo(w, T, 'ravager', 30, 30);
    u.hp = 10;
    run(w, 8);
    return u.hp;
  },
  splitter: (make, T) => {
    const w = make();
    damageUnit(w, solo(w, T, 'ravager', 30, 30), 1e4, null);
    return w.units.size;
  },
  frenzy: (make, T) => {
    const { w, u, target } = duel(make, T, 'ravager');
    u.hp = u.maxHp * 0.2;
    run(w, 12);
    return 1e6 - target.hp;
  },
  lifesteal: (make, T) => {
    const { w, u } = duel(make, T, 'stinger', 31);
    u.hp = 10;
    run(w, 6);
    return u.hp;
  },
  homecreep: (make, T) => {
    const { w, target } = duel(make, T, 'ravager');
    paint(w, 26, 26, 38, 38, T);
    until(w, () => target.hp < 1e6);
    return 1e6 - target.hp;
  },
  longspine: (make, T) => {
    const w = make(), a = solo(w, 1 - T, 'ravager', 34, 32), back = solo(w, 1 - T, 'ravager', 35.3, 32);
    const u = solo(w, T, 'quill', 30, 32);
    order(w, 1 - T, 'hold', [a, back]);
    order(w, T, 'attack', [u], 0, 0, { target: a.id });
    run(w, 3);
    return back.maxHp - back.hp;
  },
  refrain: (make, T) => {
    const w = make();
    solo(w, T, 'cantor', 30, 30);
    const far = solo(w, T, 'skitter', 36, 30);
    order(w, T, 'hold', [far]);
    w.step();
    return far.songT > 0 ? 1 : 0;
  },
  perennial: (make, T) => {
    const w = make(), s = solo(w, T, 'sower', 30.5, 30.5);
    w.step();
    w.units.delete(s.id);
    run(w, 60);
    return w.creep[30 * 64 + 30];
  },
  taproot: (make, T) => {
    const w = make(), s = solo(w, T, 'sower', 30, 30), ally = solo(w, T, 'behemoth', 33, 30);
    ally.hp = 1;
    w.issue(T, { t: 'root', units: [s.id] });
    run(w, 5);
    return ally.hp;
  },
  unheard: (make, T) => {
    const w = make(), h = solo(w, T, 'hollow', 30, 30), foe = solo(w, 1 - T, 'weaver', 33, 30);
    order(w, T, 'hold', [h]);
    order(w, 1 - T, 'hold', [foe]);
    w.step();
    return h.spotted ? 0 : 1;
  },
  cleancut: (make, T) => firstHit(make, T, 'hollow'),
  selection: (make, T) => {
    const w = make(), u = solo(w, T, 'ravager', 30, 30);
    for (let i = 0; i < 3; i++) killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u);
    return damageUnit(w, solo(w, 1 - T, 'behemoth', 31, 30), 40, u);
  },
  mitosis: (make, T) => { const w = make(); order(w, T, 'hold', [solo(w, T, 'skitter', 30, 30)]); run(w, 46); return w.units.size; },
  telomere: (make, T) => { const w = make(), u = solo(w, T, 'ravager', 30, 30); damageUnit(w, u, 1e4, null); return w.units.size; },
  contagion: (make, T) => {
    const w = make(), u = solo(w, T, 'ravager', 30, 30), a = solo(w, 1 - T, 'skitter', 31, 30), b = solo(w, 1 - T, 'behemoth', 31.6, 30);
    w.step();
    const before = b.hp;
    damageUnit(w, a, 1e4, u);
    return before - b.hp;
  },
  codebreaker: (make, T) => {
    const w = make(), h = w.buildings.get(w.teams[1 - T].heartId), u = solo(w, T, 'ravager', 30, 30), before = h.hp;
    damageBuilding(w, h, 200, u);
    return before - h.hp;
  },
  quickstudy: (make, T) => 1e4 - goalOf(make().teams[T], { goal: 100 }),
  transfer: (make, T) => { const w = make(); w.teams[1 - T].boons.push('thick_hide'); w.teams[T].stats.organsKilled = 12; run(w, 1); return w.teams[T].boons.filter((x) => x === 'thick_hide').length; },
  livingsoil: (make, T) => {
    const w = make(), u = solo(w, T, 'behemoth', 30, 30);
    paint(w, 26, 26, 38, 38, T);
    u.hp = 10; u.lastHit = 1e9;
    run(w, 3);
    return u.hp;
  },
  perfectcopy: (make, T) => {
    const w = make(), b = grow(w, 'broodpit', 30, 30, {}, T);
    for (let i = 0; i < 4000; i++) { b.inv[RI.biomass] = 24; w.step(); for (const u of [...w.units.values()]) killUnit(w, u, null); }
    return w.teams[T].stats.hatched;
  },
  junkdna: (make, T) => solo(make(), T, 'skitter', 30, 30).maxHp,
  founder: (make, T) => solo(make(), T, 'skitter', 30, 30).maxHp,
  budding: (make, T) => { const w = make(); w.teams[T].pool.fill(3000); paint(w, 28, 28, 36, 36, T); const n = w.units.size; w.issue(T, { t: 'build', kind: 'synapse', x: 30, y: 30 }); run(w, 60); return w.units.size - n; },
  acidblood: (make, T) => { const w = make(), foe = solo(w, 1 - T, 'ravager', 30, 30); damageUnit(w, solo(w, T, 'behemoth', 31, 30), 10, foe); return foe.maxHp - foe.hp; },
  reef: (make, T) => { const w = make(), b = grow(w, 'synapse', 30, 30, {}, T); b.hp = 10; run(w, 5); return b.hp; },
  numbing: (make, T) => { const w = make(), foe = solo(w, 1 - T, 'behemoth', 31, 30); damageUnit(w, foe, 10, solo(w, T, 'ravager', 30, 30)); return foe.slow; },
  venomground: (make, T) => { const w = make(); paint(w, 26, 26, 38, 38, T); const foe = solo(w, 1 - T, 'behemoth', 31, 30); order(w, 1 - T, 'hold', [foe]); run(w, 4); return foe.maxHp - foe.hp; },
  insight: (make, T) => { const w = make(); w.teams[T].picks = [['quick_clutch']]; const before = w.teams[T].pool[RI.neurogel]; w.issue(T, { t: 'pick', boon: 'quick_clutch' }); w.step(); return w.teams[T].pool[RI.neurogel] - before; },
  rattle: (make, T) => { const w = make(); return throe(w, T).born; },
  rigor: (make, T) => { const w = make(); return throe(w, T).heart.clenchUntil; },
  stillbirth: (make, T) => { const w = make(); return -throe(w, 1 - T).health; },
  midwife: (make, T) => { const w = make(); return -throe(w, 1 - T).born; },
  needle: (make, T) => { const w = make(); solo(w, T, 'stitcher', 30, 30); for (let i = 0; i < 6; i++) killUnit(w, solo(w, 1 - T, 'skitter', 39, 30), null); return w.teams[T].stats.sewn ?? 0; },
  spareparts: (make, T) => { const w = make(); solo(w, T, 'stitcher', 30, 30); for (let i = 0; i < 8; i++) killUnit(w, solo(w, 1 - T, 'skitter', 32, 30), null); return [...w.units.values()].filter((u) => u.team === T).length; },
  openbook: (make, T) => { const w = make(), u = solo(w, T, 'changeling', 30, 30); for (let i = 0; i < 20; i++) killUnit(w, solo(w, 1 - T, 'skitter', 31, 30), u); return u.pages; },
  testament: (make, T) => { const w = make(), u = solo(w, T, 'changeling', 30, 30), kin = solo(w, T, 'changeling', 32, 30); u.pages = 6; killUnit(w, u, null); return kin.pages ?? 0; },
  menagerie: (make, T) => firstHit(() => { const w = make(); w.teams[T].plasmids.push('one', 'two'); recompute(w, T); return w; }, T, 'ravager'),
  polyploid: (make, T) => { const w = make(); applyBoon(w, T, 'thick_hide'); return solo(w, T, 'skitter', 30, 30).maxHp; },
  recombine: (make, T) => {
    const t = make().teams[T];
    return Array.from({ length: 300 }, (_, i) => rollBoons(mulberry32(i + 1), t, 3)).flat().filter((id) => BOON_BY_ID[id].rarity !== 'common').length;
  },
  genesis: (make, T) => {
    const w = make(), b = grow(w, 'crucible', 30, 30, {}, T), u = solo(w, T, 'skitter', 40, 30);
    b.make = 'behemoth';
    u.hp = 1;
    for (const r in UNITS.behemoth.cost) b.inv[RI[r]] = UNITS.behemoth.cost[r];
    until(w, () => w.teams[T].stats.hatched >= 1);
    return u.hp;
  },
  atavism: (make, T) => { const w = make(); damageUnit(w, solo(w, T, 'behemoth', 30, 30), 1e5, null); return w.units.size; },
  secondstrand: (make, T) => { const w = make(); w.teams[T].picks = [['thick_hide']]; w.runCommand(T, { t: 'pick', boon: 'thick_hide' }); return w.teams[T].boons.length; },
  venomground: (make, T) => {
    const w = make();
    paint(w, 26, 26, 38, 38, T);
    const u = solo(w, 1 - T, 'behemoth', 32, 32);
    order(w, 1 - T, 'hold', [u]);
    run(w, 3);
    return u.maxHp - u.hp;
  },
};
const cast = (make, T, id, measure) => {
  const w = make(), foe = solo(w, 1 - T, 'behemoth', 33, 32), mine = solo(w, T, 'skitter', 29, 32);
  order(w, 1 - T, 'hold', [foe]);
  w.issue(T, { t: 'power', id, x: 31, y: 32 });
  w.step();
  run(w, 1);
  return measure(w, foe, mine);
};
const POWER = {
  rage: (make, T) => cast(make, T, 'rage', (w, foe, mine) => mine.rageT || 0),
  miasma: (make, T) => cast(make, T, 'miasma', (w, foe) => foe.maxHp - foe.hp),
  quake: (make, T) => cast(make, T, 'quake', (w, foe) => foe.stunT || 0),
  spawnrain: (make, T) => cast(make, T, 'spawnrain', (w) => [...w.units.values()].filter((u) => u.team === T).length),
};

Object.assign(POWER, {
  stasis: (make, T) => cast(make, T, 'stasis', (w, foe) => foe.stunT || 0),
  graft: (make, T) => { const w = make(), u = solo(w, T, 'behemoth', 31, 32); u.hp = 10; w.issue(T, { t: 'power', id: 'graft', x: 31, y: 32 }); w.step(); return u.hp; },
  unravel: (make, T) => { const w = make(), b = grow(w, 'synapse', 30, 30, {}, 1 - T); b.hp = b.maxHp = 5000; w.issue(T, { t: 'power', id: 'unravel', x: 31, y: 31 }); w.step(); return 5000 - b.hp; },
  replicate: (make, T) => { const w = make(); for (let i = 0; i < 3; i++) solo(w, T, 'ravager', 30 + i, 32); w.step(); w.issue(T, { t: 'power', id: 'replicate', x: 31, y: 32 }); w.step(); return w.units.size; },
});

const base = () => flatWorld();

function check(src, make, T) {
  for (const [key, v] of Object.entries(src.mods)) {
    const probe = modProbe(key);
    expect(probe, `no probe for mod ${key}`).toBeTruthy();
    const diff = probe(make, T) - probe(base, T);
    expect(Math.sign(diff), `${src.id} ${key} x${v} moved by ${diff}`).toBe(Math.sign(v - 1));
  }
  for (const [key, v] of Object.entries(src.adds)) {
    const probe = addProbe(key);
    expect(probe, `no probe for add ${key}`).toBeTruthy();
    const diff = probe(make, T) - probe(base, T);
    expect(Math.sign(diff), `${src.id} ${key} ${v} moved by ${diff}`).toBe(Math.sign(v));
  }
  for (const flag of src.flags) {
    expect(FLAGS[flag], `no probe for flag ${flag}`).toBeTruthy();
    expect(FLAGS[flag](make, T), `${src.id} flag ${flag}`).toBeGreaterThan(FLAGS[flag](base, T));
  }
  if (src.power) expect(POWER[src.power](make, T), `${src.id} power ${src.power}`).toBeGreaterThan(POWER[src.power](base, T));
}

describe('evolutions change the simulation', () => {
  it.each(BOONS.map((b) => [b.id, b]))('%s', (id, boon) => {
    check(boon, () => flatWorld({ boons: [[id], []] }), 0);
  });
});

describe('plasmids and vials change the simulation', () => {
  it.each(PLASMIDS.map((p) => [p.id, { plasmids: [p.id] }, p]).concat(VIALS.map((v) => [v.id, { vials: [v.id] }, v])))('%s', (id, opts, item) => {
    check(item, () => flatWorld(opts), 0);
    const does = ['mods', 'adds', 'start', 'units', 'organs', 'run'].some((k) => Object.keys(item[k] ?? {}).length) || item.flags.length;
    expect(does).toBeTruthy();
  });
  it('a dominant allele brings traits one evolution sooner', () => {
    expect(traitsOf(['fat_roots', 'fast_veins']).length).toBe(0);
    expect(traitsOf(['fat_roots', 'fast_veins', 'dominant_allele']).map((t) => t.name)).toEqual(['Fertile']);
  });
});

describe('affixes change the simulation', () => {
  it.each(AFFIXES.map((a) => [a.id, a]))('%s', (id, affix) => {
    const make = () => flatWorld({ affixes: [id] });
    check(affix, make, 1);
    const w = make(), plain = base();
    const count = (world, list, kind) => [...world[list].values()].filter((e) => e.team === 1 && e.kind === kind).length;
    for (const [kind, n] of Object.entries(affix.organs)) {
      expect(BUILDINGS[kind]).toBeTruthy();
      expect(count(w, 'buildings', kind) - count(plain, 'buildings', kind)).toBe(n);
    }
    for (const [kind, n] of Object.entries(affix.units)) expect(count(w, 'units', kind)).toBe(n);
    // flatWorld fills the pools afterwards, so compare untouched worlds for starting stores
    for (const [res, n] of Object.entries(affix.start)) {
      const rich = new w.constructor({ map: plain.map, size: 64, aiTeams: [], affixes: [id] });
      const poor = new w.constructor({ map: base().map, size: 64, aiTeams: [] });
      expect(rich.teams[1].pool[RI[res]] - poor.teams[1].pool[RI[res]]).toBe(n);
    }
  });
});
