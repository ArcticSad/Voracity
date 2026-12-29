// Hivemind powers granted by boons. Cooldowns (power.cd = seconds left) tick here.
import { POWERS } from '../config/boons.js';
import { emit } from './util.js';
import { queryUnits, navState, nearestOpen, syncGrid, rebuildHash } from './pathing.js';
import { splash, damageUnit, prepareCombat } from './combat.js';
import { spawnUnit } from './units.js';

export function usePower(world, teamId, cmd) {
  const team = world.teams[teamId];
  const p = team?.powers?.find((q) => q.id === cmd.id);
  const def = POWERS[cmd.id];
  const x = cmd.x, y = cmd.y;
  if (!def || !p || p.cd > 0 || !(Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < world.W && y < world.H)) {
    emit(world, 'reject', { reason: 'Power not ready', team: teamId, x, y });
    return false;
  }
  syncGrid(world);
  rebuildHash(world);
  prepareCombat(world);
  p.cd = def.cd;
  p.ready = false;
  emit(world, 'power', { id: cmd.id, x, y, r: def.r, team: teamId });
  if (cmd.id === 'rage') {
    queryUnits(world, x, y, def.r, (u) => { if (u.team === teamId) u.rageT = def.dur; });
  } else if (cmd.id === 'miasma') {
    (world.clouds ??= []).push({ x, y, r: def.r, dps: def.dps, t: def.dur, team: teamId, tick: 0 });
  } else if (cmd.id === 'quake') {
    queryUnits(world, x, y, def.r, (u) => { if (u.team !== teamId) u.stunT = def.stun; });
    splash(world, teamId, x, y, def.r, def.dmg, { team: teamId, kind: 'quake' });
  } else if (cmd.id === 'spawnrain') {
    const nav = navState(world);
    for (let i = 0; i < def.count; i++) {
      const a = (i / def.count) * Math.PI * 2 + world.rng() * 0.5;
      const r = def.r * (0.35 + world.rng() * 0.65);
      const at = nearestOpen(nav, x + Math.cos(a) * r, y + Math.sin(a) * r);
      const u = spawnUnit(world, teamId, 'skitter', at.x, at.y);
      if (u) u.order = { t: 'amove', x: at.x, y: at.y, gx: at.x, gy: at.y };
    }
  }
  return true;
}

export function stepPowers(world, dt) {
  for (const team of world.teams) {
    for (const p of team?.powers ?? []) {
      if (p.cd > 0) p.cd = Math.max(0, p.cd - dt);
      p.ready = p.cd <= 0;
    }
  }
  const clouds = world.clouds;
  if (!clouds?.length) return;
  for (const c of clouds) {
    c.t -= dt;
    c.tick -= dt;
    if (c.tick > 0) continue;
    c.tick += 0.5;
    const hit = [];
    queryUnits(world, c.x, c.y, c.r, (u) => { if (u.team !== c.team) hit.push(u); });
    for (const u of hit) damageUnit(world, u, c.dps * 0.5, { team: c.team, kind: 'miasma' }, { pierceArmor: true });
  }
  world.clouds = clouds.filter((c) => c.t > 1e-6);
}
