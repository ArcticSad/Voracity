// The record of a battle and of a run: army sizes over time, and the totals shown afterwards. No DOM.
import { BUILDINGS } from '../config/buildings.js';

const EVERY = 100; // ticks, five seconds

/** Call after a world.step(): appends one sample every five seconds. `list` is {samples: []}. */
export function sample(log, world, force = false) {
  if (!force && world.tick % EVERY) return;
  const army = [0, 0], organs = [0, 0];
  for (const u of world.units.values()) if (u.team < 2) army[u.team]++;
  for (const b of world.buildings.values()) if (b.team < 2 && BUILDINGS[b.kind].cat !== 'logistics') organs[b.team]++;
  log.samples.push({ t: Math.round(world.time), army, organs });
}

/** Evolutions in `after` that were not yet in `before`, counting repeats. */
export function gained(before, after) {
  const left = [...before];
  return after.filter((id) => {
    const i = left.indexOf(id);
    if (i < 0) return true;
    left.splice(i, 1);
    return false;
  });
}

/** Totals over every battle of a run, the lost one included. */
export function runSummary(run) {
  const battles = [...(run?.history ?? []), ...(run?.fallen ? [run.fallen] : [])].filter((h) => h.stats);
  const rows = battles.map((h) => ({
    name: h.name, lost: h === run.fallen, time: h.stats.time ?? 0, hatched: h.stats.hatched ?? 0,
    kills: h.stats.kills ?? 0, losses: h.stats.unitsLost ?? 0, organs: h.stats.organsKilled ?? 0,
  }));
  const total = rows.reduce((s, r) => {
    for (const k of ['time', 'hatched', 'kills', 'losses', 'organs']) s[k] += r[k];
    return s;
  }, { time: 0, hatched: 0, kills: 0, losses: 0, organs: 0 });
  return { rows, total };
}
