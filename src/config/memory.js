// Ancestral Memory: the permanent genome bought with essence. Pure data and rules.
// Eight chromosomes of eight genes; each gene is read only once the one before it is.

export const BRANCHES = {
  minds: { name: 'Lineage', line: 'What you are born as.' },
  will: { name: 'Will', line: 'The hand you are dealt.' },
  gut: { name: 'The First Gut', line: 'What each battle begins with.' },
  ancestors: { name: 'Ancestors', line: 'Shapes that can be offered again.' },
  sight: { name: 'Sight', line: 'What waits ahead, and how strong.' },
  trade: { name: 'Barter', line: 'Codons and the markets.' },
  land: { name: 'The Land', line: 'How the ground receives you.' },
  road: { name: 'The Road', line: 'What happens between battles.' },
};

const n = (id, branch, name, cost, desc, fx) => ({ id, branch, name, cost, desc, fx, needs: [] });

/** genes to a chromosome */
export const GENES = 8;
export const MEMORY = [
  n('bloomkin', 'minds', 'The Bloomkin', 3, 'Wake the Bloomkin strain.', { strain: 'bloomkin' }),
  n('silence', 'minds', 'The Silence', 6, 'Wake the Silence strain.', { strain: 'silence' }),
  n('unwritten', 'minds', 'The Unwritten', 8, 'Wake the Unwritten strain.', { strain: 'unwritten' }),
  n('birthright', 'minds', 'Birthright', 5, 'Begin each run by choosing one of three common evolutions.', { inherit: 'boon' }),
  n('heirloom', 'minds', 'Heirloom', 7, 'A plasmid joins the gifts you choose from at birth.', { inherit: 'plasmid' }),
  n('nobleblood', 'minds', 'Noble Blood', 9, 'A rare evolution joins the gifts you choose from at birth.', { inherit: 'rare' }),
  n('chance', 'minds', 'What Survives', 12, 'Once a run, a lost battle costs one random evolution instead of the run.', { secondChance: 1 }),
  n('twoborn', 'minds', 'Born of Two', 13, 'A Chimera joins the gifts you choose from at birth.', { inherit: 'chimera' }),

  n('reroll1', 'will', 'Second Thought', 2, 'Once a battle, reroll the evolution cards.', { rerolls: 1 }),
  n('banish', 'will', 'Refusal', 4, 'Once a battle, banish a card: it is never offered again this run.', { banishes: 1 }),
  n('reroll2', 'will', 'Third Thought', 6, 'A second reroll each battle.', { rerolls: 1 }),
  n('banish2', 'will', 'Flat Refusal', 7, 'A second banish each battle.', { banishes: 1 }),
  n('reroll3', 'will', 'Every Thought', 9, 'A third reroll each battle.', { rerolls: 1 }),
  n('palette', 'will', 'The Fourth Reading', 12, 'Hungers always offer four evolutions, not three.', { flag: 'thirdeye' }),
  n('temper', 'will', 'Short Temper', 13, 'Your powers return 15% sooner.', { mods: { 'power.cd': 0.85 } }),
  n('skull', 'will', 'A Wider Skull', 15, '+14 psyche in every battle.', { adds: { 'psyche.cap': 14 } }),

  n('calcite', 'gut', 'Old Bone', 2, '+60 calcite at the start of every battle.', { start: { calcite: 60 } }),
  n('veins', 'gut', 'Remembered Veins', 3, 'The first 20 vein tiles of each battle are free.', { free: { vein: 20 } }),
  n('gnawer', 'gut', 'Born Chewing', 4, 'The first Gnawer of each battle is free.', { free: { gnawer: 1 } }),
  n('deepgut', 'gut', 'Deep Gut', 5, '+120 biomass at the start of every battle.', { start: { biomass: 120 } }),
  n('firstpit', 'gut', 'The First Pit', 7, 'The first Brood Pit of each battle is free.', { free: { broodpit: 1 } }),
  n('plateborn', 'gut', 'Born in Plate', 9, '+45 chitin at the start of every battle.', { start: { chitin: 45 } }),
  n('thoughtborn', 'gut', 'Born Thinking', 11, '+40 neurogel at the start of every battle.', { start: { neurogel: 40 } }),
  n('firstden', 'gut', 'The First Den', 14, 'The first War Den of each battle is free.', { free: { warden: 1 } }),

  n('ancestors1', 'ancestors', 'Teeth and Plate', 3, 'Adds Mother of Teeth and the Iron Court to the evolutions you can be offered.', { unlock: 'ancestors1' }),
  n('ancestors2', 'ancestors', 'Heat and Blood', 5, 'Adds the Furnace Gut and Red Communion.', { unlock: 'ancestors2' }),
  n('ancestors3', 'ancestors', 'The Great Shapes', 7, 'Adds two apex shapes: the Single Will and the Rooted Mind.', { unlock: 'ancestors3' }),
  n('ancestors4', 'ancestors', 'The Dividing Line', 9, 'Adds two apex shapes: Mitosis and Atavism.', { unlock: 'ancestors4' }),
  n('ancestors5', 'ancestors', 'The Common Pool', 11, 'Adds two apex shapes: Horizontal Transfer and the Founder Effect.', { unlock: 'ancestors5' }),
  n('record', 'ancestors', 'The Long Record', 8, '+1 essence for every region you take.', { essence: 1 }),
  n('mingled', 'ancestors', 'Loose Boundaries', 12, 'Chimeras can be offered with only one evolution in each of their lineages.', { unlock: 'mingled' }),
  n('ancestors6', 'ancestors', 'The Oldest Bargain', 14, 'Adds two apex shapes: the Swallowed Guest and Speciation.', { unlock: 'ancestors6' }),

  n('sight', 'sight', 'Long Scent', 2, 'On the planet, read entrenched adaptations one front farther.', { sight: 1 }),
  n('firstvial', 'sight', 'A Drink for the Road', 3, 'Begin each run with a vial.', { vials: 1 }),
  n('weakness', 'sight', 'Scent of Weakness', 5, 'Every rival is a little weaker.', { difficulty: -0.05 }),
  n('sight2', 'sight', 'The Whole Horizon', 4, 'Read every entrenched adaptation on the planet.', { sight: 9 }),
  n('oldheart', 'sight', 'An Older Heart', 8, 'Your Heart has +20% health.', { mods: { 'heart.organhp': 1.2 } }),
  n('dread', 'sight', 'They Dream of You', 11, 'Every rival is weaker again.', { difficulty: -0.07 }),
  n('walleyes', 'sight', 'Eyes in the Wall', 12, 'Your turrets reach 10% farther.', { mods: { 'turret.range': 1.1 } }),
  n('heartmends', 'sight', 'The Heart Mends', 14, 'Your Heart regrows twice as fast.', { mods: { 'heart.regen': 2 } }),

  n('purse', 'trade', 'Loose Letters', 2, 'Begin each run with 30 more Codons.', { codons: 30 }),
  n('freestock', 'trade', 'Show Me Another', 4, 'The first restock at every market is free.', { restock: 1 }),
  n('haggle', 'trade', 'The Oldest Argument', 5, 'Everything costs 10% fewer Codons.', { discount: 0.1 }),
  n('stall', 'trade', 'A Longer Table', 6, 'Markets lay out one more evolution.', { stock: 1 }),
  n('purse2', 'trade', 'A Fat Purse', 7, 'Begin each run with 50 more Codons.', { codons: 50 }),
  n('haggle2', 'trade', 'An Old Friend', 10, 'Everything costs another 10% fewer Codons.', { discount: 0.1 }),
  n('goodhands', 'trade', 'Steady Hands', 12, 'The first two cuts at every splicing pool are free.', { cuts: 1 }),
  n('borrowed', 'trade', 'Something Borrowed', 15, 'Begin each run with a random common plasmid.', { plasmids: 1 }),

  n('longstain', 'land', 'A Longer Stain', 2, 'Creep reaches 10% farther.', { mods: { 'creep.radius': 1.1 } }),
  n('shelter', 'land', 'Good Shelter', 4, 'Hazards hurt your bodies and organs a third less.', { mods: { 'hazard.dmg': 0.67 } }),
  n('openhand', 'land', 'The Open Hand', 5, 'Omens answer you 25% faster.', { mods: { 'omen.claim': 1.25 } }),
  n('shortway', 'land', 'The Short Way', 7, 'All units move 5% faster.', { mods: { 'unit.speed': 1.05 } }),
  n('scartissue', 'land', 'Scar Tissue', 8, 'All healing is 25% stronger.', { mods: { 'heal.rate': 1.25 } }),
  n('downhill', 'land', 'All Runs Downhill', 10, 'Veins run 20% faster.', { mods: { 'vein.speed': 1.2 } }),
  n('deepcellar', 'land', 'A Deep Cellar', 12, 'Refining is 10% faster.', { mods: { 'refine.rate': 1.1 } }),
  n('expected', 'land', 'You Were Expected', 15, 'All units hatch 10% faster.', { mods: { 'hatch.time': 0.9 } }),

  n('footsore', 'road', 'Footsore', 2, '+8 Codons after every battle.', { pay: 8 }),
  n('goodprice', 'road', 'A Good Price', 3, 'Markets pay half again as much for the plasmids you sell.', { sell: 0.5 }),
  n('chaperone', 'road', 'The Chaperone', 5, 'Ruling out a child at a Crossing Bed is free.', { freecut: 1 }),
  n('longrest', 'road', 'A Longer Rest', 6, 'Dormancy offers one more way to rest.', { rest: 1 }),
  n('bounty', 'road', 'What They Are Worth', 8, 'Champions are worth 25 more Codons.', { adds: { 'champion.prize': 25 } }),
  n('latecomer', 'road', 'Let Them Wait', 9, 'Champions rise 2 minutes later.', { adds: { 'champion.late': 120 } }),
  n('secondhelping', 'road', 'A Second Helping', 11, 'Feasts lay out one more dish.', { feast: 1 }),
  n('packed', 'road', 'Packed Before Dawn', 14, 'Begin each run with 40 more Codons and a second vial.', { codons: 40, vials: 1 }),
];
MEMORY.forEach((m, i) => { m.gene = i % GENES; if (m.gene) m.needs = [MEMORY[i - 1].id]; });
export const MEMORY_BY_ID = Object.fromEntries(MEMORY.map((m) => [m.id, m]));

/** Everything the bought nodes do, summed. */
export function memoryEffects(ids = []) {
  const out = { strains: [], unlocked: [], inherit: [], flags: [], mods: {}, rerolls: 0, banishes: 0, start: {}, free: {}, sight: 0, secondChance: 0, pay: 0, sell: 0, freecut: 0, rest: 0, feast: 0, adds: {}, cuts: 0, plasmids: 0, codons: 0, discount: 0, stock: 0, restock: 0, vials: 0, essence: 0, difficulty: 0 };
  for (const id of ids) {
    const fx = MEMORY_BY_ID[id]?.fx;
    if (!fx) continue;
    if (fx.strain) out.strains.push(fx.strain);
    if (fx.unlock) out.unlocked.push(fx.unlock);
    if (fx.inherit) out.inherit.push(fx.inherit);
    if (fx.flag) out.flags.push(fx.flag);
    for (const [k, v] of Object.entries(fx.mods ?? {})) out.mods[k] = (out.mods[k] ?? 1) * v;
    for (const k of ['rerolls', 'banishes', 'sight', 'codons', 'discount', 'stock', 'restock', 'vials', 'essence', 'difficulty', 'secondChance', 'cuts', 'plasmids', 'pay', 'sell', 'freecut', 'rest', 'feast']) out[k] += fx[k] ?? 0;
    for (const [k, v] of Object.entries(fx.adds ?? {})) out.adds[k] = (out.adds[k] ?? 0) + v;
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
export const milestoneEssence = (count) => Math.ceil(count * 0.7);
