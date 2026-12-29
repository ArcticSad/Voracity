// Vein preview: cheapest orthogonal route with a turn penalty (prefers clean L shapes).
import { BUILDINGS } from '../config/buildings.js';

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

export function findVeinPath(world, team, sx, sy, ex, ey) {
  const { W, H, map, occ, creep } = world;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  if (!inside(sx, sy) || !inside(ex, ey)) return [];
  const at = (i) => (occ[i] ? world.buildings.get(occ[i]) : null);
  const stepCost = (i) => {
    if (map.tile[i] !== 0) return 0;
    if (creep?.[i] && creep[i] !== team + 1) return 0;
    const b = at(i);
    if (!b) return 1;
    if (b.team === team && (b.kind === 'vein' || b.kind === 'crossvein')) return 3;
    return 0;
  };
  // an end resting on an organ means "the free tiles that touch it"
  const terminals = (x, y) => {
    const b = at(y * W + x);
    if (!b || BUILDINGS[b.kind]?.cat === 'logistics') return stepCost(y * W + x) ? [y * W + x] : [];
    const out = [];
    for (let k = 0; k < b.size; k++) {
      for (const [tx, ty] of [[b.x + k, b.y - 1], [b.x + k, b.y + b.size], [b.x - 1, b.y + k], [b.x + b.size, b.y + k]]) {
        if (inside(tx, ty) && stepCost(ty * W + tx)) out.push(ty * W + tx);
      }
    }
    return out;
  };
  const from = terminals(sx, sy), to = new Set(terminals(ex, ey));
  if (!from.length || !to.size) return [];

  const best = new Float64Array(W * H * 4).fill(Infinity), prev = new Int32Array(W * H * 4).fill(-1);
  const heap = [];
  const push = (cost, s) => {
    let i = heap.push([cost, s]) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= cost) break;
      heap[i] = heap[p]; i = p;
    }
    heap[i] = [cost, s];
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  // ties: prefer running along the longer axis first
  const major = Math.abs(ex - sx) >= Math.abs(ey - sy) ? 0 : 1;
  for (const i of from) for (let d = 0; d < 4; d++) {
    best[i * 4 + d] = d % 2 === major ? 0 : 0.01;
    push(best[i * 4 + d], i * 4 + d);
  }
  while (heap.length) {
    const [cost, s] = pop();
    if (cost > best[s]) continue;
    const i = s >> 2, dir = s & 3;
    if (to.has(i)) {
      const path = [];
      for (let k = s; k >= 0; k = prev[k]) path.push([(k >> 2) % W, Math.floor((k >> 2) / W)]);
      return path.reverse();
    }
    const x = i % W, y = (i / W) | 0;
    for (let d = 0; d < 4; d++) {
      if (d === ((dir + 2) & 3) && prev[s] >= 0) continue;
      const nx = x + DX[d], ny = y + DY[d];
      if (!inside(nx, ny)) continue;
      const step = stepCost(ny * W + nx);
      if (!step) continue;
      const n = (ny * W + nx) * 4 + d;
      const c = cost + step + (d === dir ? 0 : 0.6);
      if (c < best[n]) { best[n] = c; prev[n] = s; push(c, n); }
    }
  }
  return [];
}
