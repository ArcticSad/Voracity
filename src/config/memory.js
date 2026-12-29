// Ancestral Memory: the permanent tree bought with essence. Pure data and rules.
// x/y place each node on the 1000x600 atlas plate; `needs` is the nerve it grows from.

export const BRANCHES = {
  minds: 'Other Minds', will: 'Will', gut: 'The First Gut', ancestors: 'Ancestors', sight: 'Sight',
};

const n = (id, branch, name, cost, x, y, desc, fx, needs = []) => ({ id, branch, name, cost, x, y, desc, fx, needs });

export const MEMORY = [
  n('bloomkin', 'minds', 'The Bloomkin', 3, 250, 430, 'Wake the Bloomkin strain.', { strain: 'bloomkin' }),
  n('silence', 'minds', 'The Silence', 6, 110, 300, 'Wake the Silence strain.', { strain: 'silence' }, ['bloomkin']),

  n('reroll1', 'will', 'Second Thought', 2, 350, 360, 'Once a battle, reroll the evolution cards.', { rerolls: 1 }),
  n('reroll2', 'will', 'Third Thought', 6, 245, 195, 'A second reroll each battle.', { rerolls: 1 }, ['reroll1']),
  n('banish', 'will', 'Refusal', 5, 370, 180, 'Once a battle, banish a card: it is never offered again this run.', { banishes: 1 }, ['reroll1']),

  n('calcite', 'gut', 'Old Bone', 2, 500, 390, '+60 calcite at the start of every battle.', { start: { calcite: 60 } }),
  n('gnawer', 'gut', 'Born Chewing', 4, 438, 260, 'The first Gnawer of each battle is free.', { free: { gnawer: 1 } }, ['calcite']),
  n('veins', 'gut', 'Remembered Veins', 3, 580, 265, 'The first 20 vein tiles of each battle are free.', { free: { vein: 20 } }, ['calcite']),
  n('deepgut', 'gut', 'Deep Gut', 5, 462, 110, '+120 biomass at the start of every battle.', { start: { biomass: 120 } }, ['gnawer']),

  n('ancestors1', 'ancestors', 'Teeth and Plate', 3, 645, 370, 'Adds Mother of Teeth and the Iron Court to the evolutions you can be offered.', { unlock: 'ancestors1' }),
  n('ancestors2', 'ancestors', 'Heat and Blood', 6, 690, 215, 'Adds the Furnace Gut and Red Communion.', { unlock: 'ancestors2' }, ['ancestors1']),
  n('ancestors3', 'ancestors', 'The Great Shapes', 9, 690, 75, 'Adds two apex shapes: the Single Will and the Rooted Mind.', { unlock: 'ancestors3' }, ['ancestors2']),

  n('sight', 'sight', 'Long Scent', 2, 765, 440, 'On the planet atlas, read rival adaptations one front farther.', { sight: 1 }),
  n('chance', 'sight', 'What Survives', 12, 890, 315, 'Once a run, a lost battle costs one random evolution instead of the run.', { secondChance: true }, ['sight']),
];
export const MEMORY_BY_ID = Object.fromEntries(MEMORY.map((m) => [m.id, m]));

/** Everything the bought nodes do, summed. */
export function memoryEffects(ids = []) {
  const out = { strains: [], unlocked: [], rerolls: 0, banishes: 0, start: {}, free: {}, sight: 0, secondChance: false };
  for (const id of ids) {
    const fx = MEMORY_BY_ID[id]?.fx;
    if (!fx) continue;
    if (fx.strain) out.strains.push(fx.strain);
    if (fx.unlock) out.unlocked.push(fx.unlock);
    out.rerolls += fx.rerolls ?? 0;
    out.banishes += fx.banishes ?? 0;
    out.sight += fx.sight ?? 0;
    out.secondChance ||= !!fx.secondChance;
    for (const key of ['start', 'free']) for (const [k, v] of Object.entries(fx[key] ?? {})) out[key][k] = (out[key][k] ?? 0) + v;
  }
  return out;
}

/** {ok, reason} for buying `id` given owned ids and essence in hand. */
export function canRemember(owned, essence, id) {
  const m = MEMORY_BY_ID[id];
  if (!m) return { ok: false, reason: 'Unknown' };
  if (owned.includes(id)) return { ok: false, reason: 'Remembered' };
  const missing = m.needs.find((q) => !owned.includes(q));
  if (missing) return { ok: false, reason: `First remember ${MEMORY_BY_ID[missing].name}` };
  if (essence < m.cost) return { ok: false, reason: `${m.cost - essence} more essence needed` };
  return { ok: true, reason: null };
}

/** Essence for milestones reached in one battle, won or lost. */
export const milestoneEssence = (count) => Math.ceil(count / 2);
