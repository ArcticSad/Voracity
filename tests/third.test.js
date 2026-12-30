import { describe, it, expect } from 'vitest';
import { flatWorld } from './helpers.js';
import { World } from '../src/sim/world.js';
import { newRun, battleConfig, dailyOf, claimReward, sell, sellPrice, costOf, strikePrice, enterRegion, available, completeRegion } from '../src/meta/run.js';
import { spawnUnit } from '../src/sim/units.js';
import { damageUnit, killUnit } from '../src/sim/combat.js';
import { recompute, add, mul } from '../src/sim/mods.js';
import { CHAMPIONS, CHAMPION } from '../src/config/champions.js';
import { MEMORY } from '../src/config/memory.js';
import { PLASMIDS, PRICES } from '../src/config/plasmids.js';
import { VOWS, VOW_PRICE } from '../src/config/vows.js';
import { RI } from '../src/config/resources.js';
import { traitsOf } from '../src/config/boons.js';
const world = (...boons) => flatWorld({ hazards: false, omens: false, boons: [boons, []] });
const foe = { team: 1, kind: 'x' };

import { EVENT_BY_ID } from '../src/config/events.js';

describe('third generation evolutions', () => {
  it('Standing Stone rewards standing still', () => {
    const w = world('standing_stone'), u = spawnUnit(w, 0, 'behemoth', 40, 40);
    w.time = 100; u.movedAt = 99.5;
    const moving = damageUnit(w, u, 60, foe); u.movedAt = 90;
    expect(damageUnit(w, u, 60, foe)).toBeLessThan(moving * 0.8);
  });
  it('Mercy Gene bites the wounded harder', () => {
    const w = world('coup_de_grace'), a = spawnUnit(w, 0, 'ravager', 40, 40), u = spawnUnit(w, 1, 'behemoth', 41, 40);
    const whole = damageUnit(w, u, 40, a); u.hp = u.maxHp * 0.3;
    expect(damageUnit(w, u, 40, a)).toBeGreaterThan(whole * 1.3);
  });
  it('Ossuary and Grief Reflex answer a death', () => {
    const w = world('ossuary', 'grief_reflex'), u = spawnUnit(w, 0, 'skitter', 40, 40), near = spawnUnit(w, 0, 'skitter', 42, 40), far = spawnUnit(w, 0, 'skitter', 60, 40), had = w.teams[0].pool[RI.calcite];
    killUnit(w, u, foe);
    expect(w.teams[0].pool[RI.calcite]).toBe(had + 4);
    expect(near.grief).toBeGreaterThan(w.time);
    expect(far.grief ?? 0).toBe(0);
  });
  it('Native Flora is left alone by the land', () => {
    const w = world('native_flora'), a = spawnUnit(w, 0, 'ravager', 40, 40), b = spawnUnit(w, 1, 'ravager', 44, 40), land = { team: -1, kind: 'hazard' };
    expect(damageUnit(w, a, 50, land)).toBe(0);
    expect(damageUnit(w, b, 50, land)).toBeGreaterThan(0);
  });
  it('Lodestone pays psyche for Omens; Full Expression counts traits', () => {
    const w = world('lodestone'), t = w.teams[0], before = add(t, 'psyche.cap');
    t.stats.omens = 2; recompute(w, 0);
    expect(add(t, 'psyche.cap')).toBe(before + 10);
    const v = world('full_expression', 'base_pairs', 'polymerase', 'silent_mutation'), n = traitsOf(v.teams[0].boons).length;
    expect(n).toBeGreaterThan(0);
    expect(mul(v.teams[0], 'unit.hp')).toBeGreaterThanOrEqual(1 + 0.04 * n - 1e-9);
  });
  it('The Land chromosome softens hazards for its owner only', () => {
    const run = newRun(5, 'choir', ['longstain', 'shelter', 'openhand']);
    const w = new World({ ...battleConfig(run, run.nodes[0]), hazards: false, omens: false }), land = { team: -1, kind: 'hazard' };
    const a = spawnUnit(w, 0, 'behemoth', 40, 40), b = spawnUnit(w, 1, 'behemoth', 50, 40);
    expect(mul(w.teams[0], 'omen.claim')).toBeCloseTo(1.25 * mul(w.teams[1], 'omen.claim'));
    expect(damageUnit(w, a, 100, land)).toBeLessThan(damageUnit(w, b, 100, land) * 0.75);
  });
});

describe('champions', () => {
  const at = (id) => {
    const w = flatWorld({ hazards: false, omens: false, champion: { id, front: 2 } });
    w.time = 700;
    w.step();
    return { w, u: w.champion.unit };
  };
  it('every one rises large, keeps its size through a new evolution, and heads for the Heart', () => {
    for (const c of CHAMPIONS) {
      const { w, u } = at(c.id), t = w.teams[1];
      expect(u.maxHp).toBeGreaterThan(1200);
      const was = u.maxHp;
      recompute(w, t.id);
      expect(u.maxHp).toBeCloseTo(was);
      const heart = w.buildings.get(w.teams[0].heartId), far = Math.hypot(u.x - heart.cx, u.y - heart.cy);
      for (let i = 0; i < 100; i++) w.step();
      expect(Math.hypot(u.x - heart.cx, u.y - heart.cy)).toBeLessThan(far);
    }
  });
  it('pays once for its death', () => {
    const { w, u } = at('ninth_wall'), t = w.teams[0], picks = t.picks.length;
    killUnit(w, u, { team: 0, kind: 'x' });
    for (let i = 0; i < 40; i++) w.step();
    expect(t.stats.codons).toBe(CHAMPION.prize);
    expect(t.picks.length).toBe(picks + 1);
    expect(w.champion.phase).toBe('dead');
  });
});

describe('the Errant Code', () => {
  it('gains an evolution every three minutes, and nobody else does', () => {
    const count = (strains) => {
      const w = flatWorld({ hazards: false, omens: false, strains }), had = w.teams.map((t) => t.boons?.length);
      w.teams[1].kind = 'ai';
      for (const t of [181, 361, 541]) { w.time = t; for (let i = 0; i < 25; i++) w.step(); }
      return w.teams[1].boons.length - had[1];
    };
    expect(count(['choir', 'errant']) - count(['choir', 'rot'])).toBe(3);
  });
});

describe('the Grafted', () => {
  it('takes one evolution of the rival, once a battle', () => {
    const w = flatWorld({ hazards: false, omens: false, strains: ['grafted', 'rot'], boons: [[], ['thick_hide', 'caustic']] });
    for (let i = 0; i < 80; i++) w.step();
    expect(w.teams[0].boons.length).toBe(1);
    expect(['thick_hide', 'caustic']).toContain(w.teams[0].boons[0]);
  });
  it('sews a Ravager from eight lesser dead of either side, and nothing is sewn twice', () => {
    const w = flatWorld({ hazards: false, omens: false, strains: ['grafted', 'rot'] }), s = spawnUnit(w, 0, 'stitcher', 40, 40);
    const rav = () => [...w.units.values()].filter((u) => u.kind === 'ravager' && u.team === 0);
    for (let i = 0; i < 8; i++) { expect(rav().length).toBe(0); killUnit(w, spawnUnit(w, i % 2, 'skitter', 42, 40), null); }
    expect(rav().length).toBe(1);
    killUnit(w, rav()[0], null);
    expect(s.scraps).toBe(0);
    killUnit(w, spawnUnit(w, 1, 'skitter', 60, 40), null);
    expect(s.scraps).toBe(0);
  });
});

describe("today's strand", () => {
  it('is the same all day, changes with the date, and keeps the best of the day', () => {
    const a = dailyOf(new Date(2027, 0, 5, 1)), b = dailyOf(new Date(2027, 0, 5, 23)), days = Array.from({ length: 60 }, (_, i) => dailyOf(new Date(2027, 0, 1 + i)));
    expect(a).toEqual(b);
    expect(new Set(days.map((d) => d.seed)).size).toBe(60);
    expect(new Set(days.map((d) => d.strain)).size).toBe(5);
    expect(newRun(a.seed, a.strain, []).nodes).toEqual(newRun(b.seed, b.strain, []).nodes);
  });
});

describe('encounters that change the map', () => {
  const meet = (run, id, i) => { run.codons = 200; run.reward = { id: 'tale', event: EVENT_BY_ID[id], choices: EVENT_BY_ID[id].choices }; return claimReward(run, i); };
  it('silence the next champion, and only that front', () => {
    const run = newRun(5, 'choir', []), had = run.nodes.filter((n) => n.champion && n.type !== 'boss'), first = Math.min(...had.map((n) => n.layer));
    expect(had.length).toBeGreaterThan(0);
    expect(meet(run, 'champions_wetnurse', 0)).toBeTruthy();
    const left = run.nodes.filter((n) => n.champion && n.type !== 'boss');
    expect(left.map((n) => n.id)).toEqual(had.filter((n) => n.layer !== first).map((n) => n.id));
  });
  it('pay instead when there is nothing to change', () => {
    const run = newRun(5, 'choir', []);
    for (const n of run.nodes) delete n.champion;
    meet(run, 'champions_wetnurse', 0);
    expect(run.codons).toBe(200 - 55 + 40);
  });
});

describe('the Road, and selling', () => {
  it('never lets a plasmid be bought and sold at a profit', () => {
    const all = MEMORY.map((m) => m.id), run = newRun(3, 'choir', all);
    for (const p of PLASMIDS) expect(sellPrice(p.id, run), p.id).toBeLessThanOrEqual(costOf(run, Math.round(PRICES.plasmid[p.rarity] / 2)));
    run.plasmids = ['amber_bead']; const had = run.codons;
    expect(sell(run, 'amber_bead')).toEqual({ ok: true, price: sellPrice('amber_bead', run) });
    expect(run.plasmids).toEqual([]);
    expect(run.codons).toBeGreaterThan(had);
    expect(sell(run, 'amber_bead').ok).toBe(false);
  });
  it('adds a dish, a rest and a free cut, and only when remembered', () => {
    const counts = (memory, type) => new Set(Array.from({ length: 40 }, (_, s) => newRun(s + 1, 'choir', memory).nodes.filter((n) => n.type === type).map((n) => n.choices.length)).flat());
    const road = MEMORY.filter((m) => m.branch === 'road').map((m) => m.id);
    for (const type of ['rest', 'feast']) { expect([...counts([], type)]).toEqual([3]); expect([...counts(road, type)]).toEqual([4]); }
    expect(strikePrice(newRun(1, 'choir', []))).toBe(30);
    expect(strikePrice(newRun(1, 'choir', road))).toBe(0);
  });
});

describe('vows', () => {
  const swear = (id) => { const run = newRun(6, 'choir', []); run.vow = id; run.codons = 100; enterRegion(run, available(run)[0].id); return run; };
  const good = { haste: { time: 700 }, mercy: { unitsLost: 100 }, listening: { omens: 2 }, greatness: { hatchedT3: 6 }, ruin: { organsKilled: 500 }, hunger: {}, restraint: { hatched: 300 } };
  const bad = { haste: { time: 1200 }, mercy: { unitsLost: 900 }, listening: { omens: 1 }, greatness: { hatchedT3: 0 }, ruin: { organsKilled: 3 }, hunger: {}, restraint: { hatched: 900 } };
  it.each(VOWS.map((x) => [x.id, x]))('%s pays when kept, costs when broken, and is settled once', (id, x) => {
    const win = swear(id), lose = swear(id), plain = swear(undefined);
    completeRegion(win, { stats: good[id], hungers: 9 }); completeRegion(lose, { stats: bad[id], hungers: 3 }); completeRegion(plain, { stats: bad[id], hungers: 3 });
    expect(win.sworn.kept, x.say).toBe(true);
    expect(win.boons.length + win.plasmids.length + (x.effect.codons ? 1 : 0)).toBeGreaterThan(0);
    expect(lose.sworn).toMatchObject({ id, kept: false });
    expect(plain.codons - lose.codons).toBe(VOW_PRICE);
    for (const r of [win, lose]) expect(r.vow).toBeUndefined();
  });
  it('the Knotted Thread pays more and forgives', () => {
    const run = swear('ruin'), plain = swear('ruin'), lose = swear('ruin'), none = swear(undefined);
    run.plasmids = ['knotted_thread']; lose.plasmids = ['knotted_thread'];
    completeRegion(run, { stats: good.ruin }); completeRegion(plain, { stats: good.ruin });
    completeRegion(lose, { stats: bad.ruin }); completeRegion(none, { stats: bad.ruin });
    expect(run.codons - plain.codons).toBe(40);
    expect(lose.codons).toBe(none.codons);
  });
  it('are found on the road, three at a time, and can always be refused', () => {
    const stops = Array.from({ length: 60 }, (_, s) => newRun(s + 1, 'choir', []).nodes.filter((n) => n.type === 'vow')).flat();
    expect(stops.length).toBeGreaterThan(20);
    for (const n of stops) { expect(new Set(n.choices.map((c) => c.effect.vow)).size).toBe(4); expect(n.choices.at(-1).effect).toEqual({ codons: 25 }); }
  });
});
