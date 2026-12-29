import { describe, it, expect } from 'vitest';
import { RES, RES_INFO, RI } from '../src/config/resources.js';
import { BUILDINGS } from '../src/config/buildings.js';
import { UNITS } from '../src/config/units.js';
import { BOONS, BOON_BY_ID, FAMILIES, POWERS, rollBoons } from '../src/config/boons.js';
import { MILESTONES } from '../src/config/milestones.js';
import { STRAINS } from '../src/config/strains.js';
import { BIOMES, PROP_TYPES } from '../src/config/biomes.js';
import { mulberry32 } from '../src/sim/util.js';
import { applyBoon, recompute, unitStat, has, add, mul } from '../src/sim/mods.js';
import { newRun, available, enterRegion, completeRegion, battleConfig, resolveEvent, EVENTS } from '../src/meta/run.js';
import { saveRun, loadRun, clearRun, loadSettings, loadMeta } from '../src/meta/save.js';

const keys = (o) => Object.keys(o ?? {});

describe('config', () => {
  it('references only known ids', () => {
    expect(keys(RES_INFO)).toEqual(RES);
    expect(RI.strand).toBe(7);
    for (const b of Object.values(BUILDINGS)) {
      for (const r of [...keys(b.cost), ...keys(b.recipe?.in), ...keys(b.recipe?.out)]) expect(RES).toContain(r);
      for (const u of b.makes ?? []) expect(UNITS[u]).toBeTruthy();
    }
    for (const u of Object.values(UNITS)) for (const r of keys(u.cost)) expect(RES).toContain(r);
    for (const m of MILESTONES) if (m.res) expect(RES).toContain(m.res);
    for (const b of Object.values(BIOMES)) for (const p of b.props) expect(PROP_TYPES).toContain(p);
    for (const x of [...BOONS, ...Object.values(STRAINS)]) {
      for (const k of keys(x.mods)) {
        const [a, stat] = k.split('.');
        if (UNITS[a] || a === 'unit') expect(['hp', 'dmg', 'speed', 'cd', 'range', 'heal']).toContain(stat);
        else expect(['build.cost', 'build.hp', 'build.time', 'extract.rate', 'refine.rate', 'hatch.time', 'vein.speed', 'creep.radius', 'turret.dmg', 'turret.range', 'heal.rate']).toContain(k);
      }
      for (const k of keys(x.adds)) expect(k === 'psyche.cap' || k.endsWith('.armor')).toBe(true);
    }
    for (const x of BOONS) {
      if (x.power) expect(POWERS[x.power]).toBeTruthy();
      for (const n of x.needs ?? []) expect(BOON_BY_ID[n]).toBeTruthy();
    }
    expect(new Set(BOONS.map((x) => x.id)).size).toBe(BOONS.length);
    for (const f of FAMILIES) expect(BOONS.filter((x) => x.family === f).length).toBeGreaterThanOrEqual(8);
  });

  it('rolls distinct legal boons', () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 200; i++) {
      const offer = rollBoons(rng, { boons: ['third_eye'] }, 4);
      expect(new Set(offer).size).toBe(4);
      expect(offer).not.toContain('third_eye');
      expect(offer).not.toContain('endless_tide'); // needs quick_clutch
    }
  });

  it('applies mods, flags and powers', () => {
    const world = { teams: [{ id: 0, strain: 'choir', boons: [] }], units: new Map([[1, { team: 0, kind: 'skitter', hp: 45, maxHp: 45 }]]), buildings: new Map() };
    recompute(world, 0);
    for (const id of ['thick_hide', 'thick_hide', 'deep_well', 'war_cry', 'mire']) applyBoon(world, 0, id);
    const t = world.teams[0];
    expect(mul(t, 'unit.hp')).toBeCloseTo(1.2544);
    expect(add(t, 'psyche.cap')).toBe(16);
    expect(has(t, 'mirecreep')).toBe(true);
    expect(t.powers.map((p) => p.id)).toEqual(['rage']);
    expect(unitStat(world, 0, 'skitter', 'hp')).toBeCloseTo(56.448);
    expect(world.units.get(1).hp).toBeCloseTo(56.448);
  });
});

describe('run', () => {
  it('is reachable, well formed and completable', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(5);
    const fight = (n) => ['battle', 'elite', 'boss'].includes(n.type);
    for (let seed = 1; seed <= 200; seed++) {
      const run = newRun(seed, 'choir');
      const by = Object.fromEntries(run.nodes.map((n) => [n.id, n]));
      for (const [a, b] of run.edges) expect(fight(by[a]) || fight(by[b])).toBe(true);
      for (const n of run.nodes) {
        if (n.layer > 0) expect(run.edges.some(([, t]) => t === n.id)).toBe(true);
        if (n.layer < 5) expect(run.edges.some(([f]) => f === n.id)).toBe(true);
        if (n.layer === 0) expect(n.type).toBe('battle');
      }
      let steps = 0;
      while (!run.won) {
        const node = available(run)[seed % available(run).length];
        if (fight(node)) {
          enterRegion(run, node.id);
          const cfg = battleConfig(run, node);
          expect(cfg.size).toBeGreaterThanOrEqual(96);
          completeRegion(run, { boons: run.boons });
        } else {
          expect(resolveEvent(run, node, seed % node.choices.length)).toBeTruthy();
        }
        steps++;
      }
      expect(steps).toBe(6);
    }
    expect(newRun(9, 'choir')).toEqual(newRun(9, 'choir'));
  });

  it('save functions are safe without localStorage', () => {
    expect(() => { saveRun(newRun(1)); clearRun(); }).not.toThrow();
    expect(loadRun()).toBeNull();
    expect(loadSettings().quality).toBe('high');
    expect(loadMeta().runs).toBe(0);
  });
});
