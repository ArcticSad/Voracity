// Signature creatures: the Cantor's song and shout, the Sower's gardens, the Hollow's hiding,
// the Changeling's pages.
import { UNITS } from '../config/units.js';
import { has, mul, PAGE } from './mods.js';
import { emit } from './util.js';
import { queryUnits, rebuildHash } from './pathing.js';
import { spawnUnit } from './units.js';
import { edgeDist, damageUnit, damageBuilding, isBuilding } from './combat.js';
import { BUILDINGS } from '../config/buildings.js';

export const SIG = {
  song: { r: 5, refrainR: 7, atkSpeed: 1.2, speed: 1.1 },
  trail: { life: 40, perennial: 90, r: 1.15 },
  root: { time: 1.5, creepR: 5, healR: 5, heal: 5 },
  sew: { reach: 7, far: 10, need: 8, few: 6 },
  book: { pages: 10, open: 16, heal: 0.18, reach: 9 },
  stealth: { r: 3, unheardR: 2, turretR: 6, linger: 2.5, ambush: 3, cleanCut: 4 },
};

/** What falls near a Stitcher goes into its bundle; a full bundle gets up and fights. Each body goes to the nearest one. */
export function gather(world, dead) {
  let best = null, bd = Infinity;
  for (const s of world.units.values()) {
    if (!UNITS[s.kind].sews || s.dead) continue;
    const r = has(world.teams[s.team], 'needle') ? SIG.sew.far : SIG.sew.reach, d = Math.hypot(s.x - dead.x, s.y - dead.y);
    if (d <= r && d < bd) { bd = d; best = s; }
  }
  if (!best || dead.sewn) return;
  const team = world.teams[best.team];
  best.scraps = (best.scraps ?? 0) + (UNITS[dead.kind].psyche || 2);
  if (best.scraps < (has(team, 'needle') ? SIG.sew.few : SIG.sew.need)) return;
  best.scraps = 0;
  const rise = ['ravager', ...(has(team, 'spareparts') ? ['skitter', 'skitter'] : [])];
  rise.forEach((kind, i) => {
    const u = spawnUnit(world, best.team, kind, best.x + Math.cos(i * 2.1) * 1.2, best.y + Math.sin(i * 2.1) * 1.2);
    u.sewn = true; // nothing is sewn twice
    if (best.order.t === 'amove') u.order = { ...best.order };
  });
  if (team.stats) team.stats.sewn = (team.stats.sewn ?? 0) + 1;
  emit(world, 'page', { x: best.x, y: best.y, id: best.id, pages: 1, team: best.team });
}

/** A Changeling grows by `n` pages, as far as it can hold them. */
export function addPages(world, u, n) {
  const max = has(world.teams[u.team], 'openbook') ? SIG.book.open : SIG.book.pages, was = u.pages ?? 0;
  const now = Math.min(max, was + n);
  if (now > was) {
    const grown = (1 + PAGE * now) / (1 + PAGE * was);
    u.pages = now;
    u.maxHp *= grown;
    u.hp *= grown;
    emit(world, 'page', { x: u.x, y: u.y, id: u.id, pages: now, team: u.team });
  }
  return now - was;
}
/** What a kill does for the Changeling that made it. */
export function rewrite(world, u) {
  addPages(world, u, 1);
  u.hp = Math.min(u.maxHp, u.hp + u.maxHp * SIG.book.heal);
}
/** What a dead Changeling leaves to its kin. */
export function bequeath(world, u) {
  const left = has(world.teams[u.team], 'testament') ? u.pages : Math.floor((u.pages ?? 0) / 2);
  if (!left) return;
  let heir = null, best = SIG.book.reach;
  for (const v of world.units.values()) {
    if (v.team !== u.team || v === u || v.dead || !UNITS[v.kind].rewrites) continue;
    const d = Math.hypot(v.x - u.x, v.y - u.y);
    if (d < best) { best = d; heir = v; }
  }
  if (heir) addPages(world, heir, left);
}
const HEAL_EVERY = 0.5;

/** Can `team` see this body at all? Hidden Hollows only show to teams standing close. */
export const perceives = (team, t) => !t.hidden || team === t.team || ((t.spotted >> team) & 1) === 1;

export function toggleRoot(u) {
  if (!UNITS[u.kind]?.roots) return false;
  u.rooted = !u.rooted;
  return true;
}

/** Damage of a blow as it lands; striking gives a hidden body away. */
export function strikeDamage(world, u, def, t, dmg) {
  if (def.vsSoft && isBuilding(t)) {
    const cat = BUILDINGS[t.kind]?.cat;
    if (cat === 'logistics' || cat === 'extract') dmg *= def.vsSoft;
  }
  if (!def.stealth) return dmg;
  if (u.hidden) {
    dmg *= has(world.teams[u.team], 'cleancut') ? SIG.stealth.cleanCut : SIG.stealth.ambush;
    emit(world, 'ambush', { x: u.x, y: u.y, team: u.team });
  }
  u.revealT = SIG.stealth.linger;
  u.hidden = false;
  return dmg;
}

/** The Cantor's attack: everything hostile in a cone toward the target. */
export function shout(world, u, def, t, dmg) {
  const { r, half, slow } = def.shout;
  const tx = isBuilding(t) ? t.cx : t.x, ty = isBuilding(t) ? t.cy : t.y;
  const a = Math.atan2(ty - u.y, tx - u.x);
  const hit = [];
  queryUnits(world, u.x, u.y, r + 1.2, (v) => {
    if (v.team === u.team || edgeDist(u.x, u.y, v) > r) return;
    const off = Math.atan2(v.y - u.y, v.x - u.x) - a;
    if (v === t || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= half) hit.push(v);
  });
  emit(world, 'shout', { x: u.x, y: u.y, a, r, half, team: u.team });
  for (const v of hit) {
    v.slow = Math.max(v.slow ?? 0, slow);
    damageUnit(world, v, dmg, u);
  }
  if (isBuilding(t)) damageBuilding(world, t, dmg, u);
}

function sing(world, u, dt) {
  const r = has(world.teams[u.team], 'refrain') ? SIG.song.refrainR : SIG.song.r;
  let heard = 0;
  queryUnits(world, u.x, u.y, r, (v) => {
    if (v === u || v.team !== u.team) return;
    v.songT = 0.15;
    heard++;
  });
  u.songClock = (u.songClock ?? 0) - dt;
  if (u.songClock <= 0 && heard) {
    u.songClock = 1.6;
    emit(world, 'song', { x: u.x, y: u.y, r, team: u.team });
  }
}

function plant(world, x, y, team, until) {
  const { W, H, creep, creepAmt } = world;
  const trail = world.trail ??= { until: new Float64Array(W * H), mask: new Uint8Array(W * H) };
  const r = SIG.trail.r;
  for (let ty = Math.max(0, Math.floor(y - r)); ty <= Math.min(H - 1, Math.floor(y + r)); ty++) {
    for (let tx = Math.max(0, Math.floor(x - r)); tx <= Math.min(W - 1, Math.floor(x + r)); tx++) {
      const i = ty * W + tx;
      if ((tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2 > r * r || world.map.tile[i] !== 0) continue;
      if (creep[i] && creep[i] !== team + 1) continue;
      trail.until[i] = Math.max(trail.until[i], until);
      trail.mask[i] = 1 << team;
      if (!creep[i]) { creep[i] = team + 1; creepAmt[i] = 0.3; }
    }
  }
}

function garden(world, u, dt) {
  const team = world.teams[u.team];
  const want = u.rooted ? 1 : 0, was = u.root ?? 0;
  const step = dt / SIG.root.time;
  u.root = want ? (was + step > 0.999 ? 1 : was + step) : Math.max(0, was - step);
  if (u.rooted && !was) emit(world, 'root', { x: u.x, y: u.y, on: true, team: u.team });
  if (!u.rooted && was === 1) emit(world, 'root', { x: u.x, y: u.y, on: false, team: u.team });
  plant(world, u.x, u.y, u.team, world.time + (has(team, 'perennial') ? SIG.trail.perennial : SIG.trail.life));
  if (u.root < 1) return;
  world.rootSources.push({ team: u.team, x: Math.floor(u.x) + 0.5, y: Math.floor(u.y) + 0.5, r: SIG.root.creepR });
  u.healClock = (u.healClock ?? 0) - dt;
  if (u.healClock > 0) return;
  u.healClock += HEAL_EVERY;
  const R = SIG.root.healR;
  const amount = SIG.root.heal * HEAL_EVERY * mul(team, 'heal.rate') * (has(team, 'taproot') ? 2 : 1);
  let healed = false;
  const mend = (e) => {
    if (e.team !== u.team || e.hp >= e.maxHp) return;
    e.hp = Math.min(e.maxHp, e.hp + amount);
    healed = true;
  };
  queryUnits(world, u.x, u.y, R, mend);
  for (const b of world.buildings.values()) if (b.progress >= 1 && edgeDist(u.x, u.y, b) <= R) mend(b);
  if (healed) emit(world, 'heal', { x: u.x, y: u.y, team: u.team });
}

function lurk(world, u, dt) {
  if (u.revealT > 0) u.revealT -= dt;
  const owner = world.creep[Math.floor(u.y) * world.W + Math.floor(u.x)] - 1;
  let exposed = false, spotted = 0;
  const near = has(world.teams[u.team], 'unheard') ? SIG.stealth.unheardR : SIG.stealth.r;
  for (const b of world.buildings.values()) {
    if (b.team === u.team || b.dead) continue;
    const d = edgeDist(u.x, u.y, b);
    if (d <= near) spotted |= 1 << b.team;
    if (owner === b.team && d <= SIG.stealth.turretR && b.progress >= 1 && BUILDINGS[b.kind].turret) exposed = true;
  }
  queryUnits(world, u.x, u.y, near + 1.2, (v) => {
    if (v.team !== u.team && edgeDist(u.x, u.y, v) <= near) spotted |= 1 << v.team;
  });
  u.spotted = spotted;
  u.hidden = !(u.revealT > 0) && !exposed;
}

export function stepSignatures(world, dt) {
  world.rootSources = [];
  const list = [];
  for (const u of world.units.values()) {
    const d = UNITS[u.kind];
    if (!u.dead && (d.shout || d.roots || d.stealth)) list.push(u);
  }
  if (!list.length) return;
  rebuildHash(world);
  for (const u of list) {
    const d = UNITS[u.kind];
    if (d.shout) sing(world, u, dt);
    else if (d.roots) garden(world, u, dt);
    else lurk(world, u, dt);
  }
}
