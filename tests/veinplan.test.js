import { describe, it, expect } from 'vitest';
import { planVein as plan, VeinTrace } from '../src/input/veinpath.js';
import { suggestRes, suppliedTo, createMeter } from '../src/ui/flow.js';
import { killBuilding } from '../src/sim/build.js';
import { flatWorld, grow, run, ore, paint, RI } from './helpers.js';

// Heart covers 10..14 on both axes.
const base = () => {
  const w = flatWorld();
  paint(w, 0, 0, 40, 40);
  return w;
};
const lay = (w, p) => {
  if (p.ganglion) w.issue(0, { t: 'build', kind: 'ganglion', x: p.ganglion[0], y: p.ganglion[1] });
  w.issue(0, { t: 'veinPath', cells: p.path, exact: true });
  run(w, 2);
};
/** a straight stroke of the hand from one tile to another, starting on an organ if there is one */
const planVein = (w, team, sx, sy, ex, ey, ...rest) => {
  const b = veinAt(w, sx, sy);
  const t = new VeinTrace(sx, sy, b && !['vein', 'crossvein', 'ganglion'].includes(b.kind) ? b : null);
  for (let i = 0; i <= 60; i++) t.to(sx + 0.5 + (ex - sx) * i / 60, sy + 0.5 + (ey - sy) * i / 60);
  return plan(w, team, t.cells, ...rest);
};
const veinAt = (w, x, y) => w.buildings.get(w.occ[y * w.W + x]);

describe('planVein', () => {
  it('snaps from a feeder into the Heart and faces the flow that way', () => {
    const w = base();
    ore(w, 22, 11, 2, 2);
    grow(w, 'gnawer', 22, 11);
    const p = planVein(w, 0, 22, 11, 12, 12);
    expect(p.ok).toBe(true);
    expect(p.target.kind).toBe('heart');
    expect(p.cost).toBe(p.cells.length);
    expect(p.cells.at(-1).dir).toBe(2);
    lay(w, p);
    run(w, 20);
    expect(w.teams[0].stats.delivered[RI.calcite]).toBeGreaterThan(5);
  });

  it('crosses an existing vein with a crossvein instead of turning on it', () => {
    const w = base();
    for (let y = 26; y <= 34; y++) grow(w, 'vein', 24, y, { rot: 1 });
    const p = planVein(w, 0, 20, 30, 28, 30);
    expect(p.cells.find((c) => c.x === 24).kind).toBe('crossvein');
    lay(w, p);
    expect(veinAt(w, 24, 30).kind).toBe('crossvein');
    expect(veinAt(w, 28, 30).kind).toBe('vein');
  });

  it('splits with a ganglion when branching off the middle of a vein', () => {
    const w = base();
    for (let x = 15; x <= 24; x++) grow(w, 'vein', x, 12, { rot: 2 });
    const p = planVein(w, 0, 20, 12, 20, 18);
    expect(p.ganglion).toEqual([20, 12]);
    lay(w, p);
    expect(veinAt(w, 20, 12).kind).toBe('ganglion');
    expect(veinAt(w, 20, 15).rot).toBe(1);
  });

  it('extends from the dead end of a vein without splitting', () => {
    const w = base();
    for (let x = 20; x <= 24; x++) grow(w, 'vein', x, 30, { rot: 0 });
    const p = planVein(w, 0, 24, 30, 24, 34);
    expect(p.ganglion).toBe(null);
    lay(w, p);
    expect(veinAt(w, 24, 30).rot).toBe(1);
  });

  it('says why it cannot be laid, and where the matter runs out', () => {
    const w = base();
    w.map.tile[30 * w.W + 28] = 1;
    const blocked = planVein(w, 0, 20, 30, 28, 30);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('Blocked ground');
    expect(blocked.cells.some((c) => c.bad)).toBe(true);
    const poor = planVein(w, 0, 20, 32, 28, 32, 3);
    expect(poor.reason).toBe('Not enough biomass');
    expect(poor.cells.filter((c) => !c.bad).length).toBe(3);
  });

  it('turns a vein on command', () => {
    const w = base();
    const v = grow(w, 'vein', 30, 30, { rot: 0 });
    w.issue(0, { t: 'aim', id: v.id, rot: 1 });
    run(w, 0.1);
    expect(v.rot).toBe(1);
    expect(v.kind).toBe('vein');
  });
});

describe('supply', () => {
  it('counts what arrives and proposes what nothing is bringing', () => {
    const w = base();
    ore(w, 26, 30, 2, 2);
    grow(w, 'gnawer', 26, 30);
    const giz = grow(w, 'gizzard', 20, 30);
    for (let x = 23; x <= 25; x++) grow(w, 'vein', x, 30, { rot: 2 });
    expect([...suppliedTo(w, giz)]).toEqual(['calcite']);
    expect(suggestRes(w, 0, 16, 16)).toBe('biomass');
    const meter = createMeter();
    for (let i = 0; i < 12; i++) { meter.sample(giz, w.time); run(w, 0.5); }
    expect(giz.recv[RI.calcite]).toBeGreaterThan(0);
    expect(meter.rate(giz, RI.calcite)).toBeGreaterThan(0);
    expect(meter.rate(giz, RI.biomass)).toBe(0);
  });

  it('counts organs apart from units', () => {
    const w = base();
    killBuilding(w, grow(w, 'polyp', 30, 30), 1);
    expect(w.teams[0].stats.organsLost).toBe(1);
    expect(w.teams[0].stats.unitsLost).toBe(0);
  });
});
