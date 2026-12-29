import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/sim/build.js', () => ({
  killBuilding(world, b) {
    b.dead = true;
    world.buildings.delete(b.id);
    for (let i = 0; i < world.occ.length; i++) if (world.occ[i] === b.id) world.occ[i] = 0;
  },
}));
import { fakeWorld, organ, run, spawn } from './fakeWorld.js';
import { handleUnitCommand, initUnits, stepUnits } from '../src/sim/units.js';

const ids = (us) => us.map((u) => u.id);
const move = (w, us, x, y, t = 'move', queue) => handleUnitCommand(w, us[0].team, { t, units: ids(us), x, y, queue });

describe('movement', () => {
  it('paths around a wall of rock without entering it', () => {
    const w = fakeWorld();
    for (let y = 0; y < 30; y++) w.map.tile[y * w.W + 20] = 1;
    const u = spawn(w, 0, 'skitter', 10, 10);
    move(w, [u], 30, 10);
    let inside = 0;
    for (let i = 0; i < 400; i++) {
      run(w, 0.05);
      if (w.map.tile[Math.floor(u.y) * w.W + Math.floor(u.x)]) inside++;
    }
    expect(inside).toBe(0);
    expect(Math.hypot(u.x - 30, u.y - 10)).toBeLessThan(0.5);
  });

  it('a group arrives and comes to rest without jitter, in distinct places', () => {
    const w = fakeWorld();
    const us = [];
    for (let i = 0; i < 30; i++) us.push(spawn(w, 0, i % 3 ? 'skitter' : 'ravager', 5 + (i % 6), 5 + Math.floor(i / 6)));
    move(w, us, 30, 30);
    run(w, 25);
    expect(us.filter((u) => u.order.t === 'idle').length).toBe(30);
    const before = us.map((u) => [u.x, u.y]);
    run(w, 2);
    us.forEach((u, i) => {
      expect(Math.hypot(u.x - before[i][0], u.y - before[i][1])).toBeLessThan(0.1);
      expect(u.moving).toBe(false);
      expect(Math.hypot(u.x - 30, u.y - 30)).toBeLessThan(7);
    });
    for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
      expect(Math.hypot(us[i].x - us[j].x, us[i].y - us[j].y)).toBeGreaterThan(0.35);
    }
  });

  it('follows queued orders and hold never moves', () => {
    const w = fakeWorld();
    const u = spawn(w, 0, 'skitter', 5, 5);
    move(w, [u], 12, 5);
    move(w, [u], 12, 12, 'move', true);
    run(w, 6);
    expect(Math.hypot(u.x - 12, u.y - 12)).toBeLessThan(0.4);
    handleUnitCommand(w, 0, { t: 'hold', units: [u.id] });
    const at = [u.x, u.y];
    spawn(w, 1, 'skitter', 16, 12).order = { t: 'hold' };
    run(w, 2);
    expect(Math.hypot(u.x - at[0], u.y - at[1])).toBeLessThan(0.01);
  });

  it('walks over veins, detours around own organs and chews through sealing enemy organs', () => {
    const w = fakeWorld();
    for (let y = 0; y < w.H; y++) organ(w, 1, 'carapace', 20, y, 1, 30);
    for (let y = 0; y < w.H; y++) organ(w, 0, 'vein', 15, y, 1, 40);
    const u = spawn(w, 0, 'skitter', 10, 10);
    move(w, [u], 30, 10);
    run(w, 20);
    expect(u.x).toBeGreaterThan(29);
    expect(w.buildings.size).toBeLessThan(96);
  });

  it('flyers ignore terrain', () => {
    const w = fakeWorld();
    for (let y = 0; y < w.H; y++) w.map.tile[y * w.W + 20] = 2;
    const u = spawn(w, 0, 'stinger', 10, 10);
    move(w, [u], 30, 10);
    run(w, 6);
    expect(u.x).toBeGreaterThan(29.5);
  });

  it('spawns nest guards', () => {
    const w = fakeWorld();
    w.map.nests = [{ x: 10, y: 10, level: 1 }, { x: 30, y: 30, level: 3 }];
    initUnits(w);
    expect(w.units.size).toBe(11);
  });

  it('keeps 400 units cheap', () => {
    const w = fakeWorld({ W: 112, H: 112 });
    for (let y = 30; y < 80; y++) w.map.tile[y * w.W + 56] = 1;
    const a = [], b = [];
    for (let i = 0; i < 200; i++) {
      a.push(spawn(w, 0, i % 2 ? 'skitter' : 'quill', 15 + (i % 14), 40 + Math.floor(i / 14)));
      b.push(spawn(w, 1, i % 2 ? 'skitter' : 'quill', 85 + (i % 14), 40 + Math.floor(i / 14)));
    }
    move(w, a, 100, 55, 'amove');
    move(w, b, 12, 55, 'amove');
    const t0 = performance.now();
    for (let i = 0; i < 300; i++) { w.time += 0.05; stepUnits(w, 0.05); }
    const ms = (performance.now() - t0) / 300;
    console.log('avg tick ms', ms.toFixed(2), 'units left', w.units.size);
    expect(ms).toBeLessThan(12);
  });
});
