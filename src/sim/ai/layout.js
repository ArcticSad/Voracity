// Factory layout for the AI: reads its own organs, routes veins with A*, and returns "plans"
// (lists of pieces to build). Pure and read-only: nothing here issues commands.
import { BUILDINGS } from '../../config/buildings.js';
import { RI } from '../../config/resources.js';
import { mul } from '../mods.js';
import { DX, DY } from '../util.js';

const EXTRACT = new Set(['gnawer', 'proboscis']);
const PRODUCER = new Set(['gnawer', 'proboscis', 'gizzard', 'cortex', 'bilevat', 'helix']);
const NONE = 0, OUT = 1, IN = 2, CROSS = 3;
const MAX_STATES = 30000;
const SHORT_STATES = 5000; // supply lines start at the Heart: a long search means no way through

export class Layout {
  constructor(world, teamId) {
    this.world = world;
    this.team = teamId;
    this.W = world.W;
    this.H = world.H;
    const n = this.W * this.H;
    this.at = new Array(n);          // own organ per tile
    this.blocked = new Uint8Array(n); // terrain, organs, enemy creep
    this.cls = new Uint8Array(n);     // class of own vein tiles
    this.prodAdj = new Uint8Array(n); // tile touches a producer
    this.sipAdj = new Uint16Array(n); // bitmask of siphon resources touching the tile
    this.outAdj = new Uint8Array(n);  // tile touches a heart-bound vein
    this.inRes = new Uint16Array(n);  // resources carried by an input vein
    this.best = new Float64Array(n * 4);
    this.from = new Int32Array(n * 4);
    this.stamp = new Int32Array(n * 4);
    this.gen = 0;
    this.heart = null;
    this.danger = [];         // wild nests still alive: stay out of their reach
    this.resOf = new Map();   // siphons the planner has switched off keep their resource
  }

  heartB() { return this.world.buildings.get(this.world.teams[this.team].heartId); }

  nearNest(x, y, r = 10) { return this.danger.some((n) => (n.x - x) ** 2 + (n.y - y) ** 2 < r * r); }

  onRim(x, y) {
    const h = this.heart;
    return (x >= h.x && x < h.x + h.size && (y === h.y - 1 || y === h.y + h.size))
      || (y >= h.y && y < h.y + h.size && (x === h.x - 1 || x === h.x + h.size));
  }

  inside(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }

  /** Visit the 4-neighbour rim of a square footprint: cb(x, y, outwardDir). */
  rim(x, y, s, cb) {
    for (let d = 0; d < 4; d++) {
      for (let k = 0; k < s; k++) {
        const tx = d === 0 ? x + s : d === 2 ? x - 1 : x + k;
        const ty = d === 1 ? y + s : d === 3 ? y - 1 : y + k;
        if (this.inside(tx, ty)) cb(tx, ty, d);
      }
    }
  }

  /** Rebuild the tile picture from the world (own organs, and enemy organs this team has seen). */
  analyze() {
    const { world, W, team } = this;
    const vis = world.vis[team];
    this.heart = this.heartB();
    const mine = team + 1;
    for (let i = 0; i < this.blocked.length; i++) {
      this.at[i] = null;
      this.blocked[i] = world.map.tile[i] !== 0 || (world.creep[i] && world.creep[i] !== mine && vis[i]) ? 1 : 0;
    }
    this.cls.fill(0); this.prodAdj.fill(0); this.sipAdj.fill(0); this.outAdj.fill(0); this.inRes.fill(0);
    const own = [];
    for (const b of world.buildings.values()) {
      const isMine = b.team === team;
      if (!isMine && !vis[b.y * W + b.x]) continue;
      for (let y = b.y; y < b.y + b.size; y++) {
        for (let x = b.x; x < b.x + b.size; x++) {
          this.blocked[y * W + x] = 1;
          if (isMine) this.at[y * W + x] = b;
        }
      }
      if (isMine) own.push(b);
    }
    this.own = own;
    const veins = own.filter((b) => b.kind === 'vein' || b.kind === 'crossvein');
    for (const b of veins) {
      const i = b.y * W + b.x;
      this.cls[i] = b.kind === 'crossvein' ? CROSS : this.flowClass(b);
    }
    for (const b of own) {
      if (PRODUCER.has(b.kind)) this.rim(b.x, b.y, b.size, (x, y) => { this.prodAdj[y * W + x] = 1; });
      const res = b.kind === 'siphon' ? b.res ?? this.resOf.get(b.id) : null;
      if (res != null) {
        const bit = 1 << RI[res];
        this.rim(b.x, b.y, 1, (x, y, d) => {
          this.sipAdj[y * W + x] |= bit;
          this.markFed(x, y, d, bit);
        });
      }
    }
    // a splitter behaves like a tap of its own: nothing else may run beside it
    for (const b of own) {
      if (b.kind !== 'ganglion') continue;
      const i = b.y * W + b.x;
      this.cls[i] = IN;
      this.rim(b.x, b.y, 1, (x, y) => { this.sipAdj[y * W + x] |= this.inRes[i]; });
    }
    for (const b of veins) {
      if (this.cls[b.y * W + b.x] === OUT) this.rim(b.x, b.y, 1, (x, y) => { this.outAdj[y * W + x] = 1; });
    }
  }

  /** Mark the input line(s) fed by something that offers items into (x,y) travelling `dir`. */
  markFed(x, y, dir, bit) {
    const stack = [[x, y, dir]];
    for (let n = 0; n < 300 && stack.length; n++) {
      const [cx, cy, d] = stack.pop();
      if (!this.inside(cx, cy)) continue;
      const i = cy * this.W + cx, v = this.at[i];
      if (!v || (this.inRes[i] & bit)) continue;
      if (v.kind === 'vein') {
        if (v.rot === (d + 2) % 4) continue;
        this.inRes[i] |= bit;
        stack.push([cx + DX[v.rot], cy + DY[v.rot], v.rot]);
      } else if (v.kind === 'crossvein') {
        stack.push([cx + DX[d], cy + DY[d], d]);
      } else if (v.kind === 'ganglion') {
        this.inRes[i] |= bit;
        for (let e = 0; e < 4; e++) if (e !== (d + 2) % 4) stack.push([cx + DX[e], cy + DY[e], e]);
      }
    }
  }

  /** Input veins of one resource that can be turned into a splitter to start a branch. */
  taps(bit) {
    const { W } = this, out = [];
    for (const v of this.own) {
      if (v.kind !== 'vein' && v.kind !== 'ganglion') continue;
      const i = v.y * W + v.x;
      if (this.inRes[i] !== bit || this.prodAdj[i] || (this.sipAdj[i] & ~bit)) continue;
      let ok = true, source = v.kind === 'ganglion';
      this.rim(v.x, v.y, 1, (x, y, d) => {
        const j = y * W + x, o = this.at[j];
        if (!o) return;
        if (o.kind === 'siphon') { source = true; return; }
        if (o.kind === 'vein' && o.rot === (d + 2) % 4) source = true;
        if ((o.kind === 'vein' || o.kind === 'ganglion') && this.inRes[j] !== bit) ok = false;
        if (o.kind === 'crossvein') ok = false;
      });
      if (ok && source) out.push(v);
    }
    return out;
  }

  /** Where does a vein tile eventually deliver? */
  flowClass(start) {
    let b = start, dir = start.rot, x = start.x, y = start.y;
    for (let n = 0; n < 300; n++) {
      if (b.kind === 'vein') dir = b.rot;
      x += DX[dir]; y += DY[dir];
      b = this.inside(x, y) ? this.at[y * this.W + x] : null;
      if (!b) return IN; // dangling: treat as fragile
      if (b.kind === 'heart') return OUT;
      if (b.kind !== 'vein' && b.kind !== 'crossvein') return IN;
    }
    return IN;
  }

  cost(kind) {
    const m = mul(this.world.teams[this.team], 'build.cost');
    const out = {};
    for (const [r, n] of Object.entries(BUILDINGS[kind].cost)) out[r] = Math.ceil(n * m - 1e-9);
    return out;
  }

  addCost(total, kind) {
    const c = this.cost(kind);
    for (const r in c) total[r] = (total[r] ?? 0) + c[r];
    return total;
  }

  /** Terrain/occupancy/creep check for an organ footprint (ignores cost). */
  footprintOk(kind, x, y) {
    const def = BUILDINGS[kind], s = def.size, { world, W } = this;
    if (x < 1 || y < 1 || x + s >= this.W || y + s >= this.H) return false;
    for (let ty = y; ty < y + s; ty++) {
      for (let tx = x; tx < x + s; tx++) {
        const i = ty * W + tx;
        if (this.blocked[i] || world.occ[i]) return false;
        if (world.creep[i] && world.creep[i] !== this.team + 1) return false;
        if (def.needsCreep && kind !== 'polyp' && world.creep[i] !== this.team + 1) return false;
      }
    }
    return true;
  }

  /** A producer must not touch an input line (it would push its output into it). */
  producerClear(x, y, s) {
    let ok = true;
    this.rim(x, y, s, (tx, ty) => {
      const c = this.cls[ty * this.W + tx];
      if (c === IN || c === CROSS) ok = false;
    });
    return ok;
  }

  /** Would units still be able to leave every hatchery if these footprints became solid? */
  exitsOk(extra) {
    const { W, H, world } = this;
    const n = W * H;
    const solid = new Uint8Array(n);
    for (let i = 0; i < n; i++) solid[i] = world.map.tile[i] !== 0 ? 1 : 0;
    const hatch = [];
    for (const b of this.own) {
      if (BUILDINGS[b.kind].cat === 'logistics') continue;
      for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) solid[y * W + x] = 1;
      if (BUILDINGS[b.kind].cat === 'hatch') hatch.push(b);
    }
    for (const e of extra) {
      const s = BUILDINGS[e.kind].size;
      if (BUILDINGS[e.kind].cat === 'logistics') continue;
      for (let y = e.y; y < e.y + s; y++) for (let x = e.x; x < e.x + s; x++) solid[y * W + x] = 1;
      if (BUILDINGS[e.kind].cat === 'hatch') hatch.push({ x: e.x, y: e.y, size: s });
    }
    if (!hatch.length) return true;
    const goal = world.map.starts[1 - this.team];
    const seen = new Uint8Array(n);
    const q = [];
    // flood from the middle of the map side of the enemy start
    const gx = Math.floor(goal.x), gy = Math.floor(goal.y);
    for (let r = 3; r < 9 && !q.length; r++) {
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
        const i = (gy + dy) * W + gx + dx;
        if (!solid[i] && !seen[i]) { seen[i] = 1; q.push(i); }
      }
    }
    while (q.length) {
      const i = q.pop(), x = i % W;
      if (x > 0 && !seen[i - 1] && !solid[i - 1]) { seen[i - 1] = 1; q.push(i - 1); }
      if (x < W - 1 && !seen[i + 1] && !solid[i + 1]) { seen[i + 1] = 1; q.push(i + 1); }
      if (i >= W && !seen[i - W] && !solid[i - W]) { seen[i - W] = 1; q.push(i - W); }
      if (i + W < n && !seen[i + W] && !solid[i + W]) { seen[i + W] = 1; q.push(i + W); }
    }
    return hatch.every((b) => {
      let ok = false;
      this.rim(b.x, b.y, b.size, (x, y) => { if (seen[y * W + x]) ok = true; });
      return ok;
    });
  }

  /**
   * A* for a vein line. starts: [{x,y,dir,cost,src}] first cells (dir = travel direction into them).
   * isGoal(x,y,dir) -> true if a vein facing `dir` into (x,y) completes the line.
   * ok(i, terminal) -> may a new vein occupy tile i. hx/hy: heuristic target.
   */
  route(starts, isGoal, ok, hx, hy, taken, sink = null, toll = null, limit = SHORT_STATES) {
    const { W, world } = this;
    const gen = ++this.gen;
    const { best, from, stamp } = this;
    const heap = [];
    const crossed = new Map();
    const push = (s, g, f) => {
      let i = heap.length;
      heap.push(null);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= f) break;
        heap[i] = heap[p]; i = p;
      }
      heap[i] = { s, g, f };
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
          if (heap[c].f >= last.f) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = last;
      }
      return top;
    };
    const h = (x, y) => Math.abs(x - hx) + Math.abs(y - hy);
    const startInfo = new Map();
    const relax = (x, y, d, g, parent, cross) => {
      const s = (y * W + x) * 4 + d;
      if (stamp[s] === gen && best[s] <= g) return false;
      stamp[s] = gen; best[s] = g; from[s] = parent;
      if (cross) crossed.set(s, cross); else crossed.delete(s);
      push(s, g, g + h(x, y) * 0.95);
      return true;
    };
    for (const st of starts) {
      const i = st.y * W + st.x;
      if (taken.has(i) || !ok(i, true)) continue;
      if (relax(st.x, st.y, st.dir, st.cost + 1 + (this.onRim(st.x, st.y) ? 9 : 0), -1)) startInfo.set((i) * 4 + st.dir, st);
    }
    let count = 0;
    while (heap.length && count++ < limit) {
      const { s, g } = pop();
      if (g > best[s]) continue;
      const i = s >> 2, d = s & 3, x = i % W, y = (i / W) | 0;
      const last = !!sink && sink(i);
      for (let k = 0; k < 4; k++) {
        const e = k === 0 ? d : k === 1 ? (d + 1) % 4 : k === 2 ? (d + 3) % 4 : -1;
        if (e < 0) continue;
        let nx = x + DX[e], ny = y + DY[e];
        if (!this.inside(nx, ny)) continue;
        const turn = e === d ? 0 : 0.15;
        if (isGoal(nx, ny, e)) return this.trace(s, e, startInfo, crossed);
        if (last) continue;
        // hop through perpendicular veins with crossveins
        const cross = [];
        let ni = ny * W + nx;
        while (e === d || cross.length) {
          if (!this.crossable(ni, e, taken)) break;
          cross.push(ni);
          nx += DX[e]; ny += DY[e];
          if (!this.inside(nx, ny)) break;
          ni = ny * W + nx;
          if (cross.length > 3) break;
        }
        if (!this.inside(nx, ny)) continue;
        if (cross.length && isGoal(nx, ny, e)) continue;
        if (taken.has(ni) || this.blocked[ni] || world.occ[ni] || !ok(ni, false)) continue;
        // turning on a cell right before a crossing is fine; the crossing itself is straight
        let step = 1 + turn + cross.length * 4 + (world.map.ore[ni] ? 3 : 0) + (this.nearNest(nx, ny, 9) ? 8 : 0)
          // lines running along the Heart rim would wall off future siphons
          + (this.onRim(nx, ny) ? 9 : 0) + (toll ? toll(nx, ny) : 0);
        relax(nx, ny, e, g + step, s, cross.length ? cross : null);
      }
    }
    return null;
  }

  /** Can a line travelling in direction e hop straight over the vein on tile ni? */
  crossable(ni, e, taken) {
    const v = this.at[ni];
    return !!v && v.kind === 'vein' && v.rot % 2 !== e % 2 && !taken.has(ni)
      && !this.prodAdj[ni] && !this.sipAdj[ni] && !this.hasFeeder(v);
  }

  /** First free cell leaving (x,y) in direction d, hopping over up to 3 veins: {x, y, pre} or null. */
  beyond(x, y, d, taken) {
    const pre = [];
    for (let k = 0; k < 4; k++) {
      const tx = x + DX[d] * k, ty = y + DY[d] * k;
      if (!this.inside(tx, ty)) return null;
      const i = ty * this.W + tx;
      if (!this.crossable(i, d, taken)) return { x: tx, y: ty, pre };
      pre.push(i);
    }
    return null;
  }

  /** Does another vein side-feed v? Turning it into a crossvein would cut that branch off. */
  hasFeeder(v) {
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const x = v.x + DX[d], y = v.y + DY[d];
      if (!this.inside(x, y)) continue;
      const o = this.at[y * this.W + x];
      if (!o) continue;
      if (o.kind === 'vein' && o.rot === (d + 2) % 4) {
        if (o.rot !== v.rot) n++;
      } else if (PRODUCER.has(o.kind)) n++;
    }
    return n > 0;
  }

  /** Cells of the found line. Terminal cells are flagged when the goal check happens on the next tile. */
  trace(s, lastDir, startInfo, crossed) {
    const { W } = this;
    const cells = [];
    let dir = lastDir, cur = s;
    for (;;) {
      const i = cur >> 2;
      cells.push({ kind: 'vein', x: i % W, y: (i / W) | 0, rot: dir });
      const parent = this.from[cur];
      if (parent < 0) break;
      const e = cur & 3;
      const cross = crossed.get(cur);
      if (cross) {
        for (let k = cross.length - 1; k >= 0; k--) cells.push({ kind: 'cross', x: cross[k] % W, y: (cross[k] / W) | 0, rot: e });
      }
      dir = e;
      cur = parent;
    }
    const st = startInfo.get(cur), src = st?.src ?? null;
    cells.reverse();
    for (let k = (st?.pre?.length ?? 0) - 1; k >= 0; k--) cells.unshift({ kind: 'cross', x: st.pre[k] % W, y: (st.pre[k] / W) | 0, rot: st.dir });
    return { cells, src };
  }

  /** Heart rim tiles where a siphon for resource r could go. */
  siphonSpots(r, taken) {
    const h = this.heart, out = [], world = this.world, mine = this.team + 1;
    const bit = 1 << r;
    this.rim(h.x, h.y, h.size, (x, y, d) => {
      const i = y * this.W + x;
      if (this.blocked[i] || world.occ[i] || world.creep[i] !== mine || taken.has(i)) return;
      // veins beside the tap would drink from it, unless the new line turns that one into a crossing
      let ok = true, must = null;
      if (this.outAdj[i] || true) this.rim(x, y, 1, (ax, ay, side) => {
        const j = ay * this.W + ax;
        const c = this.cls[j];
        if (c === NONE || c === CROSS || (c === IN && this.inRes[j] === bit)) return;
        if (must === null && this.crossable(j, side, taken)) must = side;
        else ok = false;
      });
      if (ok) out.push({ x, y, d, must });
    });
    return out;
  }

  /** Line carrying `res` out of the Heart into the organ footprint. Returns pieces or null. */
  inputLine(res, target, taken, planned) {
    const r = RI[res], bit = 1 << r, { W } = this;
    const { x, y, size: s } = target;
    const refinery = PRODUCER.has(target.kind);
    const inTarget = (tx, ty) => tx >= x && ty >= y && tx < x + s && ty < y + s;
    const touching = (tx, ty) => (tx >= x && tx < x + s && (ty === y - 1 || ty === y + s))
      || (ty >= y && ty < y + s && (tx === x - 1 || tx === x + s));
    const siphons = this.own.filter((b) => b.kind === 'siphon' && (b.res ?? this.resOf.get(b.id)) === res)
      .concat(planned.filter((p) => p.kind === 'siphon' && p.res === res));
    for (const sp of siphons) if (touching(sp.x, sp.y)) return [];

    const ok = (i) => {
      const tx = i % W, ty = (i / W) | 0;
      if (this.blocked[i] || this.world.occ[i]) return false;
      if (this.prodAdj[i] || (this.sipAdj[i] & ~bit)) return false;
      for (const p of planned) {
        if (p.kind === 'siphon' && p.res !== res && Math.abs(p.x - tx) + Math.abs(p.y - ty) === 1) return false;
      }
      return true;
    };
    const starts = [];
    for (const sp of siphons) {
      // at most two lines per siphon
      let feeding = 0;
      this.rim(sp.x, sp.y, 1, (tx, ty, d) => {
        const v = this.at[ty * W + tx];
        if (v && v.kind === 'vein' && v.rot !== (d + 2) % 4) feeding++;
      });
      if (feeding >= 3) continue;
      this.rim(sp.x, sp.y, 1, (tx, ty, d) => starts.push({ x: tx, y: ty, dir: d, cost: 0, src: null }));
    }
    for (const v of this.taps(bit)) {
      const piece = { kind: 'ganglion', x: v.x, y: v.y, rot: 0 };
      if (touching(v.x, v.y)) return v.kind === 'ganglion' ? [] : [piece];
      this.rim(v.x, v.y, 1, (tx, ty, d) => {
        starts.push({ x: tx, y: ty, dir: d, cost: 3, src: v.kind === 'ganglion' ? null : piece });
      });
    }
    for (const sp of this.siphonSpots(r, taken)) {
      // a new siphon right against the organ needs no vein at all
      if (sp.must === null && touching(sp.x, sp.y)) {
        const piece = { kind: 'siphon', x: sp.x, y: sp.y, rot: 0, res };
        taken.add(sp.y * W + sp.x);
        return [piece];
      }
      this.rim(sp.x, sp.y, 1, (tx, ty, d) => {
        if (sp.must !== null && d !== sp.must) return;
        const from = this.beyond(tx, ty, d, taken);
        if (!from || inTarget(from.x, from.y)) return;
        const h = this.heart;
        if (from.x >= h.x && from.y >= h.y && from.x < h.x + h.size && from.y < h.y + h.size) return;
        starts.push({ x: from.x, y: from.y, pre: from.pre, dir: d, cost: 8 + from.pre.length * 4, src: { kind: 'siphon', x: sp.x, y: sp.y, rot: 0, res } });
      });
    }
    const found = this.route(
      starts.filter((st) => !inTarget(st.x, st.y)),
      (tx, ty) => inTarget(tx, ty),
      ok, x + (s >> 1), y + (s >> 1), taken,
      // a refinery pushes into any vein it touches, so a line may only touch it with its last cell
      refinery ? (i) => touching(i % W, (i / W) | 0) : null,
    );
    if (!found) return null;
    const pieces = [];
    if (found.src) {
      pieces.push(found.src);
      taken.add(found.src.y * W + found.src.x);
    }
    for (const c of found.cells) { pieces.push(c); taken.add(c.y * W + c.x); }
    return pieces;
  }

  /** Line from a producer footprint to the Heart (or a trunk that already reaches it). */
  outputLine(target, taken, planned) {
    const { W } = this, h = this.heart;
    const { x, y, size: s } = target;
    const inHeart = (tx, ty) => tx >= h.x && ty >= h.y && tx < h.x + h.size && ty < h.y + h.size;
    const sipNear = (tx, ty) => planned.some((p) => p.kind === 'siphon' && Math.abs(p.x - tx) + Math.abs(p.y - ty) === 1);
    let direct = false;
    const starts = [];
    this.rim(x, y, s, (tx, ty, d) => {
      const i = ty * W + tx;
      if (inHeart(tx, ty) || this.cls[i] === OUT) direct = true;
      else if (!taken.has(i) && !this.world.occ[i] && !this.blocked[i]) starts.push({ x: tx, y: ty, dir: d, cost: this.world.map.ore[i] ? 3 : 0 });
    });
    if (direct) return [];
    // the Heart rim is where siphons go: after a few trunks, everything else has to merge into one
    let entries = 0;
    this.rim(h.x, h.y, h.size, (tx, ty) => { if (this.cls[ty * W + tx] === OUT) entries++; });
    const crowded = entries >= 3;
    const byHeart = (tx, ty) => (tx >= h.x && tx < h.x + h.size && (ty === h.y - 1 || ty === h.y + h.size))
      || (ty >= h.y && ty < h.y + h.size && (tx === h.x - 1 || tx === h.x + h.size));
    const found = this.route(
      starts,
      (tx, ty, dir) => {
        if (inHeart(tx, ty)) return !crowded;
        const i = ty * W + tx;
        const v = this.at[i];
        return this.cls[i] === OUT && v.kind === 'vein' && v.rot !== (dir + 2) % 4;
      },
      (i) => !this.sipAdj[i] && !sipNear(i % W, (i / W) | 0) && !this.blocked[i] && !this.world.occ[i] && !(crowded && byHeart(i % W, (i / W) | 0)),
      h.x + 2, h.y + 2, taken, null,
      // extractor trunks keep out of the Heart's yard where organs will need siphon lines: they merge further out
      s === 2 ? (tx, ty) => (Math.max(Math.abs(tx - h.x - 2), Math.abs(ty - h.y - 2)) <= 7 ? 2.5 : 0) : null,
      s === 2 ? MAX_STATES : SHORT_STATES,
    );
    if (!found) return null;
    for (const c of found.cells) taken.add(c.y * W + c.x);
    return found.cells;
  }

  finish(organ, lines) {
    const pieces = [organ];
    const cost = this.addCost({}, organ.kind);
    let len = 0;
    for (const p of lines) {
      pieces.push(p);
      this.addCost(cost, p.kind === 'cross' ? 'crossvein' : p.kind);
      len += p.kind === 'siphon' ? 6 : p.kind === 'cross' ? 3 : 1;
    }
    return { organ, pieces, cost, len };
  }

  /** A refinery or hatchery close to the Heart with its supply lines. inputs: resource ids. */
  planConsumer(kind, inputs) {
    const h = this.heart;
    if (!h) return null;
    const s = BUILDINGS[kind].size, refinery = PRODUCER.has(kind);
    const cx = h.cx, cy = h.cy;
    const enemy = this.world.map.starts[1 - this.team];
    const cands = [];
    for (let y = h.y - 12; y <= h.y + 14; y++) {
      for (let x = h.x - 12; x <= h.x + 14; x++) {
        if (!this.footprintOk(kind, x, y)) continue;
        if (refinery && !this.producerClear(x, y, s)) continue;
        const gx = Math.max(h.x - (x + s), x - (h.x + h.size), 0);
        const gy = Math.max(h.y - (y + s), y - (h.y + h.size), 0);
        // one tile gap (room for siphons) is ideal; flush against the Heart wastes its rim
        const gap = gx + gy;
        let d = gap === 0 ? 12 : gap === 1 ? 0 : gap * 2;
        d += Math.hypot(x + s / 2 - cx, y + s / 2 - cy) * 0.3;
        d += Math.hypot(x - enemy.x, y - enemy.y) * (kind === 'broodpit' || kind === 'warden' ? 0.03 : -0.03);
        cands.push({ x, y, d });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    let best = null, good = 0, tries = 0;
    for (const c of cands) {
      if (tries++ > 36 || good >= 4 || (best && c.d > best.score)) break;
      const organ = { kind, x: c.x, y: c.y, size: s, rot: 0 };
      const taken = new Set();
      for (let y = c.y; y < c.y + s; y++) for (let x = c.x; x < c.x + s; x++) taken.add(y * this.W + x);
      const lines = [];
      let fail = false;
      for (const res of inputs) {
        const l = this.inputLine(res, organ, taken, lines);
        if (!l) { fail = true; break; }
        lines.push(...l);
      }
      if (!fail && refinery) {
        const l = this.outputLine(organ, taken, lines);
        if (!l) fail = true;
        else lines.push(...l);
      }
      if (fail) continue;
      if (!this.exitsOk([organ])) continue;
      const plan = this.finish(organ, lines);
      plan.score = c.d + plan.len;
      good++;
      if (!best || plan.score < best.score) best = plan;
    }
    return best;
  }

  /** Extractor spots on creep for a resource, best ore coverage first. */
  extractorSpots(res) {
    const ore = RI[res] + 1, { W, world } = this, h = this.heart;
    const kind = ore <= 2 ? 'gnawer' : 'proboscis';
    const seen = new Set(), out = [];
    for (const node of world.map.nodes) {
      if (node.res !== res) continue;
      const R = Math.ceil(node.r) + 1;
      for (let y = Math.floor(node.y) - R; y <= node.y + R; y++) {
        for (let x = Math.floor(node.x) - R; x <= node.x + R; x++) {
          const key = y * W + x;
          if (seen.has(key) || !this.inside(x, y)) continue;
          seen.add(key);
          if (!this.footprintOk(kind, x, y) || this.nearNest(x + 1, y + 1, 9.5)) continue;
          let n = 0, other = 0;
          for (let j = 0; j < 4; j++) {
            const o = world.map.ore[(y + (j >> 1)) * W + x + (j & 1)];
            if (o === ore) n++;
            else if (BUILDINGS[kind].ores.includes(o)) other++;
          }
          if (n < 2 || other >= n || !this.producerClear(x, y, 2)) continue;
          out.push({ kind, x, y, n, d: Math.hypot(x + 1 - h.cx, y + 1 - h.cy) });
        }
      }
    }
    return out.sort((a, b) => b.n * 14 - b.d - (a.n * 14 - a.d));
  }

  planExtractor(res, bad) {
    if (!this.heart) return null;
    let tries = 0;
    for (const c of this.extractorSpots(res)) {
      const key = c.kind + c.x + ',' + c.y;
      if (bad.has(key)) continue;
      if (tries++ > 6) break;
      const organ = { kind: c.kind, x: c.x, y: c.y, size: 2, rot: 0 };
      const taken = new Set();
      for (let j = 0; j < 4; j++) taken.add((c.y + (j >> 1)) * this.W + c.x + (j & 1));
      const line = this.outputLine(organ, taken, []);
      if (!line || !this.exitsOk([organ])) { bad.set(key, this.world.time); continue; }
      const plan = this.finish(organ, line);
      plan.key = key;
      return plan;
    }
    return null;
  }

  /** A free-standing organ (spine, synapse, mortar) on creep as near (tx,ty) as possible. */
  planNear(kind, tx, ty, radius = 14, avoid = 2) {
    const s = BUILDINGS[kind].size, h = this.heart;
    const cands = [];
    for (let y = Math.floor(ty) - radius; y <= ty + radius; y++) {
      for (let x = Math.floor(tx) - radius; x <= tx + radius; x++) {
        if (!this.inside(x, y) || !this.footprintOk(kind, x, y)) continue;
        // keep off ore and leave the Heart rim for siphons
        let bad = false;
        for (let j = 0; j < s * s && !bad; j++) if (this.world.map.ore[(y + ((j / s) | 0)) * this.W + x + (j % s)]) bad = true;
        if (bad) continue;
        if (h && x + s > h.x - avoid && x < h.x + h.size + avoid && y + s > h.y - avoid && y < h.y + h.size + avoid) continue;
        cands.push({ x, y, d: Math.hypot(x + s / 2 - tx, y + s / 2 - ty) });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands.slice(0, 8)) {
      const organ = { kind, x: c.x, y: c.y, size: s, rot: 0 };
      if (this.exitsOk([organ])) return this.finish(organ, []);
    }
    return null;
  }

  /** Walk distance from a point over open terrain. */
  distanceField(x, y) {
    const { W, H, world } = this;
    const dist = new Int16Array(W * H).fill(32767);
    const s = Math.floor(y) * W + Math.floor(x);
    dist[s] = 0;
    const q = [s];
    for (let k = 0; k < q.length; k++) {
      const i = q[k], cx = i % W, d = dist[i] + 1;
      for (const j of [cx > 0 ? i - 1 : -1, cx < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H || dist[j] <= d || world.map.tile[j] !== 0) continue;
        dist[j] = d;
        q.push(j);
      }
    }
    return dist;
  }

  /** Next polyp toward a point: the legal spot that gets closest to it. */
  planPolyp(field, minGain = 4) {
    const { W, H, world } = this;
    const mine = this.team + 1;
    let have = 32767;
    for (let i = 0; i < W * H; i++) if (world.creep[i] === mine && field[i] < have) have = field[i];
    // sources still growing count as reach already bought
    for (const b of this.own) {
      if (b.kind !== 'polyp') continue;
      const d = field[b.y * W + b.x];
      if (d - 8 < have) have = Math.max(0, d - 8);
    }
    if (have <= 2) return null;
    let best = null, bd = Infinity;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (field[i] >= bd || field[i] > have - 1 || this.blocked[i] || world.occ[i] || world.map.ore[i] || this.nearNest(x + 0.5, y + 0.5)) continue;
        if (!this.creepWithin(x, y, 3)) continue;
        best = { x, y };
        bd = field[i];
      }
    }
    if (!best || have - bd < Math.min(minGain, have - 2)) return null;
    const organ = { kind: 'polyp', x: best.x, y: best.y, size: 1, rot: 0 };
    if (!this.exitsOk([organ])) return null;
    return this.finish(organ, []);
  }

  creepWithin(x, y, r) {
    const mine = this.team + 1, { W, H, world } = this;
    for (let ty = Math.max(0, y - r); ty <= Math.min(H - 1, y + r); ty++) {
      for (let tx = Math.max(0, x - r); tx <= Math.min(W - 1, x + r); tx++) {
        if (world.creep[ty * W + tx] === mine) return true;
      }
    }
    return false;
  }
}

export { NONE, OUT, IN, CROSS, EXTRACT, PRODUCER };
