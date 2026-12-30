// Read-only access to config, tolerant of export naming.
import * as resMod from '../config/resources.js';
import * as bMod from '../config/buildings.js';
import * as uMod from '../config/units.js';
import * as boonMod from '../config/boons.js';
import * as msMod from '../config/milestones.js';
import * as strainMod from '../config/strains.js';
import * as biomeMod from '../config/biomes.js';
export { mul } from '../sim/mods.js';
export const POWERS = boonMod.POWERS || {};

const pick = (mod, ...names) => {
  for (const n of names) if (mod[n]) return mod[n];
  return mod.default || {};
};
const byId = (v) => (Array.isArray(v) ? Object.fromEntries(v.map((e) => [e.id, e])) : v);

export const RES = resMod.RES;
export const RES_INFO = resMod.RES_INFO;
export const BUILDINGS = bMod.BUILDINGS;
export const UNITS = uMod.UNITS;
export const BOONS = byId(pick(boonMod, 'BOONS', 'BOON_LIST'));
export const MILESTONES = byId(pick(msMod, 'MILESTONES', 'MILESTONE_LIST'));
export const STRAINS = byId(pick(strainMod, 'STRAINS', 'STRAIN_LIST'));
export const BIOMES = byId(pick(biomeMod, 'BIOMES', 'BIOME_LIST'));
export const PLAYER_STRAINS = ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'];
export const resName = (id) => RES_INFO[id]?.name || id;
export const unitName = (k) => UNITS[k]?.name || k;
export const buildName = (k) => BUILDINGS[k]?.name || k;

/** cost may be {chitin:4} or [[res,n]] — always return [[res,n]] */
export function costList(c) {
  if (!c) return [];
  if (Array.isArray(c)) {
    if (typeof c[0] === 'number') return c.map((n, i) => [RES[i], n]).filter((e) => e[1] > 0);
    return c.map((e) => (Array.isArray(e) ? e : [e.res, e.n ?? e.amount]));
  }
  return Object.entries(c).filter((e) => e[1] > 0);
}
/** recipe of a refiner, whatever the field layout: {in:[[r,n]], out:[[r,n]], time} */
export function recipeOf(def) {
  if (!def) return null;
  const r = def.recipe || def.craft || def;
  const i = r.in || r.input || r.inputs;
  let o = r.out || r.output || r.outputs;
  if (!i || !o) return null;
  if (typeof o === 'string') o = { [o]: r.n || r.count || 1 };
  return { in: costList(i), out: costList(o), time: r.time || r.t || def.craftTime || def.period || 1 };
}
export function makesOf(kind) {
  const d = BUILDINGS[kind];
  return d?.makes || d?.units || d?.hatches ||
    { broodpit: ['skitter', 'quill'], warden: ['ravager', 'bombard', 'stinger', 'weaver'], crucible: ['behemoth', 'mindreaver'] }[kind] || null;
}
