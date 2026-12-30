import { describe, it, expect, afterEach } from 'vitest';
import { flatWorld, grow, run, RI } from './helpers.js';
import { UNITS } from '../src/config/units.js';
import { spawnUnit } from '../src/sim/units.js';
import { removeBuilding } from '../src/sim/build.js';
import { loadMeta, loadRun, loadSettings, unlockedStrains, recordRegion, remember, saveRun, DEFAULT_SETTINGS } from '../src/meta/save.js';
import { newRun, completeRegion, available, enterRegion } from '../src/meta/run.js';

describe('rooted Sower', () => {
  it('is not shoved by kin holding position', () => {
    const w = flatWorld({ strains: ['bloomkin', 'rot'], hazards: false });
    const sower = spawnUnit(w, 0, 'sower', 30, 30);
    w.issue(0, { t: 'root', units: [sower.id] });
    run(w, 2);
    const at = { x: sower.x, y: sower.y };
    const u = spawnUnit(w, 0, 'ravager', at.x + 0.3, at.y);
    w.issue(0, { t: 'hold', units: [u.id] });
    run(w, 2);
    expect(Math.hypot(sower.x - at.x, sower.y - at.y)).toBeLessThan(0.05);
  });
});

describe('siphon beside a Ventricle', () => {
  const setup = (done) => {
    const w = flatWorld({ hazards: false });
    const port = grow(w, 'ventricle', 22, 12, { done });
    grow(w, 'siphon', 24, 12, { res: 'calcite', rot: 0 });
    grow(w, 'vein', 25, 12, { rot: 0 });
    return { w, port, vein: w.buildings.get(w.occ[12 * w.W + 25]) };
  };
  it('waits for a port that is still growing', () => {
    const { w, vein } = setup(false);
    run(w, 0.5);
    expect(vein.items.length).toBe(0);
  });
  it('draws while the port stands, not after it dies', () => {
    const { w, port, vein } = setup(true);
    run(w, 2);
    expect(vein.items.length).toBeGreaterThan(0);
    removeBuilding(w, port);
    vein.items.length = 0;
    const before = w.teams[0].pool[RI.calcite];
    run(w, 2);
    expect(w.teams[0].pool[RI.calcite]).toBeGreaterThanOrEqual(before);
  });
});

describe('withering', () => {
  it('does not claim a kill that a reborn Heart survived', () => {
    const w = flatWorld({ hazards: false });
    w.teams[0].flags.add('phoenixheart');
    const heart = w.buildings.get(w.teams[0].heartId);
    heart.hp = 0.01;
    w.time = w.witherAt;
    w.step();
    expect(w.over).toBe(false);
    expect(w.endedBy).toBeUndefined();
  });
});

describe('damaged saves', () => {
  const stub = (data) => {
    globalThis.localStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
    return data;
  };
  afterEach(() => { delete globalThis.localStorage; });

  it('repairs a broken memory record', () => {
    stub({ 'voracity.meta': JSON.stringify({ memory: null, essence: 'x', regions: null }) });
    expect(loadMeta()).toMatchObject({ memory: [], essence: 0, regions: 0 });
    expect(unlockedStrains()).toEqual(['choir']);
    expect(() => remember('reroll1')).not.toThrow();
    stub({ 'voracity.meta': JSON.stringify({ memory: { a: 1 } }) });
    expect(() => recordRegion({ layer: 1 })).not.toThrow();
    expect(loadMeta().memory).toEqual([]);
  });
  it('drops settings of the wrong type', () => {
    stub({ 'voracity.settings': JSON.stringify({ master: null, sfx: 'loud', music: 0.2, shake: false }) });
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, music: 0.2, shake: false });
  });
  it('rejects an unplayable run and fills gaps in a partial one', () => {
    stub({ 'voracity.run': JSON.stringify({ nodes: {}, edges: 5 }) });
    expect(loadRun()).toBeNull();
    const r = newRun(3);
    delete r.history; delete r.startBonus; delete r.boons;
    stub({ 'voracity.run': JSON.stringify(r) });
    const back = loadRun();
    enterRegion(back, available(back)[0].id);
    expect(() => completeRegion(back)).not.toThrow();
  });
  it('survives storage that throws on access', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    expect(loadRun()).toBeNull();
    expect(saveRun(newRun(1))).toBe(false);
    expect(loadMeta().memory).toEqual([]);
  });
});

describe('Refusal', () => {
  it('takes a banished card off feasts already laid', () => {
    let r, feast;
    for (let seed = 1; !feast; seed++) { r = newRun(seed); feast = r.nodes.find((n) => n.type === 'feast'); }
    const gone = feast.choices[2].effect.boon;
    r.banished = [gone];
    enterRegion(r, available(r)[0].id);
    completeRegion(r);
    expect(feast.choices[2].effect.boon).not.toBe(gone);
    expect(feast.choices[2].text).toMatch(/^Evolve: /);
  });
});

describe('elite spoils', () => {
  const offered = (strain) => {
    const ids = new Set();
    for (let s = 1; s <= 250; s++) {
      const r = newRun(s, strain);
      const n = r.nodes.find((x) => x.type === 'elite');
      if (!n) continue;
      r.pending = n.id;
      completeRegion(r);
      for (const c of r.reward?.choices ?? []) ids.add(c.effect.boon);
    }
    return ids;
  };
  it('can include the evolutions of your own signature creature, never another strain\'s', () => {
    const choir = offered('choir');
    expect(choir.has('long_refrain') || choir.has('breaking_note')).toBe(true);
    for (const id of ['perennial', 'deep_taproot', 'unheard', 'clean_cut']) expect(choir.has(id)).toBe(false);
  });
});

describe('War Den', () => {
  for (const [strain, kind] of [['choir', 'cantor'], ['bloomkin', 'sower'], ['silence', 'hollow'], ['unwritten', 'changeling'], ['grafted', 'stitcher']]) {
    it(`hatches a ${kind} from stocked matter`, () => {
      const w = flatWorld({ strains: [strain, 'rot'], hazards: false });
      const den = grow(w, 'warden', 30, 30);
      w.runCommand(0, { t: 'make', id: den.id, unit: kind });
      const cost = UNITS[kind].cost;
      for (const r in cost) den.inv[RI[r]] = cost[r];
      run(w, 90);
      expect([...w.units.values()].filter((u) => u.kind === kind && u.team === 0).length).toBe(1);
      for (const r in cost) expect(den.inv[RI[r]]).toBeCloseTo(0, 5);
    });
  }
});
