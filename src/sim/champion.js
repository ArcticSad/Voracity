// A rival's champion: it rises once, walks to your Heart, and is worth killing.
import { CHAMPION as C, CHAMPION_BY_ID } from '../config/champions.js';
import { UNITS } from '../config/units.js';
import { mulberry32, emit } from './util.js';
import { spawnUnit } from './units.js';
import { recompute, add } from './mods.js';
import { damageUnit } from './combat.js';
import { offerPick } from './milestones.js';

export function initChampion(world, { id, front = 0 }) {
  const def = CHAMPION_BY_ID[id];
  if (!def) return;
  const rng = mulberry32((world.seed ^ 0x4348414d) >>> 0);
  world.champion = { def, front, at: C.at + rng() * C.jitter, unit: null, phase: 'wait', t: 0, litter: C.litter };
}

function rise(world, c) {
  const heart = world.buildings.get(world.teams[1].heartId), foe = world.buildings.get(world.teams[0].heartId);
  if (!heart || !foe) return;
  const dx = foe.cx - heart.cx, dy = foe.cy - heart.cy, d = Math.hypot(dx, dy) || 1;
  const u = spawnUnit(world, 1, c.def.kind, heart.cx + (dx / d) * 5, heart.cy + (dy / d) * 5);
  u.grand = (C.hp + C.hpFront * c.front) / UNITS[c.def.kind].hp;
  u.gift = c.def.gift;
  recompute(world, 1);
  c.unit = u;
  c.phase = 'here';
  emit(world, 'champion', { phase: 'rise', id: c.def.id, x: u.x, y: u.y });
}

export function stepChampion(world, dt) {
  const c = world.champion;
  if (!c || c.phase === 'dead') return;
  if (c.phase === 'wait') { if (world.time >= c.at + add(world.teams[0], 'champion.late')) rise(world, c); return; }
  const u = c.unit;
  if (u.dead) {
    c.phase = 'dead';
    const mine = world.teams[0];
    mine.stats.champions = 1;
    mine.stats.codons = (mine.stats.codons ?? 0) + C.prize + add(mine, 'champion.prize');
    emit(world, 'champion', { phase: 'dead', id: c.def.id, x: u.x, y: u.y });
    offerPick(world, mine);
    return;
  }
  const heart = world.buildings.get(world.teams[0].heartId);
  if (heart && u.order.t === 'idle') u.order = { t: 'amove', x: heart.cx, y: heart.cy, gx: heart.cx, gy: heart.cy };
  if (u.gift === 'mending') u.hp = Math.min(u.maxHp, u.hp + u.maxHp * C.mend * dt);
  else if (u.gift === 'mother') {
    if ((c.litter -= dt) <= 0) {
      c.litter = C.litter;
      for (const s of [1, -1]) {
        const k = spawnUnit(world, 1, 'skitter', u.x + s, u.y);
        k.order = { ...u.order };
      }
    }
  } else if (u.gift === 'burning' || u.gift === 'hush') {
    const r = u.gift === 'hush' ? C.hushR : C.burnR;
    for (const v of [...world.units.values()]) {
      if (v.team !== 0 || (v.x - u.x) ** 2 + (v.y - u.y) ** 2 > r * r) continue;
      if (u.gift === 'hush') v.slow = Math.max(v.slow, dt * 2);
      else damageUnit(world, v, C.burn * dt, u, { pierceArmor: true });
    }
  }
}
