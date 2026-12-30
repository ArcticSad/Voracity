// Where the run graph sits on the sphere, and which land surrounds it.
import * as THREE from 'three';
import { BIOME_IDS } from '../../config/biomes.js';
import { mulberry32 } from '../../sim/util.js';

export const MAX_NODES = 20;
export const MAX_SEEDS = 56;
export const REGION_R = 0.17; // angular radius of a region, radians
const KIND = { dunes: 0, boneflats: 1, redmarsh: 2, fungal: 3, caldera: 4, reef: 5, archive: 6 };

export const dirOf = (lon, lat) => new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));

/** run nodes (x by layer, y within it) -> unit vectors; the path climbs eastward */
export function layout(run) {
  const at = new Map();
  for (const n of run.nodes) {
    const lon = (n.x - 0.5) * (run.nodes.some((m) => m.stop) ? 4.5 : 2.7);
    // a slow S so the front does not read as a ruled line
    // held within 32 degrees of the equator, so a whole front sits on the face of the globe
    const lat = THREE.MathUtils.clamp((0.5 - n.y) * 1.32 + Math.sin(n.x * 6.0 + (run.seed % 7)) * 0.06, -0.55, 0.55);
    at.set(n.id, { dir: dirOf(lon, lat), lon, lat });
  }
  return at;
}

/** only contested ground is painted on the globe: stops between fronts are waymarks */
export const grounds = (run) => run.nodes.filter((n) => !n.stop).slice(0, MAX_NODES);

/** biome sites: every region first (so its marker stands in its own land), then wilderness */
export function biomeSeeds(run, at) {
  const rng = mulberry32((run.seed ^ 0x504c414e) >>> 0);
  const seeds = grounds(run).map((n) => ({ dir: at.get(n.id).dir, kind: KIND[n.biome] ?? 0 }));
  let guard = 0;
  while (seeds.length < MAX_SEEDS && guard++ < 900) {
    const z = rng() * 2 - 1, a = rng() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    const dir = new THREE.Vector3(s * Math.cos(a), z, s * Math.sin(a));
    if (seeds.every((o) => o.dir.angleTo(dir) > 0.3)) seeds.push({ dir, kind: KIND[BIOME_IDS[Math.floor(rng() * BIOME_IDS.length)]] });
  }
  return seeds;
}
