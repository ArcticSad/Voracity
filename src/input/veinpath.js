// Vein drawing: the line follows the hand. A VeinTrace turns cursor motion into a clean run of tiles,
// planVein says what laying those tiles would do and why some of them cannot be laid.
import { BUILDINGS } from '../config/buildings.js';

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const BELT = new Set(['vein', 'crossvein']);
/** small organs matter runs straight through, so a line may be drawn across them */
const THROUGH = new Set(['vein', 'crossvein', 'ganglion', 'valve']);
const EATS = new Set(['core', 'refine', 'hatch']);

const LANE = 0.8;      // how far (tiles, from the middle of the lane) the hand may wander before the line leaves it
const TURN = 1.4;      // how far a sideways stroke must run before its corner is fixed
const MEMORY = 1.6;    // tiles of recent motion that decide whether the hand has turned

const dirTo = (a, b) => (b[0] > a[0] ? 0 : b[1] > a[1] ? 1 : b[0] < a[0] ? 2 : 3);

/**
 * Follows one drag. Straight strokes stay in their lane whatever the hand wobbles, a clear turn fixes a
 * corner where it was made, and going back along the line takes it up again. Nothing already drawn moves,
 * except the corner being drawn right now, which slides with the hand until the turn is clear.
 */
export class VeinTrace {
  /** origin: the tile pressed; body: {x, y, size} when the drag starts on an organ, so the line leaves by the side the hand does */
  constructor(x, y, body = null) {
    this.body = body;
    this.corners = [[x, y]];
    this.axis = null;
    this.recent = [];
    this.end = [x, y];
    this.gone = !body;
  }

  /** Move the hand to (px, py) in tiles; `straight` keeps to one line from the last corner. */
  to(px, py, straight = false) {
    const t = [Math.floor(px), Math.floor(py)];
    if (!this.gone) this.leave(t);
    const p = [px, py];
    this.recent.push(p);
    const far = (q) => Math.abs(q[0] - px) + Math.abs(q[1] - py);
    while (this.recent.length > 2 && far(this.recent[1]) > MEMORY) this.recent.shift();

    let c = this.corners[this.corners.length - 1];
    if (this.axis === null) {
      if (t[0] === c[0] && t[1] === c[1]) { this.end = t; return this; }
      this.axis = Math.abs(px - c[0] - 0.5) >= Math.abs(py - c[1] - 0.5) ? 0 : 1;
      this.sign = 0;
    }
    // back over a fixed corner: take the corner up
    while (this.corners.length > 1 && (t[this.axis] - c[this.axis]) * this.sign <= 0) {
      this.corners.pop();
      this.axis = 1 - this.axis;
      const before = this.corners[this.corners.length - 1];
      this.sign = Math.sign(c[this.axis] - before[this.axis]);
      c = before;
    }
    const a = this.axis, b = 1 - a;
    if (this.corners.length === 1) {
      // the first stroke is free to change its mind about its direction while it is short
      const along = Math.abs(p[a] - c[a] - 0.5), across = Math.abs(p[b] - c[b] - 0.5);
      if ((along < 1.5 && across > along) || (straight && across > along)) {
        this.axis = b; this.end = this.settle(t, p, straight); return this;
      }
    }
    this.end = this.settle(t, p, straight);
    if (straight) return this;
    // a decided sideways stroke fixes its corner
    const off = Math.abs(p[b] - c[b] - 0.5), from = this.recent[0];
    const da = Math.abs(p[a] - from[a]), db = Math.abs(p[b] - from[b]);
    if (off >= TURN && db > 1 && db >= da * 2 && this.end[a] !== c[a]) {
      const corner = [...c];
      corner[a] = this.end[a];
      this.corners.push(corner);
      this.sign = Math.sign(p[b] - corner[b] - 0.5);
      this.axis = b;
      this.end = this.settle(t, p, false);
    }
    return this;
  }

  /** the tile the line ends on: in the lane unless the hand has really left it */
  settle(t, p, straight) {
    const c = this.corners[this.corners.length - 1], b = 1 - this.axis, end = [...t];
    if (straight || Math.abs(p[b] - c[b] - 0.5) <= LANE) end[b] = c[b];
    return end;
  }

  /** until the hand is clear of the organ it started on, the line starts at the side it is leaving by */
  leave(t) {
    const { x, y, size } = this.body;
    const cx = Math.max(x, Math.min(x + size - 1, t[0])), cy = Math.max(y, Math.min(y + size - 1, t[1]));
    this.corners = [[cx, cy]];
    this.axis = null;
    this.recent.length = 0;
    const out = Math.max(Math.abs(t[0] - cx), Math.abs(t[1] - cy));
    if (out) this.axis = Math.abs(t[0] - cx) >= Math.abs(t[1] - cy) ? 0 : 1;
    if (out >= 2) this.gone = true;
    this.sign = 0;
  }

  /** every tile of the line, in order of flow */
  get cells() {
    const out = [[...this.corners[0]]];
    const run = (x, y) => {
      let [cx, cy] = out[out.length - 1];
      while (cx !== x || cy !== y) {
        if (cx !== x) cx += Math.sign(x - cx); else cy += Math.sign(y - cy);
        out.push([cx, cy]);
      }
    };
    for (const c of this.corners.slice(1)) run(c[0], c[1]);
    const last = this.corners[this.corners.length - 1];
    if (this.axis === 1) { run(last[0], this.end[1]); run(this.end[0], this.end[1]); }
    else { run(this.end[0], last[1]); run(this.end[0], this.end[1]); }
    return out;
  }
}

/**
 * Everything laying a drawn line would do.
 * cells: [{x,y,dir,bad}] in order, path: the tiles to send with `veinPath`, ganglion: split tile or null.
 */
export function planVein(world, team, line, biomass = Infinity, costMul = 1) {
  const { W, H, map, occ, creep } = world;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const at = (x, y) => (inside(x, y) && occ[y * W + x] ? world.buildings.get(occ[y * W + x]) : null);
  const mine = (b) => b && b.team === team;
  const why = (x, y) => {
    if (!inside(x, y)) return 'Out of bounds';
    const i = y * W + x, b = at(x, y);
    if (map.tile[i] !== 0) return 'Blocked ground';
    if (creep?.[i] && creep[i] !== team + 1) return 'Enemy creep';
    if (b && !(mine(b) && THROUGH.has(b.kind))) return mine(b) ? `Cannot run through a ${BUILDINGS[b.kind].name}` : 'Occupied';
    return null;
  };
  const price = (kind) => Math.ceil(BUILDINGS[kind].cost.biomass * costMul - 1e-9);

  // leave the organ the drag began on
  const first = at(line[0][0], line[0][1]);
  const source = mine(first) && !THROUGH.has(first.kind) ? first : null;
  let start = 0;
  if (source) while (start < line.length && at(line[start][0], line[start][1])?.id === source.id) start++;
  const run = line.slice(start);

  // the line holds until the first tile it cannot use; an organ there is fed
  let n = 0;
  while (n < run.length && !why(run[n][0], run[n][1])) n++;
  let target = null, reason = null, tail = null;
  if (n < run.length) {
    const [x, y] = run[n], b = at(x, y);
    if (mine(b) && b.id !== source?.id && n) {
      target = b; tail = [x, y];
      if (run.slice(n).some(([cx, cy]) => at(cx, cy)?.id !== b.id)) reason = why(x, y);
    } else reason = why(x, y);
  }
  const good = run.slice(0, n), rest = target && !reason ? [] : run.slice(n).filter(([x, y]) => inside(x, y) && !(at(x, y) && at(x, y).id === (target ?? source)?.id));
  if (!good.length) {
    return {
      ok: false, reason: reason || 'Draw away from the organ', path: [], cost: 0, ganglion: null, source, target: null,
      cells: rest.map(([x, y], i) => ({ x, y, dir: rest[i + 1] ? dirTo([x, y], rest[i + 1]) : 0, bad: true })),
    };
  }
  // a line that stops beside a hungry organ feeds it, and the preview shows the last tile turning
  if (!tail && !reason) {
    const last = good[good.length - 1], prev = good[good.length - 2];
    const ahead = prev ? dirTo(prev, last) : 0;
    const eats = (d) => { const b = at(last[0] + DX[d], last[1] + DY[d]); return mine(b) && b.id !== source?.id && (EATS.has(BUILDINGS[b.kind].cat) || b.kind === 'ventricle') ? b : null; };
    const d = [ahead, (ahead + 1) % 4, (ahead + 3) % 4].find(eats);
    if (d !== undefined && !at(last[0], last[1])) { tail = [last[0] + DX[d], last[1] + DY[d]]; target = eats(d); }
  }

  const path = tail ? [...good, tail] : good;
  let cost = 0, ganglion = null;
  const cells = good.map(([x, y], i) => {
    const next = path[i + 1], prev = good[i - 1], old = at(x, y);
    let dir = next ? dirTo([x, y], next) : prev ? dirTo(prev, [x, y]) : 0;
    let price1 = 0, kind = 'vein';
    if (!old) price1 = price('vein');
    else if (old.kind === 'vein') {
      const f = at(x + DX[old.rot], y + DY[old.rot]);
      const flowsOn = mine(f) && !(f.kind === 'vein' && f.rot === (old.rot + 2) % 4) && BUILDINGS[f.kind].cat !== 'extract';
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
  cells.push(...rest.map(([x, y], i) => ({ x, y, dir: rest[i + 1] ? dirTo([x, y], rest[i + 1]) : cells[cells.length - 1].dir, kind: 'vein', bad: true })));
  return { ok: !reason, reason, cells, path, cost, ganglion, source, target };
}
