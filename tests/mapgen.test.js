import { describe, it, expect } from 'vitest';
import { generateMap } from '../src/sim/mapgen.js';
import { BIOME_IDS } from '../src/config/biomes.js';

function reach(map, W) {
  const s = map.starts[0];
  const seen = new Set([Math.floor(s.y) * W + Math.floor(s.x)]);
  const q = [...seen];
  while (q.length) {
    const i = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i % W) + dx, y = ((i / W) | 0) + dy, j = y * W + x;
      if (x >= 0 && y >= 0 && x < W && y < W && !seen.has(j) && map.tile[j] === 0) { seen.add(j); q.push(j); }
    }
  }
  return seen;
}

function fits2x2(map, W, n) {
  const used = new Set();
  let count = 0;
  for (let y = Math.floor(n.y - 6); y < n.y + 6; y++) for (let x = Math.floor(n.x - 6); x < n.x + 6; x++) {
    const c = [y * W + x, y * W + x + 1, (y + 1) * W + x, (y + 1) * W + x + 1];
    if (c.every((i) => map.ore[i] && !used.has(i))) { c.forEach((i) => used.add(i)); count++; }
  }
  return count;
}

describe('mapgen', () => {
  const cases = Array.from({ length: 20 }, (_, k) => ({ seed: 1000 + k * 77, size: [96, 112, 128][k % 3], biome: BIOME_IDS[k % 5] }));

  it.each(cases)('seed $seed size $size $biome', (c) => {
    const map = generateMap(c);
    const W = c.size, N = W * W;
    let asym = 0;
    for (let i = 0; i < N; i++) {
      if (map.tile[i] !== map.tile[N - 1 - i] || map.ore[i] !== map.ore[N - 1 - i] || map.height[i] !== map.height[N - 1 - i]) asym++;
      if (map.ore[i]) expect(map.tile[i]).toBe(0);
    }
    expect(asym).toBe(0);
    for (const list of [map.nodes, map.nests]) {
      for (const p of list) expect(list.some((q) => q.x === W - p.x && q.y === W - p.y)).toBe(true);
    }
    const seen = reach(map, W);
    for (const p of [...map.starts, ...map.nodes, ...map.nests]) {
      expect(seen.has(Math.floor(p.y) * W + Math.floor(p.x))).toBe(true);
    }
    for (const s of map.starts) {
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        if (Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) <= 9) expect(map.tile[y * W + x]).toBe(0);
      }
      const near = (res, lo, hi) => map.nodes.filter((n) => {
        const d = Math.hypot(n.x - s.x, n.y - s.y);
        return n.res === res && d >= lo && d <= hi;
      }).length;
      expect(near('biomass', 7, 13.5)).toBe(2);
      expect(near('calcite', 7, 13.5)).toBeGreaterThanOrEqual(1);
      expect(near('ichor', 16, 27)).toBeGreaterThanOrEqual(1);
      expect(near('brimstone', 0, 23.5)).toBe(0);
      for (const n of map.nests) expect(Math.hypot(n.x - s.x, n.y - s.y)).toBeGreaterThanOrEqual(16);
      for (const p of map.props) expect(Math.hypot(p.x - s.x, p.y - s.y)).toBeGreaterThanOrEqual(7);
    }
    expect(map.nodes.some((n) => n.res === 'brimstone')).toBe(true);
    expect(map.nests.length).toBeGreaterThanOrEqual(4);
    for (const n of map.nodes) expect(fits2x2(map, W, n)).toBeGreaterThanOrEqual(2);
    for (const p of map.props) expect(map.ore[Math.floor(p.y) * W + Math.floor(p.x)]).toBe(0);
    expect(map.props.length).toBeGreaterThanOrEqual(300);
    expect(map.props.length).toBeLessThanOrEqual(700);
  });

  it('is deterministic and fast', () => {
    const t = performance.now();
    const a = generateMap({ seed: 5, size: 112, biome: 'fungal' });
    expect(performance.now() - t).toBeLessThan(200);
    expect(generateMap({ seed: 5, size: 112, biome: 'fungal' })).toEqual(a);
  });
});
