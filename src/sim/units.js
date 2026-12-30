// Unit behaviour, movement, formations and commands.
import { CHAMPION } from '../config/champions.js';
import { UNITS, NEUTRAL_AGGRO, NEUTRAL_LEASH } from '../config/units.js';
import { has } from './mods.js';
import { emit } from './util.js';
import { syncGrid, navState, resetBudget, getField, walkLine, nearestOpen, solidAt, rebuildHash, queryUnits, blocksAt, solidTeam } from './pathing.js';
import {
  prepareCombat, stats, findTarget, lookup, alive, isBuilding, isTurret, canSee, edgeDist, damageUnit, damageBuilding, splash,
} from './combat.js';
import { spawnProjectile } from './projectiles.js';
import { SIG, toggleRoot, strikeDamage, shout } from './signatures.js';

export { damageUnit, damageBuilding, killUnit, stepTurrets } from './combat.js';
export { queryUnits, unitsInRadius, rebuildHash } from './pathing.js';

const TURN = 12;
const MAX_QUEUE = 16;
const bodyR = (r) => Math.min(r, 0.42); // terrain collision radius: big bodies still fit a 1-tile gap

export function spawnUnit(world, team, kind, x, y) {
  const def = UNITS[kind];
  if (!def) return null;
  const nav = syncGrid(world);
  x = Math.max(0.5, Math.min(world.W - 0.5, x));
  y = Math.max(0.5, Math.min(world.H - 0.5, y));
  if (!def.fly && solidAt(nav, x, y)) ({ x, y } = nearestOpen(nav, x, y));
  const maxHp = maxHpOf(world, team, kind);
  world.nextId ??= 1;
  const u = {
    id: world.nextId++, team, kind, x, y, px: x, py: y, a: world.rng() * Math.PI * 2, hp: maxHp, maxHp,
    order: { t: 'idle' }, queue: [], cd: 0, atk: 0, moving: false, targetId: null, targetOrgan: false, slow: 0, dot: 0,
    home: { x, y }, dead: false, vx: 0, vy: 0, acqT: world.rng() * 0.3, lastHit: -99,
  };
  world.units.set(u.id, u);
  return u;
}

function maxHpOf(world, team, kind) {
  const t = world.teams[team];
  return UNITS[kind].hp * (t?.mods?.mul?.['unit.hp'] ?? 1) * (t?.mods?.mul?.[kind + '.hp'] ?? 1);
}

export function initUnits(world) {
  syncGrid(world);
  const groups = { 1: [['prowler', 3], ['spitjaw', 1]], 2: [['prowler', 5], ['spitjaw', 3]], 3: [['alpha', 1], ['prowler', 4], ['spitjaw', 2]] };
  for (const nest of world.map.nests ?? []) {
    let i = 0;
    for (const [kind, count] of groups[nest.level] ?? groups[1]) {
      for (let k = 0; k < count; k++, i++) {
        const a = i * 2.4, r = 0.55 * Math.sqrt(i) * 1.4;
        const u = spawnUnit(world, 2, kind, nest.x + Math.cos(a) * r, nest.y + Math.sin(a) * r);
        u.nest = { x: u.x, y: u.y };
      }
    }
  }
}

// ---------------- commands ----------------

function setOrder(u, order, queued) {
  if (queued && u.order.t !== 'idle' && u.order.t !== 'hold') {
    if (u.queue.length < MAX_QUEUE) u.queue.push(order);
    return;
  }
  u.queue.length = 0;
  begin(u, order);
}

function begin(u, order) {
  u.order = order;
  u.targetId = null;
  u.chasing = u.returning = u.arrived = false;
  u.blockId = null;
  u.best = Infinity;
  u.stall = 0;
  u.acqT = 0;
  u.losT = 0;
}

function finish(u) {
  u.home = { x: u.x, y: u.y };
  const next = u.queue.shift();
  if (next) begin(u, next);
  else {
    begin(u, { t: 'idle' });
    u.arrived = true;
  }
}

/** Distinct destination per unit around (x,y): melee in front, ranged behind, paths uncrossed. */
export function formation(world, units, x, y) {
  const nav = syncGrid(world);
  const n = units.length;
  if (n === 1) return new Map([[units[0].id, nearestOpen(nav, x, y)]]);
  let cx = 0, cy = 0, sum = 0, big = 0;
  for (const u of units) {
    const r = UNITS[u.kind].radius;
    cx += u.x; cy += u.y; sum += r; big = Math.max(big, r);
  }
  cx /= n; cy /= n;
  let fx = x - cx, fy = y - cy;
  const fl = Math.hypot(fx, fy);
  if (fl < 0.01) { fx = 1; fy = 0; } else { fx /= fl; fy /= fl; }
  const lx = -fy, ly = fx;
  const gap = Math.min(big * 2, (sum / n) * 2 + 0.35) + 0.2;
  const cols = Math.ceil(Math.sqrt(n * 1.8));
  const rows = Math.ceil(n / cols);
  const role = (u) => {
    const d = UNITS[u.kind];
    return d.heal ? 3 : d.range >= 6 ? 2 : d.range > 2 ? 1 : 0;
  };
  const sorted = units.slice().sort((a, b) => role(a) - role(b)
    || ((b.x - cx) * fx + (b.y - cy) * fy) - ((a.x - cx) * fx + (a.y - cy) * fy) || a.id - b.id);
  const out = new Map();
  for (let row = 0; row < rows; row++) {
    const line = sorted.slice(row * cols, (row + 1) * cols)
      .sort((a, b) => (a.x * lx + a.y * ly) - (b.x * lx + b.y * ly) || a.id - b.id);
    const depth = ((rows - 1) / 2 - row) * gap;
    line.forEach((u, i) => {
      const side = (i - (line.length - 1) / 2) * gap;
      const sx = Math.max(0.5, Math.min(world.W - 0.5, x + fx * depth + lx * side));
      const sy = Math.max(0.5, Math.min(world.H - 0.5, y + fy * depth + ly * side));
      out.set(u.id, UNITS[u.kind].fly ? { x: sx, y: sy } : nearestOpen(nav, sx, sy));
    });
  }
  return out;
}

export function handleUnitCommand(world, teamId, cmd) {
  const units = [];
  const ids = Array.isArray(cmd.units) || cmd.units instanceof Set ? new Set(cmd.units) : [];
  for (const id of ids) {
    const u = world.units.get(id);
    if (u && !u.dead && u.team === teamId) units.push(u);
  }
  if (cmd.t === 'root') {
    for (const u of units) {
      if (!toggleRoot(u)) continue;
      setOrder(u, { t: 'idle' }, false);
      u.home = { x: u.x, y: u.y };
      u.vx = u.vy = 0;
    }
    return;
  }
  // a rooted garden ignores army attack orders, but a plain move order pulls it up
  if (cmd.t === 'move') { for (const u of units) if (u.rooted) u.rooted = false; }
  else if (cmd.t === 'amove' || cmd.t === 'attack') units.splice(0, units.length, ...units.filter((u) => !u.rooted));
  if (!units.length) return;
  const queued = !!cmd.queue;
  if (cmd.t === 'move' || cmd.t === 'amove') {
    if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return;
    const x = Math.max(0.5, Math.min(world.W - 0.5, cmd.x)), y = Math.max(0.5, Math.min(world.H - 0.5, cmd.y));
    const slots = formation(world, units, x, y);
    const goal = nearestOpen(navState(world), x, y);
    for (const u of units) {
      const s = slots.get(u.id);
      setOrder(u, { t: cmd.t, x: s.x, y: s.y, gx: goal.x, gy: goal.y }, queued);
    }
  } else if (cmd.t === 'attack') {
    let target = world.units.get(cmd.target);
    let organ = false;
    if (!target || target.team === teamId) { target = world.buildings.get(cmd.target); organ = true; }
    if (!target || target.team === teamId) return;
    for (const u of units) setOrder(u, { t: 'attack', target: target.id, organ, x: organ ? target.cx : target.x, y: organ ? target.cy : target.y }, queued);
  } else if (cmd.t === 'stop' || cmd.t === 'hold') {
    for (const u of units) {
      setOrder(u, { t: cmd.t === 'stop' ? 'idle' : 'hold' }, false);
      u.home = { x: u.x, y: u.y };
      u.vx = u.vy = 0;
    }
  }
}

// ---------------- stepping ----------------

const canHit = (def, t) => isBuilding(t) || def.hitsAir || !UNITS[t.kind].fly;

/** Steer toward (dx,dy), following the flow field toward (gx,gy) when the straight line is blocked. */
function steer(world, nav, u, def, dx, dy, gx, gy, dt, speed) {
  let tx = dx, ty = dy, metric = Math.hypot(dx - u.x, dy - u.y), viaField = false;
  u.blockId = null;
  if (!def.fly) {
    const r = bodyR(def.radius) * 0.85;
    u.losT -= dt;
    if (u.losT <= 0 || Math.abs(u.losX - dx) + Math.abs(u.losY - dy) > 0.8) {
      u.los = walkLine(nav, u.x, u.y, dx, dy, r, u.team);
      u.losT = 0.2;
      u.losX = dx; u.losY = dy;
    }
    if (!u.los) {
      let fx = gx, fy = gy;
      if (Math.floor(u.x) === Math.floor(gx) && Math.floor(u.y) === Math.floor(gy)) { fx = dx; fy = dy; }
      const f = getField(world, fx, fy, u.team);
      const W = nav.W;
      let node = f ? Math.floor(u.y) * W + Math.floor(u.x) : -1;
      if (node >= 0 && f.next[node] >= 0) {
        viaField = true;
        metric = f.dist[node] / 10;
        for (let i = 0; i < 4; i++) {
          node = f.next[node];
          if (node < 0) break;
          const nx = (node % W) + 0.5, ny = ((node / W) | 0) + 0.5;
          const v = nav.solid[node];
          if (v >= 2 && solidTeam(v) !== u.team) {
            // sealed in: chew through
            if (i === 0) u.blockId = world.occ[node];
            if (i === 0) { tx = nx; ty = ny; }
            break;
          }
          if (i > 0 && !walkLine(nav, u.x, u.y, nx, ny, r, u.team)) break;
          tx = nx; ty = ny;
        }
      }
    }
  }
  if (viaField !== u.viaField) { u.viaField = viaField; u.best = Infinity; }
  const ex = tx - u.x, ey = ty - u.y, d = Math.hypot(ex, ey);
  if (d < 1e-4) return metric;
  u.wx = (ex / d) * speed;
  u.wy = (ey / d) * speed;
  return metric;
}

function ringPoint(world, nav, u, def, t) {
  const R = UNITS[t.kind].radius + def.radius + 0.1;
  const base = Math.atan2(u.y - t.y, u.x - t.x);
  const step = Math.max(0.5, 2 * Math.asin(Math.min(1, def.radius / R)));
  for (let k = 0; k < 9; k++) {
    const a = base + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * step;
    const x = t.x + Math.cos(a) * R, y = t.y + Math.sin(a) * R;
    if (!def.fly && solidAt(nav, x, y)) continue;
    let free = true;
    queryUnits(world, x, y, def.radius * 1.4, (o) => { if (o !== u && o !== t && o.team === u.team && !o.moving) free = false; });
    if (free) return a;
  }
  return base;
}

function approach(world, nav, u, def, t, dt, speed) {
  let dx, dy, gx, gy;
  if (isBuilding(t)) {
    const h = t.size / 2;
    const nx = Math.max(t.cx - h, Math.min(t.cx + h, u.x)), ny = Math.max(t.cy - h, Math.min(t.cy + h, u.y));
    const d = Math.hypot(u.x - nx, u.y - ny) || 1;
    const off = bodyR(def.radius) + 0.15;
    dx = nx + ((u.x - nx) / d) * off; dy = ny + ((u.y - ny) / d) * off;
    gx = t.cx; gy = t.cy;
  } else {
    dx = gx = t.x; dy = gy = t.y;
    const d = Math.hypot(t.x - u.x, t.y - u.y);
    if (def.range < 2 && d < 3.5) {
      if (u.ringId !== t.id || u.ringT <= 0) { u.ang = ringPoint(world, nav, u, def, t); u.ringId = t.id; u.ringT = 0.4; }
      u.ringT -= dt;
      const R = UNITS[t.kind].radius + def.radius + 0.1;
      const px = t.x + Math.cos(u.ang) * R, py = t.y + Math.sin(u.ang) * R;
      if (Math.hypot(px - u.x, py - u.y) > 0.2) { dx = px; dy = py; }
    }
  }
  steer(world, nav, u, def, dx, dy, gx, gy, dt, speed);
}

function attack(world, u, def, st, t) {
  const team = world.teams[u.team];
  let cd = st.cd;
  if (u.rageT > 0) cd /= 1.5;
  if (world.time < u.grief) cd /= 1.25;
  if (u.songT > 0) cd /= SIG.song.atkSpeed;
  if (u.hp < u.maxHp * 0.4 && has(team, 'frenzy')) cd /= 1.4;
  u.cd = cd;
  u.atk = 1;
  let dmg = st.dmg;
  if (has(team, 'homecreep') && world.creep?.[Math.floor(u.y) * world.W + Math.floor(u.x)] === u.team + 1) dmg *= 1.15;
  dmg = strikeDamage(world, u, def, t, dmg);
  if (u.grand) dmg *= CHAMPION.dmg;
  const tx = isBuilding(t) ? t.cx : t.x, ty = isBuilding(t) ? t.cy : t.y;
  emit(world, 'attack', { id: u.id, kind: u.kind, x: u.x, y: u.y, tx, ty, team: u.team });
  if (def.shout) shout(world, u, def, t, dmg);
  else if (def.proj) {
    spawnProjectile(world, def.proj, u, t, dmg, {
      aoe: def.aoe, vsBuilding: def.vsBuilding, chains: def.chains, falloff: def.chainFalloff,
    });
  } else if (def.aoe > 0) {
    let px = tx, py = ty;
    if (isBuilding(t)) {
      const h = t.size / 2;
      px = Math.max(t.cx - h, Math.min(t.cx + h, u.x)); py = Math.max(t.cy - h, Math.min(t.cy + h, u.y));
    }
    splash(world, u.team, px, py, def.aoe, dmg, u, { air: false, vsBuilding: def.vsBuilding });
  } else if (isBuilding(t)) damageBuilding(world, t, dmg * def.vsBuilding, u);
  else damageUnit(world, t, dmg, u);
}

/** Fight t from where we are, or close in. Returns false when it cannot be reached without moving. */
function engage(world, nav, u, def, st, t, dt, speed, mobile) {
  const gap = edgeDist(u.x, u.y, t) - def.radius;
  const slack = u.firing === t.id ? 0.3 : 0.02;
  const tx = isBuilding(t) ? t.cx : t.x, ty = isBuilding(t) ? t.cy : t.y;
  if (def.minRange && gap + def.radius < def.minRange) {
    u.firing = null;
    if (!mobile) return false;
    const d = Math.hypot(u.x - tx, u.y - ty) || 1;
    u.wx = ((u.x - tx) / d) * speed; u.wy = ((u.y - ty) / d) * speed;
    return true;
  }
  if (gap <= st.range + slack) {
    u.firing = t.id;
    u.face = Math.atan2(ty - u.y, tx - u.x);
    if (u.cd <= 0) attack(world, u, def, st, t);
    return true;
  }
  u.firing = null;
  if (!mobile) return false;
  approach(world, nav, u, def, t, dt, speed);
  return true;
}

function acquire(world, u, def, st, current) {
  const hold = u.order.t === 'hold';
  let r = Math.max(def.sight, st.range + 0.5);
  if (hold) r = st.range + def.radius;
  else if (u.team === 2) r = NEUTRAL_AGGRO;
  const found = findTarget(world, u.team, u.x, u.y, r, { air: def.hitsAir, minRange: hold ? def.minRange : 0 });
  if (!current) return found;
  if (!found || found === current) return current;
  const lowly = (e) => isBuilding(e) && !isTurret(e);
  if (lowly(current) && !lowly(found)) return found;
  const reach = st.range + def.radius;
  if (edgeDist(u.x, u.y, current) > reach + 0.3 && edgeDist(u.x, u.y, found) <= reach && !lowly(found)) return found;
  return current;
}

function fight(world, nav, u, def, st, dt, speed) {
  const o = u.order;
  const hold = o.t === 'hold';
  u.acqT -= dt;

  if (o.t === 'attack') {
    const t = lookup(world, o.target, o.organ);
    if (!alive(world, t) || t.team === u.team) { finish(u); return; }
    if (!canHit(def, t) || (!isBuilding(t) && !canSee(world, u.team, t))) {
      // lost sight: go to where it was last seen
      begin(u, { t: 'amove', x: o.x, y: o.y, gx: o.x, gy: o.y });
      return;
    }
    o.x = isBuilding(t) ? t.cx : t.x; o.y = isBuilding(t) ? t.cy : t.y;
    u.targetId = t.id; u.targetOrgan = isBuilding(t);
    engage(world, nav, u, def, st, t, dt, speed, true);
    if (u.blockId) chew(world, nav, u, def, st, dt, speed);
    return;
  }

  let t = u.targetId == null ? null : lookup(world, u.targetId, u.targetOrgan);
  if (t && (!alive(world, t) || t.team === u.team || !canHit(def, t) || !canSee(world, u.team, t))) { t = null; u.acqT = 0; }

  if (o.t !== 'move') {
    if (u.returning) {
      const h = u.nest ?? u.home;
      if (Math.hypot(u.x - h.x, u.y - h.y) < 2) u.returning = false;
      else if (u.team === 2) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.1 * dt);
      t = null;
    } else if (u.acqT <= 0) {
      u.acqT = 0.3;
      t = acquire(world, u, def, st, t);
      if (!t && u.attacker != null && world.time - u.lastHit < 1.5 && !hold) {
        const a = lookup(world, u.attacker, u.attackerOrgan);
        if (alive(world, a) && a.team !== u.team && canHit(def, a) && canSee(world, u.team, a)) t = a;
      }
    }
  } else t = null;

  if (t && o.t === 'idle') {
    const h = u.nest ?? u.home;
    const leash = u.team === 2 ? NEUTRAL_LEASH : Math.max(def.sight, st.range) + 4;
    if (Math.hypot(u.x - h.x, u.y - h.y) > leash) {
      t = null;
      u.returning = true;
      u.best = Infinity; u.stall = 0;
    }
  }

  u.targetId = t ? t.id : null;
  if (t) {
    u.targetOrgan = isBuilding(t);
    const mobile = !hold;
    if (o.t === 'idle') u.chasing = true;
    if (engage(world, nav, u, def, st, t, dt, speed, mobile)) {
      if (u.blockId) chew(world, nav, u, def, st, dt, speed);
      return;
    }
    u.targetId = null;
  }
  u.firing = null;

  if (o.t === 'move' || o.t === 'amove') travel(world, nav, u, def, st, dt, speed);
  else if (o.t === 'idle' && (u.chasing || u.returning)) {
    const h = u.nest ?? u.home;
    const d = Math.hypot(u.x - h.x, u.y - h.y);
    if (d < 0.6) { u.chasing = u.returning = false; }
    else steer(world, nav, u, def, h.x, h.y, h.x, h.y, dt, speed);
  }
}

/** Attack the enemy organ standing in the path. */
function chew(world, nav, u, def, st, dt, speed) {
  const b = world.buildings.get(u.blockId);
  if (!b || b.team === u.team) return;
  if (edgeDist(u.x, u.y, b) - def.radius <= st.range + 0.02) {
    u.wx = u.wy = 0;
    u.face = Math.atan2(b.cy - u.y, b.cx - u.x);
    if (u.cd <= 0 && st.dmg > 0) attack(world, u, def, st, b);
  }
}

function travel(world, nav, u, def, st, dt, speed) {
  const o = u.order;
  const d = Math.hypot(o.x - u.x, o.y - u.y);
  if (d < 0.14) { finish(u); return; }
  const metric = steer(world, nav, u, def, o.x, o.y, o.gx ?? o.x, o.gy ?? o.y, dt, Math.min(speed, d * 5 + 0.3));
  if (u.blockId) { chew(world, nav, u, def, st, dt, speed); u.stall = 0; return; }
  if (metric < u.best - 0.2) { u.best = metric; u.stall = 0; } else u.stall += dt;

  // settle: close to the slot and the way is full of kin that already stopped
  if (d < 1.2 + def.radius * 4 && u.stall > 0.15) {
    let settled = false;
    queryUnits(world, u.x, u.y, def.radius + 1, (v, d2) => {
      if (v === u || v.team !== u.team || !(v.arrived || v.order.t === 'hold')) return;
      const touch = def.radius + UNITS[v.kind].radius + 0.12;
      if (d2 <= touch * touch) settled = true;
    });
    if (settled || u.stall > 0.7) { finish(u); u.wx = u.wy = 0; return; }
  }
  if (u.stall > 6) { finish(u); return; }
  if (u.stall > 1.2 && u.stall < 1.8) {
    // sidestep out of a jam
    const s = u.id & 1 ? 1 : -1;
    const wx = u.wx;
    u.wx = (wx - u.wy * s) * 0.7;
    u.wy = (u.wy + wx * s) * 0.7;
    u.losT = 0;
  }
}

function mend(world, nav, u, def, st, dt, speed) {
  const o = u.order;
  const mobile = o.t === 'idle' || o.t === 'amove' || o.t === 'attack';
  u.acqT -= dt;
  let t = u.targetId == null ? null : world.units.get(u.targetId);
  if (t && (t.dead || t.team !== u.team || t.hp >= t.maxHp)) t = null;
  if (u.acqT <= 0) {
    u.acqT = 0.3;
    let best = 1;
    let pick = null;
    queryUnits(world, u.x, u.y, o.t === 'move' || o.t === 'hold' ? st.range + 0.5 : def.sight, (v) => {
      if (v === u || v.team !== u.team) return;
      const f = v.hp / v.maxHp;
      if (f < best) { best = f; pick = v; }
    });
    t = pick;
  }
  u.targetId = t ? t.id : null;
  u.targetOrgan = false;
  if (o.t === 'attack') { begin(u, { t: 'amove', x: o.x, y: o.y, gx: o.x, gy: o.y }); return; }
  if (t) {
    const gap = edgeDist(u.x, u.y, t) - def.radius;
    if (gap <= st.range) {
      t.hp = Math.min(t.maxHp, t.hp + st.heal * dt);
      u.atk = 1;
      u.healT = (u.healT ?? 0) - dt;
      if (u.healT <= 0) {
        u.healT = 0.5;
        emit(world, 'heal', { x: u.x, y: u.y, tx: t.x, ty: t.y, team: u.team });
      }
      if (o.t !== 'move') { u.face = Math.atan2(t.y - u.y, t.x - u.x); return; }
    } else if (mobile) { steer(world, nav, u, def, t.x, t.y, t.x, t.y, dt, speed); return; }
  }
  if (o.t === 'move' || o.t === 'amove') travel(world, nav, u, def, st, dt, speed);
}

function separate(world, list) {
  for (const u of list) {
    if (u.dead) continue;
    const def = UNITS[u.kind];
    queryUnits(world, u.x, u.y, def.radius + 1.15, (v) => {
      if (v.id <= u.id) return;
      const dv = UNITS[v.kind];
      if (def.fly !== dv.fly) return;
      let dx = v.x - u.x, dy = v.y - u.y;
      let d = Math.hypot(dx, dy);
      const min = def.radius + dv.radius;
      const over = min - d;
      if (over <= 0.03) return;
      if (d < 1e-4) { const a = u.id * 2.39996; dx = Math.cos(a); dy = Math.sin(a); d = 1; }
      let mu = def.radius ** 3, mv = dv.radius ** 3;
      if (u.firing != null) mu *= 3;
      if (u.rooted) mu *= 1000;
      if (v.rooted) mv *= 1000;
      if (v.firing != null) mv *= 3;
      if (u.team === v.team) {
        // movers shove idle kin out of the way
        const um = u.wx || u.wy, vm = v.wx || v.wy;
        if (um && !vm && v.order.t === 'idle') mv *= 0.2;
        if (vm && !um && u.order.t === 'idle') mu *= 0.2;
      }
      let su = mv / (mu + mv);
      const uh = u.order.t === 'hold', vh = v.order.t === 'hold';
      if (uh !== vh) su = uh ? 0 : 1;
      if (!u.rooted !== !v.rooted) su = u.rooted ? 0 : 1; // a garden is planted, even against a holder
      const push = (over - 0.02) * 0.6;
      const nx = (dx / d) * push, ny = (dy / d) * push;
      u.x -= nx * su; u.y -= ny * su;
      v.x += nx * (1 - su); v.y += ny * (1 - su);
    });
  }
}

function collide(world, nav, u, def, dt) {
  u.x = Math.max(def.radius, Math.min(world.W - def.radius, u.x));
  u.y = Math.max(def.radius, Math.min(world.H - def.radius, u.y));
  if (def.fly) return;
  if (blocksAt(nav, u.x, u.y, u.team)) {
    // never rest inside rock, a wall or a foreign organ
    if (!blocksAt(nav, u.px, u.py, u.team)) { u.x = u.px; u.y = u.py; }
    else ({ x: u.x, y: u.y } = nearestOpen(nav, u.x, u.y));
  }
  const r = bodyR(def.radius);
  const okX = u.x, okY = u.y;
  const tx = Math.floor(u.x), ty = Math.floor(u.y);
  for (let cy = ty - 1; cy <= ty + 1; cy++) {
    for (let cx = tx - 1; cx <= tx + 1; cx++) {
      if ((cx === tx && cy === ty) || !blocksAt(nav, cx + 0.5, cy + 0.5, u.team)) continue;
      const nx = Math.max(cx, Math.min(cx + 1, u.x)), ny = Math.max(cy, Math.min(cy + 1, u.y));
      const dx = u.x - nx, dy = u.y - ny, d = Math.hypot(dx, dy);
      if (d >= r || d < 1e-6) continue;
      u.x = nx + (dx / d) * r;
      u.y = ny + (dy / d) * r;
    }
  }
  // crossing own flesh is fine, stopping there is not: ease the body out
  if (!u.wx && !u.wy && solidAt(nav, u.x, u.y)) {
    const out = nearestOpen(nav, u.x, u.y);
    const dx = out.x - u.x, dy = out.y - u.y, d = Math.hypot(dx, dy);
    if (d > 1e-4) {
      const step = Math.min(d, 2.5 * dt);
      // straight out, or round by one axis if the diagonal would clip something shut
      const sx = (dx / d) * step, sy = (dy / d) * step;
      if (!blocksAt(nav, u.x + sx, u.y + sy, u.team)) { u.x += sx; u.y += sy; }
      else if (sx && !blocksAt(nav, u.x + sx, u.y, u.team)) u.x += sx;
      else if (sy && !blocksAt(nav, u.x, u.y + sy, u.team)) u.y += sy;
    }
  }
  if (blocksAt(nav, u.x, u.y, u.team)) { u.x = okX; u.y = okY; }
}

export function stepUnits(world, dt) {
  const nav = syncGrid(world);
  resetBudget(world);
  prepareCombat(world);
  rebuildHash(world);
  const list = [...world.units.values()];
  const mire = world.teams.map((t) => has(t, 'mirecreep'));

  for (const u of list) {
    if (u.dead) continue;
    const def = UNITS[u.kind];
    const team = world.teams[u.team];
    u.px = u.x; u.py = u.y;
    u.wx = u.wy = 0;
    u.face = null;
    u.blockId = null;
    if (u.cd > 0) u.cd -= dt;
    if (u.atk > 0) u.atk = Math.max(0, u.atk - dt * 4);
    if (u.rageT > 0) u.rageT -= dt;
    if (u.songT > 0) u.songT -= dt;
    if (u.slow > 0) u.slow = Math.max(0, u.slow - dt);
    if (u.dot > 0) {
      u.dot -= dt;
      damageUnit(world, u, 4 * dt, { team: u.dotTeam, kind: 'corrosive' }, { pierceArmor: true });
      if (u.dead) continue;
    }
    if (u.hp < u.maxHp && has(team, 'livingsoil') && world.creep[Math.floor(u.y) * world.W + Math.floor(u.x)] === u.team + 1) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.015 * dt);
    if (u.kind === 'skitter' && has(team, 'mitosis')) {
      u.age = (u.age ?? 0) + dt;
      if (u.age >= 45) {
        u.age = 0;
        if ((world.used?.[u.team] ?? team.psyche) + 1 <= team.psycheCap) {
          const twin = spawnUnit(world, u.team, 'skitter', u.x + 0.3, u.y + 0.2);
          if (twin) { world.used[u.team]++; twin.order = { ...u.order }; emit(world, 'hatch', { id: twin.id, kind: 'skitter', from: u.id, team: u.team, x: twin.x, y: twin.y }); }
        }
      }
    }
    if (u.hp < u.maxHp && world.time - u.lastHit > 5 && has(team, 'regrowth')) {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.02 * dt);
    }
    if (u.stunT > 0) { u.stunT -= dt; u.vx = u.vy = 0; u.firing = null; continue; }

    const st = stats(world, u.team, u.kind);
    let speed = st.speed;
    if (u.rageT > 0) speed *= 1.5;
    if (u.songT > 0) speed *= SIG.song.speed;
    if (u.slow > 0) speed *= 0.6;
    if (!def.fly && world.creep) {
      const owner = world.creep[Math.floor(u.y) * world.W + Math.floor(u.x)] - 1;
      if (owner >= 0 && owner !== u.team && mire[owner]) speed *= 0.75;
    }
    if (u.rooted || u.root > 0) { u.targetId = null; u.firing = null; continue; }
    if (def.heal) mend(world, nav, u, def, st, dt, speed);
    else fight(world, nav, u, def, st, dt, speed);
  }

  for (const u of list) {
    if (u.dead) continue;
    const k = Math.min(1, dt * 12);
    if (u.wx || u.wy) {
      u.vx += (u.wx - u.vx) * k;
      u.vy += (u.wy - u.vy) * k;
    } else u.vx = u.vy = 0; // stop dead: no sliding through targets or slots
    u.x += u.vx * dt;
    u.y += u.vy * dt;
  }

  rebuildHash(world);
  separate(world, list);

  for (const u of list) {
    if (u.dead) continue;
    const def = UNITS[u.kind];
    collide(world, nav, u, def, dt);
    const moved = Math.hypot(u.x - u.px, u.y - u.py) / dt;
    u.moving = moved > 0.4;
    if (u.moving) u.movedAt = world.time;
    // shoved idle units stay where they were put
    if (u.order.t === 'idle' && !u.chasing && !u.returning) { u.home.x = u.x; u.home.y = u.y; }
    let want = u.face;
    if (want == null && (u.wx || u.wy)) want = Math.atan2(u.wy, u.wx);
    if (want != null) {
      const diff = Math.atan2(Math.sin(want - u.a), Math.cos(want - u.a));
      u.a += Math.max(-TURN * dt, Math.min(TURN * dt, diff));
    }
  }
}
