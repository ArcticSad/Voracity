// Strain + boon modifiers. team.mods = {mul:{key:product}, add:{key:sum}}, team.flags = Set.
import { BOON_BY_ID, traitsOf, lineages } from '../config/boons.js';
import { PLASMID_BY_ID, VIAL_BY_ID } from '../config/plasmids.js';
import { STRAINS } from '../config/strains.js';
import { UNITS } from '../config/units.js';
import { BUILDINGS } from '../config/buildings.js';
import { LAW_BY_ID } from '../config/laws.js';
import { AFFIX_BY_ID } from '../config/affixes.js';

const teamOf = (world, t) => (typeof t === 'object' ? t : world.teams[t]);

export const mul = (team, key) => team?.mods?.mul?.[key] ?? 1;
export const add = (team, key) => team?.mods?.add?.[key] ?? 0;
/** what one page is worth to a Changeling, in health and damage */
/** What the firstborn of each kind is worth. */
export const FIRST = 1.8;
export const PAGE = 0.07;
export const has = (team, flag) => !!team?.flags?.has(flag);

export function unitStat(world, team, kind, stat) {
  const t = teamOf(world, team);
  const base = UNITS[kind][stat] ?? 0;
  if (stat === 'armor') return base + add(t, 'unit.armor') + add(t, kind + '.armor');
  let v = base * mul(t, 'unit.' + stat) * mul(t, kind + '.' + stat);
  if (stat === 'heal') v *= mul(t, 'heal.rate');
  return v;
}

/** Rebuild a team's mods, flags and powers from its strain and boons; rescale living health. */
export function recompute(world, teamId) {
  const team = teamOf(world, teamId);
  const mods = { mul: {}, add: {} };
  const flags = new Set();
  const powers = [];
  const boons = team.boons ?? [], strong = boons.includes('polyploidy') ? 1.3 : 1;
  const apply = (src) => {
    const k1 = src.rarity === 'common' && src.family ? strong : 1;
    for (const [k, v] of Object.entries(src.mods ?? {})) mods.mul[k] = (mods.mul[k] ?? 1) * (k1 === 1 ? v : 1 + (v - 1) * k1);
    for (const [k, v] of Object.entries(src.adds ?? {})) mods.add[k] = (mods.add[k] ?? 0) + v * k1;
    for (const f of src.flags ?? []) flags.add(f);
    if (src.power && !powers.includes(src.power)) powers.push(src.power);
  };
  const strain = typeof team.strain === 'string' ? STRAINS[team.strain] : team.strain;
  if (strain) apply(strain);
  for (const id of team.boons ?? []) if (BOON_BY_ID[id]) apply(BOON_BY_ID[id]);

  if (team.memory) apply(team.memory);
  for (const id of team.plasmids ?? []) if (PLASMID_BY_ID[id]) apply(PLASMID_BY_ID[id]);
  for (const id of team.vials ?? []) if (VIAL_BY_ID[id]) apply(VIAL_BY_ID[id]);
  for (const t of traitsOf(boons)) apply(t);
  const every = (k, v) => { mods.mul[k] = (mods.mul[k] ?? 1) * v; };
  if (flags.has('unwritten')) for (const k of ['unit.hp', 'unit.dmg']) every(k, 1 + 0.008 * boons.length);
  if (flags.has('junkdna')) every('unit.hp', 1 + 0.015 * boons.length);
  if (flags.has('founder')) for (const k of ['unit.hp', 'unit.dmg']) every(k, 1 + 0.05 * Object.keys(lineages(boons)).length);
  if (flags.has('expressed')) for (const k of ['unit.hp', 'unit.dmg']) every(k, 1 + 0.04 * traitsOf(boons).length);
  if (flags.has('lodestone')) mods.add['psyche.cap'] = (mods.add['psyche.cap'] ?? 0) + 5 * (team.stats?.omens ?? 0);
  if (flags.has('drift')) for (const k in team.drifted ?? {}) every(k, 1 + 0.04 * team.drifted[k]);
  if (flags.has('menagerie')) every('unit.dmg', 1 + 0.02 * (team.plasmids?.length ?? 0));

  if (LAW_BY_ID[world.law]) apply(LAW_BY_ID[world.law]);
  for (const id of team.affixes ?? []) if (AFFIX_BY_ID[id]) apply(AFFIX_BY_ID[id]);

  // a gentle rival (difficulty below 1) is grown from softer flesh
  if (team.soft < 1) mods.mul['build.hp'] = (mods.mul['build.hp'] ?? 1) * team.soft;

  if (team.might && team.might !== 1) for (const k of ['unit.hp', 'unit.dmg']) mods.mul[k] = (mods.mul[k] ?? 1) * team.might;

  if (team.frail) mods.mul['turret.dmg'] = (mods.mul['turret.dmg'] ?? 1) * team.frail.turret;

  team.mods = mods;
  team.flags = flags;
  const old = team.powers ?? [];
  team.powers = powers.map((id) => old.find((p) => p.id === id) ?? { id, cd: 0, ready: true });

  const rescale = (e, max) => {
    if (!e.maxHp || Math.abs(max - e.maxHp) < 1e-6) return;
    e.hp *= max / e.maxHp;
    e.maxHp = max;
  };
  for (const u of world.units?.values() ?? []) {
    if (u.team === team.id && UNITS[u.kind]) rescale(u, unitStat(world, team, u.kind, 'hp') * (1 + PAGE * (u.pages ?? 0)) * (u.grand ?? 1) * (u.first ? FIRST : 1));
  }
  for (const b of world.buildings?.values() ?? []) {
    if (b.team === team.id && BUILDINGS[b.kind]) // a gentle rival's Heart is as stout as any: a rush must not end a run early
      rescale(b, BUILDINGS[b.kind].hp * mul(team, 'build.hp') * mul(team, b.kind + '.organhp') * (b.hpMul ?? 1) / (b.kind === 'heart' && team.soft < 1 ? team.soft : 1) * (b.kind === 'heart' ? team.frail?.heart ?? 1 : 1));
  }
}

export function applyBoon(world, teamId, boonId) {
  if (!BOON_BY_ID[boonId]) return false;
  const team = teamOf(world, teamId);
  (team.boons ??= []).push(boonId);
  recompute(world, teamId);
  return true;
}
