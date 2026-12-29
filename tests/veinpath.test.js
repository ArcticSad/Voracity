import { describe, it, expect } from 'vitest';
import { findVeinPath } from '../src/input/veinpath.js';

const W = 20, H = 20;
const make = () => ({ W, H, map: { tile: new Uint8Array(W * H) }, occ: new Int32Array(W * H), creep: new Uint8Array(W * H), buildings: new Map() });
const place = (w, b) => {
  w.buildings.set(b.id, b);
  for (let y = 0; y < b.size; y++) for (let x = 0; x < b.size; x++) w.occ[(b.y + y) * W + b.x + x] = b.id;
};
const contiguous = (p) => p.every((c, i) => !i || Math.abs(c[0] - p[i - 1][0]) + Math.abs(c[1] - p[i - 1][1]) === 1);
const turns = (p) => p.slice(2).filter((c, i) => c[0] - p[i + 1][0] !== p[i + 1][0] - p[i][0] || c[1] - p[i + 1][1] !== p[i + 1][1] - p[i][1]).length;

describe('findVeinPath', () => {
  it('draws an L with one turn on open ground', () => {
    const p = findVeinPath(make(), 0, 2, 2, 9, 6);
    expect(p[0]).toEqual([2, 2]);
    expect(p.at(-1)).toEqual([9, 6]);
    expect(p.length).toBe(12);
    expect(contiguous(p)).toBe(true);
    expect(turns(p)).toBe(1);
  });
  it('walks around rock', () => {
    const w = make();
    for (let y = 0; y < 15; y++) w.map.tile[y * W + 6] = 1;
    const p = findVeinPath(w, 0, 2, 2, 10, 2);
    expect(contiguous(p)).toBe(true);
    expect(p.every(([x, y]) => !w.map.tile[y * W + x])).toBe(true);
    expect(p.at(-1)).toEqual([10, 2]);
  });
  it('starts and ends beside organs when dragged between them', () => {
    const w = make();
    place(w, { id: 1, team: 0, kind: 'gnawer', x: 2, y: 2, size: 2 });
    place(w, { id: 2, team: 0, kind: 'heart', x: 10, y: 2, size: 5 });
    const p = findVeinPath(w, 0, 2, 2, 12, 4);
    expect(p[0]).toEqual([4, p[0][1]]);
    expect(p.at(-1)[0]).toBe(9);
    expect(p.every(([x, y]) => !w.occ[y * W + x])).toBe(true);
  });
  it('refuses enemy creep targets', () => {
    const w = make();
    w.creep[5 * W + 5] = 2;
    expect(findVeinPath(w, 0, 1, 1, 5, 5)).toEqual([]);
  });
});
