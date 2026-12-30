// localStorage persistence; silently does nothing where storage is unavailable.
import { MAX_DEPTH } from '../config/depths.js';
import { newDeeds } from '../config/deeds.js';
import { MEMORY_BY_ID, canRemember, memoryEffects } from '../config/memory.js';
const RUN = 'voracity.run';
const SETTINGS = 'voracity.settings';
const META = 'voracity.meta';

export const DEFAULT_SETTINGS = { master: 0.8, sfx: 0.9, music: 0.6, quality: 'high', edgePan: true, shake: true, uiScale: 'auto' };
const DEFAULT_META = { runs: 0, wins: 0, regions: 0, bestLayer: 0, essence: 0, depth: 0, memory: [], deeds: [], daily: null };

function store() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function read(key) {
  try {
    return JSON.parse(store()?.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    store()?.setItem(key, JSON.stringify(value));
    return !!store();
  } catch {
    return false;
  }
}

export const saveRun = (run) => write(RUN, run);
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

/** A run with no map is lost; smaller gaps (older or damaged saves) are filled. */
export const loadRun = () => {
  const run = read(RUN);
  if (!Array.isArray(run?.nodes) || !run.nodes.length || !run.nodes.every(isObject) || !Array.isArray(run.edges)) return null;
  for (const k of ['boons', 'history', 'banished', 'memory', 'plasmids', 'vials']) if (!Array.isArray(run[k])) run[k] = [];
  if (!isObject(run.startBonus)) run.startBonus = {};
  for (const k of ['essence', 'layer', 'rivalExtra']) run[k] = count(run[k]);
  run.front = Number.isFinite(run.front) ? run.front : run.layer; // runs from before the stops between fronts
  run.codons = Number.isFinite(run.codons) ? run.codons : 40;
  if (!Number.isFinite(run.difficultyBonus)) run.difficultyBonus = 0;
  return run;
};
export function clearRun() {
  try {
    store()?.removeItem(RUN);
  } catch { /* storage blocked */ }
}

export function loadSettings() {
  const out = { ...DEFAULT_SETTINGS, ...read(SETTINGS) };
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    // uiScale is 'auto' or a number; the rest keep the type of their default
    const ok = k === 'uiScale' ? typeof out[k] === 'string' || Number.isFinite(out[k])
      : typeof out[k] === typeof v && (typeof v !== 'number' || Number.isFinite(out[k]));
    if (!ok) out[k] = v;
  }
  return out;
}
export const saveSettings = (settings) => write(SETTINGS, settings);

export function loadMeta() {
  const meta = { ...DEFAULT_META, ...read(META) };
  for (const k of ['runs', 'wins', 'regions', 'bestLayer', 'essence', 'depth']) meta[k] = count(meta[k]);
  meta.memory = Array.isArray(meta.memory) ? [...new Set(meta.memory.filter((id) => typeof id === 'string'))] : [];
  meta.deeds = Array.isArray(meta.deeds) ? [...new Set(meta.deeds.filter((id) => typeof id === 'string'))] : [];
  meta.daily = typeof meta.daily?.day === 'string' ? { day: meta.daily.day, best: count(meta.daily.best), won: !!meta.daily.won } : null;
  return meta;
}
export const saveMeta = (meta) => write(META, meta);

/** Write down what this battle showed for the first time, and pay for it. Returns the deeds. */
export function recordDeeds(facts) {
  const meta = loadMeta(), fresh = newDeeds(meta.deeds, facts);
  if (!fresh.length) return fresh;
  meta.deeds.push(...fresh.map((d) => d.id));
  meta.essence += fresh.reduce((s, d) => s + d.essence, 0);
  saveMeta(meta);
  return fresh;
}

/** Call once per won region. */
export function recordRegion(run) {
  const meta = loadMeta();
  meta.regions += 1;
  meta.bestLayer = Math.max(meta.bestLayer, run.front ?? run.layer ?? 0);
  saveMeta(meta);
  return meta;
}

/** Call once when a run ends, won or lost. */
export function recordRun(run, won = run.won) {
  const meta = loadMeta();
  meta.runs += 1;
  if (won) { meta.wins += 1; meta.depth = Math.max(meta.depth, Math.min(MAX_DEPTH, (run.depth ?? 0) + 1)); }
  meta.essence += run.essence - (run.banked ?? 0);
  run.banked = run.essence;
  meta.bestLayer = Math.max(meta.bestLayer, run.front ?? run.layer ?? 0);
  if (run.daily) {
    const was = meta.daily?.day === run.daily ? meta.daily : { best: 0, won: false };
    meta.daily = { day: run.daily, best: Math.max(was.best, run.front ?? run.layer ?? 0), won: was.won || !!won };
  }
  saveMeta(meta);
  return meta;
}

export function unlockedStrains(meta = loadMeta()) {
  const bought = memoryEffects(meta.memory).strains;
  const out = ['choir'];
  if (meta.regions >= 2 || bought.includes('bloomkin')) out.push('bloomkin');
  if (meta.wins >= 1 || meta.bestLayer >= 4 || bought.includes('silence')) out.push('silence');
  if (meta.wins >= 1 || bought.includes('unwritten')) out.push('unwritten');
  if (meta.deeds?.includes('champion')) out.push('grafted');
  return out;
}

/** Move essence gathered so far into the permanent record. Returns the new total. */
export function bankEssence(run) {
  const meta = loadMeta();
  meta.essence += run.essence - (run.banked ?? 0);
  run.banked = run.essence;
  saveMeta(meta);
  return meta.essence;
}

/** Spend essence on a memory node. False if it cannot be bought. */
export function remember(id) {
  const meta = loadMeta();
  if (!canRemember(meta.memory, meta.essence, id).ok) return false;
  meta.essence -= MEMORY_BY_ID[id].cost;
  meta.memory = [...meta.memory, id];
  saveMeta(meta);
  return true;
}
