// Creep spreads tile by tile from hearts and polyps and withers when they die.
import { BUILDINGS } from '../config/buildings.js';
import { mul } from './mods.js';

const GROW = 0.6;   // creepAmt per second
const WITHER = 0.3;
const SPREAD_AT = 0.45; // a tile this full can seed its neighbours
const START_RADIUS = 9;

export function initCreep(world) {
  world.creepState = { key: '', wanted: new Uint8Array(world.W * world.H) };
  for (const b of world.lists.heart) {
    disc(world, b.cx, b.cy, START_RADIUS, (i) => {
      if (world.map.tile[i] === 0 && !world.creep[i]) {
        world.creep[i] = b.team + 1;
        world.creepAmt[i] = 1;
      }
    });
  }
  countCreep(world);
}

function disc(world, cx, cy, r, cb) {
  const r2 = r * r;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(world.H - 1, Math.floor(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(world.W - 1, Math.floor(cx + r)); x++) {
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) cb(y * world.W + x);
    }
  }
}

/** Bitmask per tile of the teams whose sources reach it. Rebuilt only when sources change. */
function wantedMask(world) {
  const s = world.creepState;
  const sources = [];
  for (const kind of ['heart', 'lesser', 'polyp']) {
    for (const b of world.lists[kind]) {
      if (b.progress < 1) continue;
      const r = BUILDINGS[kind].creepRadius * mul(world.teams[b.team], 'creep.radius');
      sources.push({ team: b.team, x: b.cx, y: b.cy, r });
    }
  }
  sources.push(...world.creepSeeds, ...(world.rootSources ?? []));
  const key = sources.map((q) => `${q.team},${q.x},${q.y},${q.r}`).join(';');
  if (key === s.key) return s.wanted;
  s.key = key;
  s.wanted.fill(0);
  for (const q of sources) disc(world, q.x, q.y, q.r, (i) => { s.wanted[i] |= 1 << q.team; });
  return s.wanted;
}

function countCreep(world) {
  let a = 0, b = 0;
  const c = world.creep;
  for (let i = 0; i < c.length; i++) {
    if (c[i] === 1) a++;
    else if (c[i] === 2) b++;
  }
  world.teams[0].stats.creepTiles = a;
  world.teams[1].stats.creepTiles = b;
}

export function stepCreep(world, dt) {
  const wanted = wantedMask(world);
  const { creep, creepAmt: amt, W, H } = world;
  const tile = world.map.tile;
  const claims = [];
  const trail = world.trail; // Sower trails: wanted until they expire
  for (let i = 0; i < creep.length; i++) {
    const owner = creep[i];
    const want = trail && trail.until[i] > world.time ? wanted[i] | trail.mask[i] : wanted[i];
    if (owner) {
      if (want & (1 << (owner - 1))) {
        if (amt[i] < 1) amt[i] = Math.min(1, amt[i] + GROW * dt);
      } else {
        // uneven withering keeps the edge ragged
        amt[i] -= WITHER * dt * (0.6 + 0.8 * (((i * 2654435761) >>> 24) / 255));
        if (amt[i] <= 0) { amt[i] = 0; creep[i] = 0; }
      }
    } else if (want && tile[i] === 0) {
      const x = i % W, y = (i / W) | 0;
      let team = 0;
      const look = (j) => {
        const o = creep[j];
        if (!team && o && amt[j] >= SPREAD_AT && want & (1 << (o - 1))) team = o;
      };
      if (x > 0) look(i - 1);
      if (x < W - 1) look(i + 1);
      if (y > 0) look(i - W);
      if (y < H - 1) look(i + W);
      // the source's own footprint starts the stain
      if (!team && world.occ[i]) {
        const b = world.buildings.get(world.occ[i]);
        if ((b.kind === 'heart' || b.kind === 'lesser' || b.kind === 'polyp') && b.progress >= 1) team = b.team + 1;
      }
      if (team && world.rng() < 0.55) claims.push(i, team);
    }
  }
  for (let k = 0; k < claims.length; k += 2) {
    creep[claims[k]] = claims[k + 1];
    amt[claims[k]] = 0.05;
  }
  countCreep(world);
}
