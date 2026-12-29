// Vein planning: cheapest orthogonal route with a turn penalty (prefers clean L shapes),
// snapping to organs, branching off existing veins, and explaining why a drag cannot work.
import { BUILDINGS } from '../config/buildings.js';

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const BELT = new Set(['vein', 'crossvein']);

const tools = (world, team) => {
  const { W, H, map, occ, creep } = world;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const at = (x, y) => (inside(x, y) && occ[y * W + x] ? world.buildings.get(occ[y * W + x]) : null);
  const why = (x, y) => {
    if (!inside(x, y)) return 'Out of bounds';
    const i = y * W + x;
    if (map.tile[i] !== 0) return 'Blocked ground';
    if (creep?.[i] && creep[i] !== team + 1) return 'Enemy creep';
    const b = at(x, y);
    if (b && !(b.team === team && BELT.has(b.kind))) return 'Occupied';
    return null;
  };
  const stepCost = (x, y) => (why(x, y) ? 0 : at(x, y) ? 3 : 1);
  return { inside, at, why, stepCost };
};

/** The friendly organ an end of a drag refers to: the one under it, else one it touches. */
export function snapOrgan(world, team, x, y, exclude = null) {
  const { at } = tools(world, team);
  const ok = (b) => b && b.team === team && !BELT.has(b.kind) && b.id !== exclude?.id;
  const here = at(x, y);
  if (ok(here)) return here;
  if (here) return null; // resting on a vein means the vein
  // only organs that take matter pull the end in from the side
  for (let d = 0; d < 4; d++) {
    const b = at(x + DX[d], y + DY[d]);
    if (ok(b) && (['core', 'refine', 'hatch'].includes(BUILDINGS[b.kind]?.cat) || b.kind === 'ventricle')) return b;
  }
  return null;
}

export function findVeinPath(world, team, sx, sy, ex, ey) {
  const { W, H } = world;
  const { inside, at, stepCost } = tools(world, team);
  if (!inside(sx, sy) || !inside(ex, ey)) return [];
  const source = snapOrgan(world, team, sx, sy);
  const target = snapOrgan(world, team, ex, ey, source);
  // an end resting on an organ means "the free tiles that touch it"
  const terminals = (x, y, b) => {
    if (!b) return stepCost(x, y) ? [y * W + x] : [];
    const out = [];
    for (let k = 0; k < b.size; k++) {
      for (const [tx, ty] of [[b.x + k, b.y - 1], [b.x + k, b.y + b.size], [b.x - 1, b.y + k], [b.x + b.size, b.y + k]]) {
        if (inside(tx, ty) && stepCost(tx, ty)) out.push(ty * W + tx);
      }
    }
    return out;
  };
  const from = terminals(sx, sy, source), to = new Set(terminals(ex, ey, target));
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
    const under = at(x, y);
    for (let d = 0; d < 4; d++) {
      if (d === ((dir + 2) & 3) && prev[s] >= 0) continue;
      // an existing vein may be followed or crossed straight, never turned on
      if (under && prev[s] >= 0 && d !== dir) continue;
      const nx = x + DX[d], ny = y + DY[d];
      const step = stepCost(nx, ny);
      if (!step) continue;
      const n = (ny * W + nx) * 4 + d;
      const c = cost + step + (d === dir ? 0 : 0.6);
      if (c < best[n]) { best[n] = c; prev[n] = s; push(c, n); }
    }
  }
  return [];
}

const dirTo = (a, b) => (b[0] > a[0] ? 0 : b[1] > a[1] ? 1 : b[0] < a[0] ? 2 : 3);

/** Where a straight L from a to b would run (only used to show what is in the way). */
function elbow(sx, sy, ex, ey) {
  const out = [[sx, sy]];
  let x = sx, y = sy;
  const h = () => { while (x !== ex) { x += Math.sign(ex - x); out.push([x, y]); } };
  const v = () => { while (y !== ey) { y += Math.sign(ey - y); out.push([x, y]); } };
  if (Math.abs(ex - sx) >= Math.abs(ey - sy)) { h(); v(); } else { v(); h(); }
  return out;
}

/**
 * Everything a drag from s to e would do.
 * cells: [{x,y,dir,bad}], path: the cell list to send with `veinPath`, ganglion: split tile or null.
 */
export function planVein(world, team, sx, sy, ex, ey, biomass = Infinity, costMul = 1) {
  const { at, why, inside } = tools(world, team);
  const price = (kind) => Math.ceil(BUILDINGS[kind].cost.biomass * costMul - 1e-9);
  const source = snapOrgan(world, team, sx, sy);
  const target = snapOrgan(world, team, ex, ey, source);
  const found = findVeinPath(world, team, sx, sy, ex, ey);
  if (!found.length) {
    const cells = elbow(sx, sy, ex, ey).filter(([x, y]) => inside(x, y) && !(at(x, y) && !BELT.has(at(x, y).kind)));
    const reason = cells.map(([x, y]) => why(x, y)).find(Boolean) || why(ex, ey) || 'No route';
    return {
      ok: false, reason, cells: cells.map(([x, y], i) => ({ x, y, dir: cells[i + 1] ? dirTo([x, y], cells[i + 1]) : 0, bad: !!why(x, y) })),
      path: [], cost: 0, ganglion: null, source, target,
    };
  }
  // the organ tile at the end makes the last vein face into it
  let tail = null;
  if (target) {
    const [lx, ly] = found[found.length - 1];
    for (let d = 0; d < 4 && !tail; d++) if (at(lx + DX[d], ly + DY[d])?.id === target.id) tail = [lx + DX[d], ly + DY[d]];
  }
  const path = tail ? [...found, tail] : found;
  let cost = 0, reason = null, ganglion = null;
  const cells = found.map(([x, y], i) => {
    const next = path[i + 1], prev = found[i - 1];
    const old = at(x, y);
    let dir = next ? dirTo([x, y], next) : prev ? dirTo(prev, [x, y]) : 0;
    let price1 = 0, kind = 'vein';
    if (!old) price1 = price('vein');
    else if (old.kind === 'vein') {
      const fx = x + DX[old.rot], fy = y + DY[old.rot], f = at(fx, fy);
      const flowsOn = f && f.team === team && !(f.kind === 'vein' && f.rot === (old.rot + 2) % 4) && BUILDINGS[f.kind].cat !== 'extract';
      if (i === 0 && !source && next && flowsOn && dir !== old.rot && dir !== (old.rot + 2) % 4) {
        ganglion = [x, y]; kind = 'ganglion'; price1 = price('ganglion');
      } else if (prev && next && old.rot % 2 !== dir % 2 && dirTo(prev, [x, y]) === dir) {
        kind = 'crossvein'; price1 = price('crossvein');
      } else if (!next) dir = old.rot; // merging: left as it is
    } else { kind = old.kind; dir = prev ? dirTo(prev, [x, y]) : dir; }
    cost += price1;
    const bad = cost > biomass;
    if (bad) reason = 'Not enough biomass';
    return { x, y, dir, kind, bad };
  });
  return { ok: !reason, reason, cells, path, cost, ganglion, source, target };
}
