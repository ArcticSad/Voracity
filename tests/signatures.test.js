import { describe, it, expect } from 'vitest';
import { flatWorld, grow, run, paint } from './helpers.js';
import { spawnUnit } from '../src/sim/units.js';
import { canSee, killUnit } from '../src/sim/combat.js';
import { recompute } from '../src/sim/mods.js';
import { rollBoons, BOON_BY_ID } from '../src/config/boons.js';
import { mulberry32 } from '../src/sim/util.js';

const make = (strain, opts = {}) => flatWorld({ strains: [strain, 'rot'], hazards: false, ...opts });
const at = (w, team, kind, x, y) => spawnUnit(w, team, kind, x, y);
const hold = (w, team, ...u) => w.issue(team, { t: 'hold', units: u.map((v) => v.id) });
const creepAt = (w, x, y) => w.creep[Math.floor(y) * w.W + Math.floor(x)];

describe('strain filter', () => {
  it('lets only the owning strain hatch a signature creature', () => {
    for (const [strain, mine] of [['choir', 'cantor'], ['bloomkin', 'sower'], ['silence', 'hollow'], ['unwritten', 'changeling'], ['grafted', 'stitcher']]) {
      const w = make(strain);
      const den = grow(w, 'warden', 20, 8);
      for (const kind of ['cantor', 'sower', 'hollow', 'changeling', 'stitcher']) {
        w.runCommand(0, { t: 'make', id: den.id, unit: null });
        w.runCommand(0, { t: 'make', id: den.id, unit: kind });
        expect(den.make).toBe(kind === mine ? kind : null);
      }
    }
  });
  it('rolls a creature boon only for its strain', () => {
    for (const strain of ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted', 'rot']) {
      const rng = mulberry32(5), seen = new Set();
      for (let i = 0; i < 1500; i++) for (const id of rollBoons(rng, { boons: [], strain }, 3)) if (BOON_BY_ID[id].strain) seen.add(BOON_BY_ID[id].strain);
      expect([...seen]).toEqual(strain === 'rot' ? [] : [strain]);
    }
  });
});

describe('Cantor', () => {
  it('quickens allies within 5 only', () => {
    const w = make('choir');
    at(w, 0, 'cantor', 30, 30);
    const near = at(w, 0, 'skitter', 33, 30), far = at(w, 0, 'skitter', 30, 40);
    w.issue(0, { t: 'move', units: [near.id], x: 33, y: 20 });
    w.issue(0, { t: 'move', units: [far.id], x: 30, y: 55 });
    run(w, 0.2);
    expect(near.songT).toBeGreaterThan(0);
    expect(far.songT ?? 0).toBeLessThanOrEqual(0);
    run(w, 0.5);
    expect(Math.hypot(near.vx, near.vy) / Math.hypot(far.vx, far.vy)).toBeCloseTo(1.1, 1);
  });
  it('shouts a cone every 6s that wounds and slows, sparing those behind', () => {
    const w = make('choir');
    const c = at(w, 0, 'cantor', 30, 30);
    const a = at(w, 1, 'ravager', 33, 30), b = at(w, 1, 'ravager', 33.2, 31.2), behind = at(w, 1, 'ravager', 26, 30);
    a.hp = b.hp = behind.hp = a.maxHp = b.maxHp = behind.maxHp = 1000;
    hold(w, 0, c); hold(w, 1, a, b, behind);
    const shouts = [];
    for (let i = 0; i < 20 * 13; i++) { w.step(); for (const e of w.events.splice(0)) if (e.type === 'shout') shouts.push(w.time); }
    expect(shouts.length).toBe(3);
    expect(shouts[1] - shouts[0]).toBeCloseTo(6, 0);
    expect(1000 - a.hp).toBeCloseTo(3 * 15); // 18 less 3 armour
    expect(b.hp).toBeLessThan(1000);
    expect(behind.hp).toBe(1000);
  });
});

describe('Sower', () => {
  it('leaves creep behind that fades after about 40s', () => {
    const w = make('bloomkin');
    const s = at(w, 0, 'sower', 30.5, 30.5);
    w.issue(0, { t: 'move', units: [s.id], x: 40.5, y: 30.5 });
    run(w, 8);
    expect(creepAt(w, 32.5, 30.5)).toBe(1);
    w.units.delete(s.id);
    run(w, 25);
    expect(creepAt(w, 32.5, 30.5)).toBe(1);
    run(w, 25);
    expect(creepAt(w, 32.5, 30.5)).toBe(0);
  });
  it('roots to spread creep and heal, holds still, and uproots on a move order', () => {
    const w = make('bloomkin');
    const s = at(w, 0, 'sower', 30.5, 30.5);
    const hurt = at(w, 0, 'ravager', 33.5, 30.5);
    hurt.hp = 100;
    w.issue(0, { t: 'root', units: [s.id] });
    run(w, 2);
    w.issue(0, { t: 'amove', units: [s.id], x: 45, y: 30 });
    const before = hurt.hp;
    run(w, 6);
    expect(s.root).toBe(1);
    expect(s.x).toBeCloseTo(30.5, 1);
    expect(creepAt(w, 34.5, 30.5)).toBe(1);
    expect(creepAt(w, 30.5, 38.5)).toBe(0);
    expect(hurt.hp - before).toBeCloseTo(30, -1);
    run(w, 2);
    w.issue(0, { t: 'move', units: [s.id], x: 45, y: 30.5 });
    run(w, 5);
    expect(s.x).toBeGreaterThan(33);
  });
});

describe('Hollow', () => {
  it('is unseen beyond 3 tiles and shows up close', () => {
    const w = make('silence');
    const h = at(w, 0, 'hollow', 30, 30);
    const foe = at(w, 1, 'quill', 35, 30);
    hold(w, 0, h); hold(w, 1, foe);
    w.units.get(h.id).cd = 99;
    run(w, 1);
    expect(h.hidden).toBe(true);
    expect(canSee(w, 1, h)).toBe(false);
    expect(h.hp).toBe(h.maxHp);
    foe.x = foe.px = 32.5;
    run(w, 0.1);
    expect(canSee(w, 1, h)).toBe(true);
  });
  it('strikes for triple damage from hiding, then normally', () => {
    const w = make('silence');
    const h = at(w, 0, 'hollow', 30, 30), foe = at(w, 1, 'ravager', 31.1, 30);
    foe.hp = foe.maxHp = 1000;
    hold(w, 1, foe); foe.cd = 99;
    const hits = [];
    for (let i = 0; i < 60; i++) { foe.cd = 99; w.step(); for (const e of w.events.splice(0)) if (e.type === 'hit' && e.kind === 'hollow') hits.push(e.dmg); }
    expect(hits[0]).toBeCloseTo(22 * 3 - 3);
    expect(hits[1]).toBeCloseTo(22 - 3);
    expect(canSee(w, 1, h)).toBe(true);
  });
  it('is exposed on enemy creep near a turret', () => {
    const w = make('silence');
    grow(w, 'spine', 40, 30, {}, 1);
    paint(w, 33, 28, 40, 34, 1);
    const h = at(w, 0, 'hollow', 36.5, 31);
    h.hp = h.maxHp = 1000;
    hold(w, 0, h);
    run(w, 0.2);
    expect(h.hidden).toBe(false);
  });
  it('cuts a vein in one blow', () => {
    const w = make('silence');
    const v = grow(w, 'vein', 30, 30, { rot: 0 }, 1);
    const h = at(w, 0, 'hollow', 29.4, 30.5);
    w.issue(0, { t: 'attack', units: [h.id], target: v.id });
    run(w, 0.5);
    expect(w.buildings.has(v.id)).toBe(false);
  });
});

describe('determinism', () => {
  it('replays identically with all three at work', () => {
    const play = () => {
      const out = [];
      for (const [strain, kind] of [['choir', 'cantor'], ['bloomkin', 'sower'], ['silence', 'hollow'], ['unwritten', 'changeling'], ['grafted', 'stitcher']]) {
        const w = make(strain, { seed: 11 });
        const mine = [at(w, 0, kind, 28, 30), at(w, 0, kind, 28, 33), at(w, 0, 'skitter', 27, 31)];
        for (let i = 0; i < 5; i++) at(w, 1, 'skitter', 36 + i, 31);
        w.issue(0, { t: 'amove', units: mine.map((u) => u.id), x: 45, y: 31 });
        run(w, 4);
        w.issue(0, { t: 'root', units: mine.map((u) => u.id) });
        run(w, 8);
        out.push([[...w.units.values()].map((u) => [u.id, u.x, u.y, u.hp]), w.creep.reduce((s, c) => s + c, 0)]);
      }
      return JSON.stringify(out);
    };
    expect(play()).toBe(play());
  });
});

describe('the Changeling', () => {
  it('adds a page for every kill, to a limit, and leaves half to its nearest kin', () => {
    const w = make('unwritten'), u = at(w, 0, 'changeling', 30, 30), kin = at(w, 0, 'changeling', 34, 30), far = at(w, 0, 'changeling', 55, 50);
    const hp = u.maxHp;
    for (let i = 0; i < 13; i++) killUnit(w, at(w, 1, 'skitter', 31, 30), u);
    expect(u.pages).toBe(10);
    expect(u.maxHp).toBeCloseTo(hp * 1.7);
    recompute(w, 0);
    expect(u.maxHp).toBeCloseTo(hp * 1.7);
    killUnit(w, u, null);
    expect(kin.pages).toBe(5);
    expect(kin.maxHp).toBeCloseTo(hp * 1.35);
    expect(far.pages ?? 0).toBe(0);
  });
  it('and its strain grows with every evolution carried', () => {
    const hp = (boons) => at(make('unwritten', { boons: [boons, []] }), 0, 'behemoth', 30, 30).maxHp;
    expect(hp(['deep_well', 'deep_well', 'third_eye']) / hp([])).toBeCloseTo(1.024);
  });
});
