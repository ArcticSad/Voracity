// A dying Heart fights. Twice as it fails, or three times in the deep regions, it clenches shut, stuns what is on it and
// births a last brood to match. The First Hunger has rites of its own (boss.js).
import { BUILDINGS } from '../config/buildings.js';
import { UNITS, strainAllows } from '../config/units.js';
import { RI } from '../config/resources.js';
import { STRAINS } from '../config/strains.js';
import { emit } from './util.js';
import { has } from './mods.js';
import { damageUnit } from './combat.js';
import { spawnUnit } from './units.js';

export const THROES = { at: [0.66, 0.33], deep: [0.75, 0.5, 0.25], clench: 14, radius: 11, reach: 18, stun: 1.8, hurt: 30, share: [0.6, 0.8, 0.9], least: 14, most: 80, great: 600, feed: { biomass: 160, chitin: 40, neurogel: 15 } };

/** When Hearts convulse in this battle: old, deep Hearts do it three times. */
export const throesOf = (world) => (world.difficulty > 1.15 ? THROES.deep : THROES.at);

/** The bodies a brood of this worth (in psyche) is made of: something great first if the battle is old enough, then a mixed line. */
export function lastBrood(world, team, worth) {
  const own = STRAINS[world.teams[team].strain]?.player && Object.keys(UNITS).find((k) => UNITS[k].strain && UNITS[k].strain === world.teams[team].strain);
  const out = [];
  let left = worth;
  if (world.time > THROES.great && left >= 26) { out.push('behemoth'); left -= UNITS.behemoth.psyche; }
  const line = ['ravager', 'skitter', 'skitter', 'quill', 'quill', 'skitter', own && strainAllows(world.teams[team].strain, own) ? own : 'ravager', 'quill', 'skitter', 'weaver'];
  for (let i = 0; left > 0 && i < 200; i++) {
    const kind = line[i % line.length];
    if (UNITS[kind].psyche > left) { if (left < 2) { out.push('skitter'); break; } continue; }
    out.push(kind); left -= UNITS[kind].psyche;
  }
  return out;
}

function convulse(world, heart) {
  const team = heart.team, stage = (heart.throes = (heart.throes ?? 0) + 1);
  const own = world.teams[team], foe = world.teams[1 - team], hold = THROES.clench + (has(own, 'rigor') ? 10 : 0);
  heart.clenchUntil = world.time + hold;
  if (has(own, 'rigor')) heart.hp = Math.min(heart.maxHp, heart.hp + heart.maxHp * 0.15);
  let weight = 0;
  for (const u of [...world.units.values()]) {
    if (u.team === team || u.team > 1 || u.dead) continue;
    const d = Math.hypot(u.x - heart.cx, u.y - heart.cy);
    if (d <= THROES.reach) weight += UNITS[u.kind].psyche;
    if (d > THROES.radius || UNITS[u.kind].fly) continue;
    u.stunT = Math.max(u.stunT ?? 0, THROES.stun);
    damageUnit(world, u, THROES.hurt, { team, kind: 'quake' });
  }
  // young Hearts have little to give; the deep ones have had longer to prepare
  const d = world.difficulty, depth = d < 1 ? Math.max(0.5, d * 0.8) : 1 + 0.5 * Math.min(1, (d - 1) / 0.5);
  const size = depth * (has(own, 'rattle') ? 1.5 : 1) * (has(foe, 'midwife') ? 0.65 : 1);
  const brood = lastBrood(world, team, size * Math.max(THROES.least, Math.min(THROES.most, weight * THROES.share[stage - 1])));
  if (has(foe, 'midwife')) foe.stats.codons = (foe.stats.codons ?? 0) + 15;
  const r = BUILDINGS.heart.size / 2 + 1;
  brood.forEach((kind, i) => {
    const a = i * 2.4;
    for (let out = r + (i % 4) * 0.8; out < r + 7; out += 0.8) {
      const x = heart.cx + Math.cos(a) * out, y = heart.cy + Math.sin(a) * out, t = Math.floor(y) * world.W + Math.floor(x);
      if (x < 1 || y < 1 || x >= world.W - 1 || y >= world.H - 1 || world.map.tile[t] || world.occ[t]) continue;
      const u = spawnUnit(world, team, kind, x, y);
      if (u && has(foe, 'stillbirth')) u.hp *= 0.5;
      if (u) emit(world, 'hatch', { id: u.id, kind, from: heart.id, team, x, y });
      break;
    }
  });
  const pool = own.pool;
  for (const [k, n] of Object.entries(THROES.feed)) pool[RI[k]] += n;
  emit(world, 'throes', { stage, team, hx: heart.cx, hy: heart.cy, r: THROES.radius, hold, spawned: brood.length });
  emit(world, 'alert', { msg: team ? 'Their Heart clenches shut and births a last brood' : 'Your Heart clenches shut and births a last brood', team: 0, x: heart.cx, y: heart.cy });
}

export function stepThroes(world) {
  if (world.withering) return;
  for (const team of [0, 1]) {
    if (team && world.boss) continue;
    const heart = world.buildings.get(world.teams[team].heartId), next = throesOf(world)[heart?.throes ?? 0];
    if (heart && next !== undefined && heart.hp < heart.maxHp * next && !(world.time < heart.clenchUntil)) convulse(world, heart);
  }
}
