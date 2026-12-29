// Flying barbs, lobbed bile and thought-arcs.
import { UNITS } from '../config/units.js';
import { has } from './mods.js';
import { emit } from './util.js';
import { queryUnits } from './pathing.js';
import { damageUnit, damageBuilding, splash, lookup, alive, isBuilding, canSee, edgeDist, queryBuildings } from './combat.js';

const SPEED = { quill: 14, spine: 16, sting: 18 };

export function initProjectiles(world) {
  world.projectiles ??= [];
  world.nextProjectileId ??= 1;
}

const posOf = (e) => (isBuilding(e) ? [e.cx, e.cy] : [e.x, e.y]);

/**
 * Launch from a unit or organ at a target entity. dmg is before armour and organ multipliers.
 * opts: {aoe, vsBuilding, chains, falloff}
 */
export function spawnProjectile(world, kind, from, target, dmg, opts = {}) {
  initProjectiles(world);
  const [x, y] = posOf(from);
  const [tx, ty] = posOf(target);
  emit(world, 'shoot', { kind, x, y, tx, ty, team: from.team });
  if (kind === 'arc') return arc(world, from, target, dmg, opts);
  const lob = kind === 'bile';
  const d = Math.hypot(tx - x, ty - y);
  const z = isBuilding(from) ? 1.2 : UNITS[from.kind]?.fly ? 1.6 : 0.6;
  const p = {
    id: world.nextProjectileId++, kind, team: from.team, x, y, z, px: x, py: y, pz: z, sx: x, sy: y, sz: z,
    tx, ty, targetId: target.id, targetOrgan: isBuilding(target), speed: lob ? 0 : SPEED[kind] ?? 14,
    t: 0, dur: lob ? 0.6 + d * 0.06 : 3, dmg, aoe: opts.aoe ?? 0, vsBuilding: opts.vsBuilding ?? 1,
    from: from.id, fromOrgan: isBuilding(from),
  };
  world.projectiles.push(p);
  return p;
}

function source(world, p) {
  const s = lookup(world, p.from, p.fromOrgan);
  return s && s.team === p.team ? s : { team: p.team, kind: p.kind };
}

function strike(world, p, target, src) {
  const team = world.teams[p.team];
  let dealt;
  if (isBuilding(target)) dealt = damageBuilding(world, target, p.dmg * p.vsBuilding, src);
  else {
    if (has(team, 'corrosive')) { target.dot = 3; target.dotTeam = p.team; }
    dealt = damageUnit(world, target, p.dmg, src);
  }
  if (src.kind === 'stinger' && src.maxHp && !src.dead && has(team, 'lifesteal')) {
    src.hp = Math.min(src.maxHp, src.hp + dealt * 0.4);
  }
}

function corrode(world, p) {
  queryUnits(world, p.tx, p.ty, p.aoe + 0.5, (u) => { if (u.team !== p.team) { u.dot = 3; u.dotTeam = p.team; } });
}

function pierce(world, p, first, src) {
  const dx = p.tx - p.sx, dy = p.ty - p.sy, d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;
  let best = null, bd = Infinity;
  queryUnits(world, p.tx + ux, p.ty + uy, 1.6, (u) => {
    if (u.team === p.team || u === first) return;
    const ax = u.x - p.tx, ay = u.y - p.ty;
    const along = ax * ux + ay * uy;
    if (along > 0 && along < bd && Math.abs(ax * uy - ay * ux) < 0.7) { bd = along; best = u; }
  });
  if (best) strike(world, p, best, src);
}

function arc(world, from, target, dmg, opts) {
  const [x, y] = posOf(from);
  const pts = [[x, y]];
  const seen = new Set();
  const chain = [target];
  let cur = target;
  seen.add(cur);
  for (let i = 0; i < (opts.chains ?? 3); i++) {
    const [cx, cy] = posOf(cur);
    let next = null, nd = 4;
    const consider = (e) => {
      if (e.team === from.team || seen.has(e) || !canSee(world, from.team, e)) return;
      const d = edgeDist(cx, cy, e);
      if (d < nd) { nd = d; next = e; }
    };
    queryUnits(world, cx, cy, 5, consider);
    if (!next) queryBuildings(world, cx, cy, 4, consider);
    if (!next) break;
    seen.add(next);
    chain.push(next);
    cur = next;
  }
  for (const e of chain) pts.push(posOf(e));
  emit(world, 'arc', { pts, x, y, team: from.team });
  chain.forEach((e, i) => {
    if (!alive(world, e)) return;
    const amount = i === 0 ? dmg : dmg * (opts.falloff ?? 0.6);
    if (isBuilding(e)) damageBuilding(world, e, amount * (opts.vsBuilding ?? 1), from);
    else {
      if (has(world.teams[from.team], 'corrosive')) { e.dot = 3; e.dotTeam = from.team; }
      damageUnit(world, e, amount, from);
    }
  });
  return null;
}

export function stepProjectiles(world, dt) {
  initProjectiles(world);
  const list = world.projectiles;
  let keep = 0;
  const n = list.length;
  for (let i = 0; i < n; i++) {
    const p = list[i];
    p.px = p.x; p.py = p.y; p.pz = p.z;
    p.t += dt;
    let done = false;
    if (p.kind === 'bile') {
      const k = Math.min(1, p.t / p.dur);
      p.x = p.sx + (p.tx - p.sx) * k;
      p.y = p.sy + (p.ty - p.sy) * k;
      p.z = p.sz * (1 - k) + Math.sin(Math.PI * k) * (1.5 + Math.hypot(p.tx - p.sx, p.ty - p.sy) * 0.22);
      if (k >= 1) {
        done = true;
        emit(world, 'explode', { kind: 'bile', x: p.tx, y: p.ty, r: p.aoe, team: p.team });
        const src = source(world, p);
        if (has(world.teams[p.team], 'corrosive')) corrode(world, p);
        splash(world, p.team, p.tx, p.ty, p.aoe, p.dmg, src, { air: false, vsBuilding: p.vsBuilding });
      }
    } else {
      const target = lookup(world, p.targetId, p.targetOrgan);
      const live = alive(world, target);
      if (live) [p.tx, p.ty] = posOf(target);
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      const hitR = live && isBuilding(target) ? target.size / 2 : 0.25;
      if (d <= step + hitR || p.t >= p.dur) {
        done = true;
        if (live) {
          const src = source(world, p);
          if (p.aoe > 0 && has(world.teams[p.team], 'corrosive')) corrode(world, p);
          if (p.aoe > 0) splash(world, p.team, p.tx, p.ty, p.aoe, p.dmg, src, { vsBuilding: p.vsBuilding });
          else strike(world, p, target, src);
          if (p.kind === 'quill' && !isBuilding(target) && has(world.teams[p.team], 'longspine')) pierce(world, p, target, src);
        }
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
        const tz = live && !isBuilding(target) && UNITS[target.kind].fly ? 1.6 : 0.5;
        p.z += (tz - p.z) * Math.min(1, step / d);
      }
    }
    if (!done) list[keep++] = p;
  }
  for (let i = n; i < list.length; i++) list[keep++] = list[i];
  list.length = keep;
}
