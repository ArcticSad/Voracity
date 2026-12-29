// Navigation grid, cached flow fields and the unit spatial hash.
import { BUILDINGS } from '../config/buildings.js';

const states = new WeakMap();
const MAX_FIELDS = 64;
const FIELDS_PER_TICK = 2; // one whole-map Dijkstra is a few ms
const ORGAN_COST = 60; // extra cost for chewing through an enemy organ tile
const CELL = 2;
const OWN_COST = 3;    // the brood slips through its own living flesh, but prefers open ground
const WALL = 8;        // solid code of a wall: it stops its own side too

function state(world) {
  let s = states.get(world);
  if (!s) {
    const n = world.W * world.H;
    s = {
      W: world.W, H: world.H,
      solid: new Uint8Array(n), // 0 open, 1 terrain, 2+team organ, WALL+team wall
      occCopy: new Int32Array(n).fill(-1),
      version: 0, fields: new Map(), budget: FIELDS_PER_TICK,
      want: new Set(), // fields asked for when the budget was gone, first come first served
      cw: Math.ceil(world.W / CELL), ch: Math.ceil(world.H / CELL),
      head: null, next: new Int32Array(1024), list: [],
      heapN: new Int32Array(n * 8), heapK: new Int32Array(n * 8),
    };
    s.head = new Int32Array(s.cw * s.ch).fill(-1);
    states.set(world, s);
  }
  return s;
}

/** Bring the walk grid up to date with world.occ. Cheap when nothing changed. */
export function syncGrid(world) {
  const s = state(world);
  const occ = world.occ, copy = s.occCopy, tile = world.map.tile;
  let changed = false;
  for (let i = 0; i < copy.length; i++) {
    const id = occ[i];
    if (id === copy[i]) continue;
    copy[i] = id;
    let v = tile[i] !== 0 ? 1 : 0;
    if (!v && id) {
      const b = world.buildings.get(id);
      if (b && (BUILDINGS[b.kind]?.cat !== 'logistics' || b.kind === 'ventricle')) v = (b.kind === 'carapace' ? WALL : 2) + b.team;
    }
    if (v !== s.solid[i]) { s.solid[i] = v; changed = true; }
  }
  // old fields stay usable until there is budget to replace them
  if (changed) s.version++;
  return s;
}

export function resetBudget(world) {
  const s = state(world);
  s.budget = FIELDS_PER_TICK;
  for (const key of s.want) {
    if (s.budget <= 0) break;
    s.want.delete(key);
    build(s, key);
  }
}

function build(s, key) {
  const team = key % 4;
  const f = compute(s, (key - team) / 4, team);
  f.version = s.version;
  s.budget--;
  s.fields.delete(key);
  s.fields.set(key, f);
  if (s.fields.size > MAX_FIELDS) s.fields.delete(s.fields.keys().next().value);
  return f;
}
export function navState(world) { return state(world); }

export function solidAt(s, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= s.W || ty >= s.H) return 1;
  return s.solid[ty * s.W + tx];
}

/** Team that owns the organ behind a solid code. */
export const solidTeam = (v) => (v >= WALL ? v - WALL : v - 2);
const stops = (v, team) => v !== 0 && v !== 2 + team;
/** Does the tile under (x,y) stop a body of this team? Own organs (not walls) let it through. */
export function blocksAt(s, x, y, team) { return stops(solidAt(s, x, y), team); }

/** Can a body of radius r walk the straight segment? Without a team every organ is in the way. */
export function walkLine(s, x0, y0, x1, y1, r = 0.3, team = -9) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
  if (d < 1e-6) return !blocksAt(s, x1, y1, team);
  const n = Math.ceil(d / 0.35);
  const ox = (-dy / d) * r, oy = (dx / d) * r;
  for (let i = 1; i <= n; i++) {
    const x = x0 + (dx * i) / n, y = y0 + (dy * i) / n;
    if (blocksAt(s, x + ox, y + oy, team) || blocksAt(s, x - ox, y - oy, team)) return false;
  }
  return true;
}

/** Centre of the open tile nearest to (x,y); (x,y) itself if already open. */
export function nearestOpen(s, x, y, maxR = 12) {
  if (!solidAt(s, x, y)) return { x, y };
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let r = 1; r <= maxR; r++) {
    let best = null, bd = Infinity;
    for (let ty = cy - r; ty <= cy + r; ty++) {
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (Math.max(Math.abs(tx - cx), Math.abs(ty - cy)) !== r) continue;
        if (solidAt(s, tx + 0.5, ty + 0.5)) continue;
        const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
        if (d < bd) { bd = d; best = { x: tx + 0.5, y: ty + 0.5 }; }
      }
    }
    if (best) return best;
  }
  return { x, y };
}

const NX = [1, -1, 0, 0, 1, 1, -1, -1];
const NY = [0, 0, 1, -1, 1, -1, 1, -1];

function compute(s, goal, team) {
  const { W, H, solid, heapN, heapK } = s;
  const n = W * H;
  const dist = new Int32Array(n).fill(0x7fffffff);
  const next = new Int32Array(n).fill(-1);
  let len = 0;
  const push = (node, key) => {
    let i = len++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapK[p] <= key) break;
      heapN[i] = heapN[p]; heapK[i] = heapK[p]; i = p;
    }
    heapN[i] = node; heapK[i] = key;
  };
  dist[goal] = 0;
  push(goal, 0);
  while (len) {
    const node = heapN[0], key = heapK[0];
    const ln = heapN[--len], lk = heapK[len];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= len) break;
      if (c + 1 < len && heapK[c + 1] < heapK[c]) c++;
      if (heapK[c] >= lk) break;
      heapN[i] = heapN[c]; heapK[i] = heapK[c]; i = c;
    }
    heapN[i] = ln; heapK[i] = lk;
    if (key > dist[node]) continue;
    const x = node % W, y = (node / W) | 0;
    // stepping from a neighbour INTO this node pays this node's organ cost
    const at = solid[node];
    const extra = at < 2 ? 0 : solidTeam(at) === team ? (at >= WALL ? 0 : OWN_COST) : ORGAN_COST;
    for (let d = 0; d < 8; d++) {
      const ax = x + NX[d], ay = y + NY[d];
      if (ax < 0 || ay < 0 || ax >= W || ay >= H) continue;
      const m = ay * W + ax;
      const v = solid[m];
      if (v === 1 || (v >= 2 && (team > 1 || v === WALL + team))) continue;
      if (d >= 4 && (stops(solid[y * W + ax], team) || stops(solid[ay * W + x], team))) continue; // no corner cutting
      const nd = key + (d < 4 ? 10 : 14) + extra;
      if (nd < dist[m]) { dist[m] = nd; next[m] = node; push(m, nd); }
    }
  }
  return { goal, team, dist, next };
}

/**
 * Flow field toward a tile. When this tick's build budget is spent an outdated field is handed out,
 * or null if there is none, and the request is queued.
 */
export function getField(world, x, y, team) {
  const s = state(world);
  const tx = Math.max(0, Math.min(s.W - 1, Math.floor(x)));
  const ty = Math.max(0, Math.min(s.H - 1, Math.floor(y)));
  const key = (ty * s.W + tx) * 4 + team;
  const f = s.fields.get(key);
  if (f) {
    s.fields.delete(key);
    s.fields.set(key, f);
    if (f.version === s.version) return f;
  }
  if (s.budget > 0 && !s.want.size) return build(s, key);
  s.want.add(key);
  return f ?? null;
}

// ---------------- spatial hash ----------------

export function rebuildHash(world) {
  const s = state(world);
  const list = s.list;
  list.length = 0;
  s.head.fill(-1);
  for (const u of world.units.values()) if (!u.dead) list.push(u);
  if (s.next.length < list.length) s.next = new Int32Array(list.length * 2);
  for (let i = 0; i < list.length; i++) {
    const u = list[i];
    const cx = Math.max(0, Math.min(s.cw - 1, (u.x / CELL) | 0));
    const cy = Math.max(0, Math.min(s.ch - 1, (u.y / CELL) | 0));
    const c = cy * s.cw + cx;
    s.next[i] = s.head[c];
    s.head[c] = i;
  }
  return s;
}

/** Call cb(unit, distSq) for every live unit whose centre is within r of (x,y). */
export function queryUnits(world, x, y, r, cb) {
  const s = state(world);
  const x0 = Math.max(0, ((x - r) / CELL) | 0), x1 = Math.min(s.cw - 1, ((x + r) / CELL) | 0);
  const y0 = Math.max(0, ((y - r) / CELL) | 0), y1 = Math.min(s.ch - 1, ((y + r) / CELL) | 0);
  const r2 = r * r, list = s.list, next = s.next;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      for (let i = s.head[cy * s.cw + cx]; i >= 0; i = next[i]) {
        const u = list[i];
        if (u.dead) continue;
        const d2 = (u.x - x) * (u.x - x) + (u.y - y) * (u.y - y);
        if (d2 <= r2) cb(u, d2);
      }
    }
  }
}

export function unitsInRadius(world, x, y, r) {
  const out = [];
  queryUnits(world, x, y, r, (u) => out.push(u));
  return out;
}
