// Point-symmetric procedural battlefields. Pure and deterministic.
import { BIOMES } from '../config/biomes.js';
import { mulberry32 } from './util.js';

const OPEN = 0, ROCK = 1, POOL = 2;
const TALL = new Set(['rib', 'skull', 'spire', 'boulder', 'tooth', 'deadtree', 'coil', 'cocoon']);

function noise2(seed) {
  const hash = (x, y) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const value = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx *= fx * (3 - 2 * fx);
    fy *= fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
  };
  return (x, y) => value(x, y) * 0.62 + value(x * 2.13 + 7, y * 2.13 + 3) * 0.26 + value(x * 4.4 + 1, y * 4.4 + 9) * 0.12;
}

export function generateMap({ seed = 1, size = 112, biome = 'dunes', rng } = {}) {
  const bio = typeof biome === 'string' ? BIOMES[biome] ?? BIOMES.dunes : biome;
  rng = rng ?? mulberry32(seed);
  const W = size, H = size, N = W * H;
  const salt = Math.floor(rng() * 0x7fffffff);
  const tile = new Uint8Array(N), ore = new Uint8Array(N), height = new Float32Array(N);
  const mirror = (i) => N - 1 - i;
  const set = (arr, i, v) => { arr[i] = v; arr[mirror(i)] = v; };
  const starts = [{ x: 18.5, y: 18.5 }, { x: W - 18.5, y: H - 18.5 }];
  const home = starts[0];
  const dStart = (x, y) => Math.min(Math.hypot(x - starts[0].x, y - starts[0].y), Math.hypot(x - starts[1].x, y - starts[1].y));
  const forDisc = (cx, cy, r, fn) => {
    for (let ty = Math.max(0, Math.floor(cy - r)); ty <= Math.min(H - 1, Math.ceil(cy + r)); ty++) {
      for (let tx = Math.max(0, Math.floor(cx - r)); tx <= Math.min(W - 1, Math.ceil(cx + r)); tx++) {
        if (Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) <= r) fn(ty * W + tx, tx, ty);
      }
    }
  };

  // ---- rock ridges and pools: quantile thresholds on noise, half map then mirrored
  const ridge = noise2(salt), wet = noise2(salt ^ 0x5bd1e995), hn = noise2(salt ^ 0x2545f491);
  const half = Math.ceil(N / 2);
  const rv = new Float32Array(half), pv = new Float32Array(half);
  for (let i = 0; i < half; i++) {
    const x = i % W, y = (i / W) | 0;
    rv[i] = 1 - Math.abs(ridge(x / 17, y / 17) - 0.5) * 2; // crest lines
    pv[i] = wet(x / 12, y / 12);
  }
  const quantile = (v, frac) => Float32Array.from(v).sort()[Math.floor((1 - frac) * (v.length - 1))];
  const rockAt = quantile(rv, 0.17 * (bio.rockDensity ?? 1));
  const poolAt = quantile(pv, 0.035 * (bio.poolMul ?? 1));
  for (let i = 0; i < half; i++) set(tile, i, pv[i] > poolAt ? POOL : rv[i] > rockAt ? ROCK : OPEN);

  // ---- guaranteed lanes and clear starts
  const clear = (x, y, r) => forDisc(x, y, r, (i) => set(tile, i, OPEN));
  const lane = (pts, r) => {
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const len = Math.hypot(bx - ax, by - ay);
      const bend = (rng() - 0.5) * 12;
      for (let s = 0; s <= len; s++) {
        const t = s / len, o = Math.sin(t * Math.PI) * bend;
        clear(ax + (bx - ax) * t - ((by - ay) / len) * o, ay + (by - ay) * t + ((bx - ax) / len) * o, r);
      }
    }
  };
  clear(home.x, home.y, 10);
  const A = [home.x, home.y], B = [starts[1].x, starts[1].y];
  const off = size * (0.24 + rng() * 0.09);
  lane([A, [W / 2 + off * 0.707, H / 2 - off * 0.707], B], 3.4); // lane() mirrors itself: one per flank
  if (rng() < 0.65) lane([A, [W / 2, H / 2]], 3.2);
  else lane([A, [W / 2 - off * 0.707, H / 2 + off * 0.707], B], 3.2);

  // ---- resource patches
  const nodes = [];
  let nodeId = 1;
  const RESNAME = ['', 'biomass', 'calcite', 'ichor', 'brimstone'];

  const fits = (x, y, r) =>
    x > r + 2 && y > r + 2 && x < W - r - 2 && y < H - r - 2 &&
    Math.hypot(x - W / 2, y - H / 2) > r + 1 && // own mirror must not overlap
    nodes.every((n) => Math.hypot(n.x - x, n.y - y) > n.r + r + 2.5);

  function grow(cx, cy, count, type) {
    const inPatch = new Set();
    const frontier = new Map();
    const push = (tx, ty) => {
      if (tx < 2 || ty < 2 || tx >= W - 2 || ty >= H - 2) return;
      const i = ty * W + tx;
      if (inPatch.has(i) || frontier.has(i) || ore[i] || ore[mirror(i)] || inPatch.has(mirror(i))) return;
      if (Math.hypot(tx + 0.5 - home.x, ty + 0.5 - home.y) < 4.6) return;
      if (Math.hypot(tx + 0.5 - starts[1].x, ty + 0.5 - starts[1].y) < 4.6) return;
      frontier.set(i, Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) + rng() * 0.7);
    };
    push(Math.floor(cx), Math.floor(cy));
    while (inPatch.size < count && frontier.size) {
      let best = -1, score = Infinity;
      for (const [i, s] of frontier) if (s < score) { score = s; best = i; }
      frontier.delete(best);
      inPatch.add(best);
      const tx = best % W, ty = (best / W) | 0;
      push(tx + 1, ty); push(tx - 1, ty); push(tx, ty + 1); push(tx, ty - 1);
    }
    for (const i of inPatch) {
      set(ore, i, type);
      forDisc((i % W) + 0.5, ((i / W) | 0) + 0.5, 2, (j) => set(tile, j, OPEN));
    }
  }

  function addPair(x, y, count, type) {
    const r = Math.sqrt(count / Math.PI) + 0.6;
    grow(x, y, count, type);
    for (const [nx, ny] of [[x, y], [W - x, H - y]]) nodes.push({ id: nodeId++, x: nx, y: ny, r, res: RESNAME[type] });
  }

  /** Place a mirrored pair whose distance from the home start lies in [lo, hi]. */
  function place(type, lo, hi, cLo, cHi, filter) {
    const count = cLo + Math.floor(rng() * (cHi - cLo + 1));
    const r = Math.sqrt(count / Math.PI) + 0.6;
    for (let relax = 0; relax < 3; relax++) {
      for (let k = 0; k < 400; k++) {
        const a = rng() * Math.PI * 2, d = lo + rng() * (hi - lo);
        const x = Math.floor(home.x + Math.cos(a) * d) + 0.5, y = Math.floor(home.y + Math.sin(a) * d) + 0.5;
        if (!fits(x, y, r - relax) || (filter && !filter(x, y))) continue;
        addPair(x, y, count, type);
        return true;
      }
    }
    return false;
  }

  const calcitePatches = 1 + (rng() < 0.5 ? 1 : 0);
  place(1, 7.5, 12, 18, 28);
  place(2, 8, 12.5, 16, 26);
  place(1, 7.5, 12.5, 16, 26);
  if (calcitePatches > 1) place(2, 9, 13, 16, 22);
  const fromB = (x, y) => Math.hypot(x - starts[1].x, y - starts[1].y);
  place(3, 18, 25, 16, 24, (x, y) => fromB(x, y) > 30);
  place(4, 24, 34, 16, 22, (x, y) => fromB(x, y) > size * 0.35);
  // far expansions
  const extras = [1, 2, 3, size >= 112 ? 4 : 2];
  if (size >= 104) extras.push(1 + Math.floor(rng() * 2));
  for (const type of extras) {
    place(type, 24, size * 0.95, 16, 30, (x, y) => dStart(x, y) > 24);
  }

  // ---- nests guard contested nodes
  const nests = [];
  const nestClear = (x, y) =>
    x > 4 && y > 4 && x < W - 4 && y < H - 4 && dStart(x, y) >= 17 &&
    !ore[Math.floor(y) * W + Math.floor(x)] &&
    nests.every((n) => Math.hypot(n.x - x, n.y - y) > 6);
  for (let k = 0; k < nodes.length; k += 2) {
    const n = nodes[k];
    const d = dStart(n.x, n.y);
    if (d < 17) continue;
    const toward = Math.atan2(H / 2 - n.y, W / 2 - n.x);
    for (let t = 0; t < 60; t++) {
      const a = toward + (rng() - 0.5) * (t < 20 ? 2.5 : 6.3);
      const rr = n.r + 2 + rng() * 1.5;
      const x = Math.floor(n.x + Math.cos(a) * rr) + 0.5, y = Math.floor(n.y + Math.sin(a) * rr) + 0.5;
      const mx = W - x, my = H - y;
      if (!nestClear(x, y) || Math.hypot(x - mx, y - my) <= 6) continue;
      // the road to tier 3 is never guarded by an alpha
      const level = d < 30 ? 1 : d < 46 || n.res === 'brimstone' ? 2 : 3;
      clear(x, y, 2.6);
      nests.push({ x, y, level }, { x: mx, y: my, level });
      break;
    }
  }

  // ---- connectivity: every node and nest reachable from start 0 (mirrors covers the rest)
  const flood = () => {
    const seen = new Uint8Array(N);
    const stack = [Math.floor(home.y) * W + Math.floor(home.x)];
    seen[stack[0]] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % W;
      for (const j of [x < W - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W < N ? i + W : -1, i - W]) {
        if (j >= 0 && !seen[j] && tile[j] === OPEN) { seen[j] = 1; stack.push(j); }
      }
    }
    return seen;
  };
  let seen = flood();
  for (const p of [starts[1], ...nodes, ...nests]) {
    if (!seen[Math.floor(p.y) * W + Math.floor(p.x)]) {
      lane([A, [p.x, p.y]], 2.8);
      seen = flood();
    }
  }
  for (let i = 0; i < N; i++) if (tile[i] === OPEN && !seen[i] && !seen[mirror(i)]) set(tile, i, ROCK);

  // ---- heights
  for (let i = 0; i < half; i++) {
    const x = i % W, y = (i / W) | 0;
    let h;
    if (tile[i] === ROCK) h = 1.2 + Math.min(1, Math.max(0, (hn(x / 3.5, y / 3.5) - 0.2) * 1.6)) * 1.8;
    else if (tile[i] === POOL) h = -0.8;
    else {
      const t = Math.min(1, Math.max(0, (dStart(x + 0.5, y + 0.5) - 8) / 7));
      h = 0.2 + (Math.min(1, Math.max(0, (hn(x / 9, y / 9) - 0.2) * 1.6)) * 0.6 - 0.2) * t;
    }
    set(height, i, h);
  }

  // ---- decorative props, clustered
  const props = [];
  const types = bio.props;
  const want = Math.max(320, Math.min(650, Math.round(N / 26)));
  const rocks = [];
  for (let i = 0; i < N; i++) if (tile[i] === ROCK) rocks.push(i);
  for (let attempt = 0; props.length < want && attempt < want * 4; attempt++) {
    const type = types[Math.floor(rng() * types.length)];
    const tall = TALL.has(type);
    let cx, cy;
    if (tall && rocks.length) {
      const i = rocks[Math.floor(rng() * rocks.length)];
      cx = (i % W) + rng(); cy = ((i / W) | 0) + rng();
    } else {
      cx = rng() * W; cy = rng() * H;
    }
    const n = tall ? 1 + Math.floor(rng() * 3) : 3 + Math.floor(rng() * 7);
    for (let k = 0; k < n && props.length < want; k++) {
      const x = cx + (rng() - 0.5) * (tall ? 2.4 : 5), y = cy + (rng() - 0.5) * (tall ? 2.4 : 5);
      if (x < 0.3 || y < 0.3 || x > W - 0.3 || y > H - 0.3 || dStart(x, y) < 7.2) continue;
      const i = Math.floor(y) * W + Math.floor(x);
      if (ore[i] || tile[i] === POOL) continue;
      // large props only on rock or right next to it
      if (tall && tile[i] !== ROCK && ![i - 1, i + 1, i - W, i + W].some((j) => tile[j] === ROCK)) continue;
      const s = tall ? 0.8 + rng() * 0.9 : 0.5 + rng() * 0.6;
      props.push({ type, x, y, s, rot: rng() * Math.PI * 2 });
    }
  }

  return { height, tile, ore, starts, nodes, nests, props };
}
