// Per-team visibility: 0 unseen, 1 explored, 2 visible. Plain circles; rock blocks nothing.
import { BUILDINGS } from '../config/buildings.js';
import { UNITS } from '../config/units.js';
import { hazardSight } from './hazards.js';
import { mul } from './mods.js';

const offsets = new Map(); // radius -> half-width per row

function rows(r) {
  let a = offsets.get(r);
  if (!a) {
    a = [];
    for (let dy = -r; dy <= r; dy++) a.push(Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy)));
    offsets.set(r, a);
  }
  return a;
}

export function reveal(world, team, cx, cy, radius) {
  const vis = world.vis[team];
  const r = Math.round(radius);
  const tx = Math.floor(cx), ty = Math.floor(cy);
  const half = rows(r);
  for (let dy = -r; dy <= r; dy++) {
    const y = ty + dy;
    if (y < 0 || y >= world.H) continue;
    const h = half[dy + r];
    const x0 = Math.max(0, tx - h), x1 = Math.min(world.W - 1, tx + h);
    if (x1 >= x0) vis.fill(2, y * world.W + x0, y * world.W + x1 + 1);
  }
}

export const initFog = stepFog;

export function stepFog(world) {
  for (const vis of world.vis) {
    for (let i = 0; i < vis.length; i++) if (vis[i] === 2) vis[i] = 1;
  }
  for (const b of world.buildings.values()) {
    if (b.team > 1) continue;
    let sight = BUILDINGS[b.kind].sight ?? (b.progress >= 1 ? b.size + 4 : b.size + 1);
    // a direct-fire turret sees as far as it shoots (mortars still want a spotter)
    const gun = BUILDINGS[b.kind].turret;
    if (gun && !gun.minRange && b.progress >= 1) sight = Math.max(sight, gun.range * mul(world.teams[b.team], 'turret.range'));
    reveal(world, b.team, b.cx, b.cy, sight * hazardSight(world, b.cx, b.cy));
  }
  // many units share tiles: stamp each (tile, sight) once
  const done = [new Set(), new Set()];
  for (const u of world.units.values()) {
    if (u.team > 1) continue;
    const sight = Math.round(UNITS[u.kind].sight * hazardSight(world, u.x, u.y));
    const key = (((u.y | 0) * world.W + (u.x | 0)) << 6) | sight;
    if (done[u.team].has(key)) continue;
    done[u.team].add(key);
    reveal(world, u.team, u.x, u.y, sight);
  }
}
