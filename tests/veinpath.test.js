import { describe, it, expect } from 'vitest';
import { VeinTrace, planVein } from '../src/input/veinpath.js';
import { flatWorld, grow, paint, run } from './helpers.js';

/** drag through points given in tile coordinates (centres at +0.5), sampled finely with an optional shake */
function drag(points, { shake = 0, steps = 25, body = null, straight = false } = {}) {
  const t = new VeinTrace(Math.floor(points[0][0]), Math.floor(points[0][1]), body);
  let k = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i];
    for (let s = 1; s <= steps; s++) {
      k++;
      const wob = shake * Math.sin(k * 0.9);
      const horizontal = Math.abs(bx - ax) > Math.abs(by - ay);
      t.to(ax + (bx - ax) * s / steps + (horizontal ? 0 : wob), ay + (by - ay) * s / steps + (horizontal ? wob : 0), straight);
    }
  }
  return t.cells;
}
const corners = (cells) => cells.filter((c, i) => i && cells[i + 1] && (c[0] - cells[i - 1][0] !== cells[i + 1][0] - c[0] || c[1] - cells[i - 1][1] !== cells[i + 1][1] - c[1]));
const connected = (cells) => cells.every((c, i) => !i || Math.abs(c[0] - cells[i - 1][0]) + Math.abs(c[1] - cells[i - 1][1]) === 1);

describe('VeinTrace', () => {
  it('keeps a shaky straight stroke perfectly straight, both ways', () => {
    for (const to of [[14.5, 5.5], [5.5, 14.5], [-3.5, 5.5]]) {
      const cells = drag([[5.5, 5.5], to], { shake: 0.7 });
      expect(corners(cells)).toEqual([]);
      expect(cells.at(-1)).toEqual([Math.floor(to[0]), Math.floor(to[1])]);
    }
  });

  it('turns exactly where the hand turns, any number of times', () => {
    const cells = drag([[2.5, 2.5], [9.5, 2.5], [9.5, 8.5], [15.5, 8.5], [15.5, 3.5]], { shake: 0.25 });
    expect(connected(cells)).toBe(true);
    expect(corners(cells)).toEqual([[9, 2], [9, 8], [15, 8]]);
    expect(cells.at(-1)).toEqual([15, 3]);
  });

  it('draws a slanted stroke as one clean corner, not a staircase', () => {
    const cells = drag([[2.5, 2.5], [10.5, 10.5]]);
    expect(corners(cells).length).toBe(1);
    expect(cells.at(-1)).toEqual([10, 10]);
  });

  it('never moves a corner once it is made', () => {
    const cells = drag([[2.5, 2.5], [9.5, 2.5], [9.5, 8.5], [20.5, 9.2]]);
    expect(corners(cells)[0]).toEqual([9, 2]);
  });

  it('shortens when dragged back, and takes corners up again', () => {
    expect(drag([[2.5, 2.5], [9.5, 2.5], [5.5, 2.5]]).at(-1)).toEqual([5, 2]);
    const back = drag([[2.5, 2.5], [9.5, 2.5], [9.5, 8.5], [9.5, 2.5], [5.5, 2.5]]);
    expect(corners(back)).toEqual([]);
    expect(back.length).toBe(4);
    expect(drag([[2.5, 2.5], [9.5, 2.5], [2.5, 2.5]]).length).toBe(1);
  });

  it('holds one line while Shift is down', () => {
    const cells = drag([[2.5, 2.5], [12.5, 6.5]], { straight: true });
    expect(corners(cells)).toEqual([]);
    expect(cells.at(-1)).toEqual([12, 2]);
  });

  it('leaves an organ by the side and row the hand does', () => {
    const cells = drag([[6.5, 6.5], [7.4, 7.5], [14.5, 7.5]], { body: { x: 5, y: 5, size: 3 } });
    expect(cells[0]).toEqual([7, 7]);
    expect(corners(cells)).toEqual([]);
  });

  it('gives a joined line for any scribble', () => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 300; n++) {
      const pts = Array.from({ length: 2 + Math.floor(rnd() * 7) }, () => [rnd() * 30, rnd() * 30]);
      const cells = drag(pts, { steps: 1 + Math.floor(rnd() * 20), shake: rnd() });
      expect(connected(cells)).toBe(true);
      const end = pts.at(-1);
      expect(Math.abs(cells.at(-1)[0] + 0.5 - end[0]) + Math.abs(cells.at(-1)[1] + 0.5 - end[1])).toBeLessThan(3.2);
    }
  });
});

describe('drawn lines', () => {
  const base = () => { const w = flatWorld(); paint(w, 0, 0, 40, 40); return w; };
  const at = (w, x, y) => w.buildings.get(w.occ[y * w.W + x]);

  it('is laid exactly as drawn, even beside other veins', () => {
    const w = base();
    for (let x = 20; x <= 30; x++) grow(w, 'vein', x, 31, { rot: 0 });
    const p = planVein(w, 0, drag([[20.5, 30.5], [27.5, 30.5]]));
    w.issue(0, { t: 'veinPath', cells: p.path, exact: true });
    run(w, 1);
    for (let x = 20; x <= 27; x++) expect(at(w, x, 30).rot).toBe(0);
  });

  it('stops at the first obstacle and says what it is, without finding its own way round', () => {
    const w = base();
    grow(w, 'synapse', 25, 30);
    const p = planVein(w, 0, drag([[20.5, 30.5], [30.5, 30.5]]));
    expect(p.ok).toBe(false);
    expect(p.reason).toContain('Synapse');
    expect(p.cells.filter((c) => !c.bad).map((c) => c.x)).toEqual([20, 21, 22, 23, 24]);
  });

  it('turns only the last tile into an organ it stops beside, and shows it', () => {
    const w = base();
    grow(w, 'gizzard', 26, 31);
    const p = planVein(w, 0, drag([[20.5, 30.5], [27.5, 30.5]]));
    expect(p.target.kind).toBe('gizzard');
    expect(p.cells.at(-1).dir).toBe(1);
    expect(p.cells.at(-2).dir).toBe(0);
  });
});
