import { describe, it, expect } from 'vitest';
import { flatWorld, grow, run, ore, RI } from './helpers.js';
import { BUILDINGS } from '../src/config/buildings.js';

// Heart covers 10..14 on both axes; veins run west into x = 14.
const veinRow = (w, x0, x1, y, rot) => { for (let x = x0; x <= x1; x++) grow(w, 'vein', x, y, { rot }); };
const items = (w) => [...w.buildings.values()].reduce((s, b) => s + b.items.length, 0);

describe('veins', () => {
  it('delivers an extractor at its mining rate', () => {
    const w = flatWorld();
    ore(w, 22, 11, 2, 2); // calcite, 4 tiles
    const mined = BUILDINGS.gnawer.rate * 4 * 50;
    grow(w, 'gnawer', 22, 11);
    veinRow(w, 15, 21, 11, 2);
    run(w, 10);
    const d0 = w.teams[0].stats.delivered[RI.calcite];
    run(w, 50);
    expect(w.teams[0].stats.delivered[RI.calcite] - d0).toBeGreaterThanOrEqual(Math.floor(mined) - 1);
    expect(w.teams[0].stats.delivered[RI.calcite] - d0).toBeLessThanOrEqual(Math.ceil(mined) + 1);
  });

  const feed = (w, b, n = 1) => {
    // keeps a vein topped up at its entry
    const t = b.items[b.items.length - 1];
    if (!t || t.p >= 0.25 - 1e-6) { b.items.push({ r: n, p: t ? Math.max(0, Math.min(0.1, t.p - 0.25)) : 0.1, from: b.rot, k: w.tick }); return 1; }
    return 0;
  };

  it('carries 8 items a second when saturated, with no loss', () => {
    const w = flatWorld();
    veinRow(w, 15, 30, 12, 2);
    const src = [...w.buildings.values()].find((b) => b.x === 30);
    let sent = 0;
    const d = () => w.teams[0].stats.delivered[RI.calcite];
    for (let i = 0; i < 200; i++) { sent += feed(w, src); w.step(); }
    const d0 = d();
    for (let i = 0; i < 200; i++) { sent += feed(w, src); w.step(); }
    expect(d() - d0).toBeGreaterThanOrEqual(79);
    expect(d() - d0).toBeLessThanOrEqual(81);
    expect(d() + items(w)).toBe(sent);
  });

  it('backs up without losing or overlapping items', () => {
    const w = flatWorld();
    veinRow(w, 20, 23, 30, 0); // dead end
    const src = [...w.buildings.values()].find((b) => b.x === 20 && b.y === 30);
    let sent = 0;
    for (let i = 0; i < 200; i++) { sent += feed(w, src); w.step(); }
    expect(items(w)).toBe(sent);
    expect(sent).toBeGreaterThanOrEqual(15);
    expect(sent).toBeLessThanOrEqual(18);
    for (const b of w.lists.vein) for (let i = 1; i < b.items.length; i++) {
      expect(b.items[i - 1].p - b.items[i].p).toBeGreaterThanOrEqual(0.25 - 1e-6);
    }
  });

  it('merges side feeds fairly and survives a loop', () => {
    const w = flatWorld();
    veinRow(w, 15, 24, 12, 2);
    for (let y = 9; y <= 11; y++) grow(w, 'vein', 20, y, { rot: 1 });
    const main = w.lists.vein.find((b) => b.x === 24);
    const side = w.lists.vein.find((b) => b.y === 9);
    for (let i = 0; i < 400; i++) { feed(w, main, RI.calcite); feed(w, side, RI.ichor); w.step(); }
    const got = w.teams[0].stats.delivered;
    expect(got[RI.ichor]).toBeGreaterThan(40);
    expect(got[RI.calcite]).toBeGreaterThan(40);
    grow(w, 'vein', 30, 30, { rot: 0 }); grow(w, 'vein', 31, 30, { rot: 1 });
    grow(w, 'vein', 31, 31, { rot: 2 }); grow(w, 'vein', 30, 31, { rot: 3 });
    const l = w.lists.vein.find((b) => b.x === 30 && b.y === 30);
    l.items.push({ r: 0, p: 0, from: 0, k: 0 });
    run(w, 10);
    const loop = w.lists.vein.filter((b) => b.y >= 30).reduce((s, b) => s + b.items.length, 0);
    expect(loop).toBe(1);
  });

  it('crossvein keeps both streams apart', () => {
    const w = flatWorld();
    veinRow(w, 15, 24, 12, 2);
    w.issue(0, { t: 'veinPath', cells: [[20, 9], [20, 10], [20, 11], [20, 12], [20, 13], [20, 14]] });
    w.step();
    expect(w.lists.crossvein.length).toBe(1);
    run(w, 1);
    const main = w.lists.vein.find((b) => b.x === 24);
    const side = w.lists.vein.find((b) => b.y === 9);
    let a = 0, b = 0;
    for (let i = 0; i < 200; i++) { a += feed(w, main, RI.calcite); b += feed(w, side, RI.ichor); w.step(); }
    expect(w.teams[0].stats.delivered[RI.ichor]).toBe(0);
    expect(w.lists.vein.filter((v) => v.x === 20).every((v) => v.items.every((it) => it.r === RI.ichor))).toBe(true);
    expect(w.lists.vein.find((v) => v.y === 14).items.length).toBeGreaterThan(0);
    expect(w.teams[0].stats.delivered[RI.calcite] + items(w)).toBe(a + b);
  });

  it('valve filters and ganglion splits', () => {
    const w = flatWorld();
    veinRow(w, 20, 22, 30, 0);
    grow(w, 'valve', 23, 30, { rot: 0, res: 'ichor' });
    veinRow(w, 24, 28, 30, 0);
    for (let y = 31; y <= 34; y++) grow(w, 'vein', 23, y, { rot: 1 });
    const src = w.lists.vein.find((b) => b.x === 20);
    for (let i = 0; i < 60; i++) { feed(w, src, i % 2 ? RI.ichor : RI.calcite); w.step(); }
    const all = (f) => w.lists.vein.filter(f).flatMap((v) => v.items.map((i) => i.r));
    expect(all((v) => v.x > 23).every((r) => r === RI.ichor)).toBe(true);
    expect(all((v) => v.y > 30).every((r) => r === RI.calcite)).toBe(true);
    expect(all((v) => v.x > 23).length).toBeGreaterThan(0);

    const g = flatWorld();
    grow(g, 'vein', 20, 30, { rot: 0 });
    grow(g, 'ganglion', 21, 30);
    veinRow(g, 22, 30, 30, 0);
    for (let y = 31; y <= 39; y++) grow(g, 'vein', 21, y, { rot: 1 });
    const s2 = g.lists.vein.find((b) => b.x === 20);
    for (let i = 0; i < 80; i++) { feed(g, s2); g.step(); }
    const east = g.lists.vein.filter((v) => v.x > 21).reduce((s, v) => s + v.items.length, 0);
    const south = g.lists.vein.filter((v) => v.y > 30).reduce((s, v) => s + v.items.length, 0);
    expect(east).toBeGreaterThan(8);
    expect(Math.abs(east - south)).toBeLessThanOrEqual(1);
  });

  it('tendon links on placement and leaps a gap', () => {
    const w = flatWorld();
    w.creep.fill(1);
    const a = w.issue(0, { t: 'build', kind: 'tendon', x: 18, y: 12, rot: 2 }) ?? null;
    w.issue(0, { t: 'build', kind: 'tendon', x: 15, y: 12, rot: 2 });
    w.map.tile[12 * 64 + 16] = 1;
    run(w, 1);
    const [first, second] = w.lists.tendon;
    expect(a).toBe(null);
    expect(first.link).toBe(second.id);
    first.items.push({ r: RI.calcite, p: 0, from: 2, k: 0 });
    run(w, 3);
    expect(w.teams[0].stats.delivered[RI.calcite]).toBe(1);
  });

  it('refinery chain turns calcite and biomass into chitin', () => {
    const w = flatWorld();
    ore(w, 24, 11, 2, 2);
    ore(w, 19, 18, 2, 1);
    grow(w, 'gnawer', 24, 11);
    veinRow(w, 22, 23, 11, 2);
    grow(w, 'gizzard', 19, 10);
    grow(w, 'gnawer', 19, 18);
    for (let y = 13; y <= 17; y++) grow(w, 'vein', 20, y, { rot: 3 });
    veinRow(w, 15, 18, 11, 2);
    run(w, 60);
    const s = w.teams[0].stats;
    expect(s.produced[RI.chitin]).toBeGreaterThan(15);
    expect(s.delivered[RI.chitin]).toBeGreaterThan(14);
  });

  it('siphon feeds a brood pit from the Heart pool', () => {
    const w = flatWorld();
    grow(w, 'siphon', 15, 12, { res: 'biomass' });
    veinRow(w, 16, 18, 12, 0);
    const pit = grow(w, 'broodpit', 19, 11);
    w.teams[0].pool[RI.biomass] = 200;
    run(w, 30);
    expect(w.teams[0].stats.hatched).toBeGreaterThanOrEqual(6);
    expect([...w.units.values()].filter((u) => u.team === 0).length).toBeGreaterThanOrEqual(6);
    expect(pit.inv[RI.biomass]).toBeLessThanOrEqual(24);
  });
});
