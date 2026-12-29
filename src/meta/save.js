// localStorage persistence; silently does nothing where storage is unavailable.
import { MEMORY_BY_ID, canRemember, memoryEffects } from '../config/memory.js';
const RUN = 'voracity.run';
const SETTINGS = 'voracity.settings';
const META = 'voracity.meta';

export const DEFAULT_SETTINGS = { master: 0.8, sfx: 0.9, music: 0.6, quality: 'high', edgePan: true, shake: true, uiScale: 'auto' };
const DEFAULT_META = { runs: 0, wins: 0, regions: 0, bestLayer: 0, essence: 0, memory: [] };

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
export const loadRun = () => {
  const run = read(RUN);
  return run?.nodes && run?.edges ? run : null;
};
export function clearRun() {
  try {
    store()?.removeItem(RUN);
  } catch { /* storage blocked */ }
}

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read(SETTINGS) });
export const saveSettings = (settings) => write(SETTINGS, settings);

export const loadMeta = () => ({ ...DEFAULT_META, ...read(META) });
export const saveMeta = (meta) => write(META, meta);

/** Call once per won region. */
export function recordRegion(run) {
  const meta = loadMeta();
  meta.regions += 1;
  meta.bestLayer = Math.max(meta.bestLayer, run.layer);
  saveMeta(meta);
  return meta;
}

/** Call once when a run ends, won or lost. */
export function recordRun(run, won = run.won) {
  const meta = loadMeta();
  meta.runs += 1;
  if (won) meta.wins += 1;
  meta.essence += run.essence - (run.banked ?? 0);
  run.banked = run.essence;
  meta.bestLayer = Math.max(meta.bestLayer, run.layer);
  saveMeta(meta);
  return meta;
}

export function unlockedStrains(meta = loadMeta()) {
  const bought = memoryEffects(meta.memory).strains;
  const out = ['choir'];
  if (meta.regions >= 2 || bought.includes('bloomkin')) out.push('bloomkin');
  if (meta.wins >= 1 || meta.bestLayer >= 4 || bought.includes('silence')) out.push('silence');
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
