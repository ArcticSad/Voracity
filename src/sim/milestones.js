// Battle milestones: each grants a pick of one evolution.
import { ERRANT_EVERY, DIRECTED_EVERY, DRIFT_EVERY } from '../config/strains.js';
import { hungersFor } from '../config/milestones.js';
import { BOON_BY_ID, rollBoons } from '../config/boons.js';
import { STRAINS } from '../config/strains.js';
import { RI } from '../config/resources.js';
import { emit } from './util.js';
import { applyBoon, has, recompute } from './mods.js';

export function initMilestones(world) {
  world.hungers = hungersFor(world.seed ?? 1);
  for (const t of world.teams) t.milestones = { done: new Set(), progress: {} };
}

export function statValue(team, m) {
  const v = team.stats[m.stat];
  return m.res ? v?.[RI[m.res]] ?? 0 : v ?? 0;
}

/** What a Hunger asks of this team. */
export const goalOf = (team, m) => (has(team, 'quickstudy') ? Math.max(1, Math.ceil(m.goal * 0.8)) : m.goal);

const options = (world, team) => rollBoons(world.rng, team, has(team, 'thirdeye') ? 4 : 3);

/** AI taste: its strain decides which family it leans to. */
function aiChoose(world, team, ids) {
  const ai = STRAINS[team.strain]?.ai ?? {};
  const taste = {
    swarm: ai.aggression ?? 0.5, carapace: ai.turtle ?? 0.3, venom: ai.air ?? 0.3,
    mind: ai.tech ?? 0.5, bloom: ai.expand ?? 0.5, helix: 0.5,
  };
  const rank = { common: 0, rare: 0.15, apex: 0.3 };
  let best = ids[0], score = -1;
  for (const id of ids) {
    const b = BOON_BY_ID[id];
    const s = (taste[b?.family] ?? 0) + (rank[b?.rarity] ?? 0) + world.rng() * 0.25;
    if (s > score) { score = s; best = id; }
  }
  return best;
}

function offerHead(world, team) {
  if (team.picks.length) emit(world, 'offer', { options: team.picks[0], team: team.id });
}

export function stepMilestones(world) {
  for (const team of world.teams) {
    if (team.kind === 'neutral') continue;
    const { done, progress } = team.milestones;
    if (has(team, 'transfer') && team.stats.organsKilled >= ((team.taken ?? 0) + 1) * 12) {
      team.taken = (team.taken ?? 0) + 1;
      const own = (id) => team.boons.filter((x) => x === id).length;
      const from = (world.teams[1 - team.id]?.boons ?? []).filter((id) => own(id) < (BOON_BY_ID[id]?.max ?? 0));
      if (from.length) take(world, team, from[Math.floor(world.rng() * from.length)]);
    }
    if (has(team, 'grafted') && !team.graft) {
      team.graft = true;
      const own = (id) => team.boons.filter((x) => x === id).length;
      const from = (world.teams[1 - team.id]?.boons ?? []).filter((id) => BOON_BY_ID[id] && !BOON_BY_ID[id].strain && own(id) < BOON_BY_ID[id].max);
      const id = from.length ? from[Math.floor(world.rng() * from.length)] : rollBoons(world.rng, team, 1, (x) => x.rarity === 'common')[0];
      if (id) take(world, team, id);
    }
    if (has(team, 'errant') && world.time >= ERRANT_EVERY * ((team.erred ?? 0) + 1)) {
      team.erred = (team.erred ?? 0) + 1;
      offerPick(world, team);
    }
    if (world.tick % 10 === 0 && has(team, 'bottleneck')) {
      let n = 0;
      for (const u of world.units.values()) if (u.team === team.id) n++;
      team.few = n < 14;
    }
    if (has(team, 'directed')) {
      team.directedAt ??= world.time + DIRECTED_EVERY;
      if (world.time >= team.directedAt) { team.directedAt += DIRECTED_EVERY; offerPick(world, team); }
    }
    if (has(team, 'drift')) {
      team.driftAt ??= world.time + DRIFT_EVERY;
      if (world.time >= team.driftAt) {
        team.driftAt += DRIFT_EVERY;
        const key = ['unit.hp', 'unit.dmg', 'unit.speed'][Math.floor(world.rng() * 3)];
        (team.drifted ??= {})[key] = (team.drifted[key] ?? 0) + 1;
        recompute(world, team.id);
        emit(world, 'alert', { msg: `Genetic Drift: ${{ 'unit.hp': 'health', 'unit.dmg': 'damage', 'unit.speed': 'speed' }[key]} +4%`, team: team.id });
      }
    }
    for (const m of world.hungers) {
      if (done.has(m.id)) continue;
      const v = statValue(team, m);
      const goal = goalOf(team, m);
      progress[m.id] = Math.min(1, v / goal);
      if (v < goal) continue;
      done.add(m.id);
      emit(world, 'milestone', { id: m.id, team: team.id });
      offerPick(world, team);
    }
  }
}

/** An evolution from outside the Hungers: three to choose from, or the AI's pick of them. */
export function offerPick(world, team) {
  const ids = options(world, team);
  if (!ids.length) return;
  if (team.kind === 'ai') { take(world, team, aiChoose(world, team, ids)); return; }
  team.picks.push(ids);
  if (team.picks.length === 1) offerHead(world, team);
}

function take(world, team, id) {
  if (!applyBoon(world, team.id, id)) return false;
  emit(world, 'evolved', { boon: id, team: team.id });
  if (has(team, 'insight')) {
    team.pool[RI.neurogel] += 25; team.pool[RI.strand] += 5;
    for (const u of world.units.values()) if (u.team === team.id) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
  }
  if (has(team, 'secondstrand') && !team.doubled) {
    team.doubled = true;
    if (team.boons.filter((x) => x === id).length < (BOON_BY_ID[id]?.max ?? 1)) {
      applyBoon(world, team.id, id);
      emit(world, 'evolved', { boon: id, team: team.id });
    }
  }
  return true;
}

/** Spend a reroll: a fresh set of cards, none of those just shown where the pool allows. */
export function rerollOffer(world, teamId) {
  const team = world.teams[teamId], now = team.picks[0];
  if (!now || !(team.rerolls > 0)) return false;
  let next = rollBoons(world.rng, { ...team, banished: [...(team.banished ?? []), ...now] }, now.length);
  if (next.length < now.length) next = options(world, team);
  if (!next.length) return false;
  team.rerolls--;
  team.picks[0] = next;
  offerHead(world, team);
  return true;
}

/** Spend a banish: this card is gone for the run and another takes its place. */
export function banishOffer(world, teamId, id) {
  const team = world.teams[teamId], now = team.picks[0];
  if (!now?.includes(id) || !(team.banishes > 0)) return false;
  (team.banished ??= []).push(id);
  const [spare] = rollBoons(world.rng, { ...team, banished: [...team.banished, ...now] }, 1);
  const swap = (list) => list.flatMap((x) => (x === id ? (spare && !list.includes(spare) ? [spare] : []) : [x]));
  const next = team.picks.map(swap);
  // never leave an offer empty
  if (!next[0].length) { team.banished.pop(); return false; }
  team.banishes--;
  team.picks = next.filter((list) => list.length);
  offerHead(world, team);
  return true;
}

export function pickBoon(world, teamId, id) {
  const team = world.teams[teamId];
  if (!team.picks[0]?.includes(id) || !take(world, team, id)) return false;
  team.picks.shift();
  // queued offers may hold boons that are now maxed out: reroll those
  const next = team.picks[0];
  if (next) {
    const have = (b) => team.boons.filter((x) => x === b).length;
    if (next.some((b) => have(b) >= (BOON_BY_ID[b]?.max ?? 1))) team.picks[0] = options(world, team);
    offerHead(world, team);
  }
  return true;
}
