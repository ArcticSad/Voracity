// A run: a branching path of regions ending at the First Hunger. Plain JSON, deterministic.
import { BOON_BY_ID, rollBoons } from '../config/boons.js';
import { BIOME_IDS } from '../config/biomes.js';
import { RIVAL_STRAINS } from '../config/strains.js';
import { AFFIXES } from '../config/affixes.js';
import { memoryEffects } from '../config/memory.js';
import { mulberry32 } from '../sim/util.js';

export const LAYERS = 6;
export const BASE_START = { biomass: 220, calcite: 80 };
const DIFFICULTY = [0.7, 0.85, 1.05, 1.25, 1.5, 1.9];
const SIZE = [96, 96, 104, 112, 120, 128];
const RIVAL_BOONS = [0, 1, 2, 3, 5, 7];
const FIGHT = new Set(['battle', 'elite', 'boss']);

const NAME_A = ['The Weeping', 'The Sunken', 'The Howling', 'The Salted', 'The Smoking', 'The Gnawed', 'The Sleeping', 'The Broken', 'The Amber', 'The Hollow', 'The Black', 'The Scalded'];
const NAME_B = {
  dunes: ['Dunes', 'Sandsea', 'Ergs', 'Sunscar', 'Drifts'],
  boneflats: ['Ossuary', 'Pans', 'Ribfields', 'Jawlands', 'Saltwaste'],
  redmarsh: ['Fen', 'Mire', 'Sumps', 'Wallows', 'Bloodflats'],
  fungal: ['Sporewood', 'Caps', 'Rotgrove', 'Mycelia', 'Thicket'],
  caldera: ['Caldera', 'Ashfall', 'Cinders', 'Vents', 'Furnace'],
};

export const EVENTS = [
  { id: 'fallen_titan', title: 'The Fallen Titan', text: 'A colossus lies dying across the pass, still warm. Its pattern is there for the taking.', choices: [
    { text: 'Consume it whole. Gain a rare evolution, lose a random one.', effect: { rare: 1, lose: 1 } },
    { text: 'Strip the meat. +250 biomass at each battle start.', effect: { bonus: { biomass: 250 } } },
    { text: 'Leave it to rot and remember its shape. Gain a common evolution.', effect: { common: 1 } },
  ] },
  { id: 'spore_communion', title: 'Spore Communion', text: 'A grey bloom offers to think alongside you. Something of it will stay.', choices: [
    { text: 'Breathe deep. Gain 2 common evolutions; future rivals gain 1 evolution.', effect: { common: 2, rivalBoon: 1 } },
    { text: 'Burn the bloom. +40 neurogel at each battle start.', effect: { bonus: { neurogel: 40 } } },
  ] },
  { id: 'rival_husk', title: 'Husk of a Dead Mind', text: 'Another hivemind starved here. Its dreams have not finished.', choices: [
    { text: 'Devour the memories. Gain an apex evolution; rivals grow fiercer.', effect: { apex: 1, difficulty: 0.15 } },
    { text: 'Salvage its organs. +80 chitin at each battle start.', effect: { bonus: { chitin: 80 } } },
    { text: 'Walk away.', effect: {} },
  ] },
  { id: 'molting', title: 'The Great Molt', text: 'Your brood itches inside its shells. Something could be shed.', choices: [
    { text: 'Shed it all. Lose a random evolution, gain 2 rare ones.', effect: { lose: 1, rare: 2 } },
    { text: 'Molt gently. Gain a common evolution and 3 essence.', effect: { common: 1, essence: 3 } },
  ] },
  { id: 'sulphur_oracle', title: 'The Sulphur Oracle', text: 'A vent hisses in a voice almost like yours.', choices: [
    { text: 'Listen. Gain a rare evolution; lose 100 calcite at each battle start.', effect: { rare: 1, bonus: { calcite: -100 } } },
    { text: 'Drink. +50 bile at each battle start; rivals grow fiercer.', effect: { bonus: { acid: 50 }, difficulty: 0.1 } },
    { text: 'Seal the vent. +120 calcite at each battle start.', effect: { bonus: { calcite: 120 } } },
  ] },
  { id: 'parasite', title: 'A Polite Parasite', text: 'It asks to live in your Heart. It promises to pay rent.', choices: [
    { text: 'Let it in. Gain an apex evolution, lose 2 random ones.', effect: { apex: 1, lose: 2 } },
    { text: 'Eat it. +150 biomass and +30 ichor at each battle start.', effect: { bonus: { biomass: 150, ichor: 30 } } },
  ] },
  { id: 'bone_orchard', title: 'The Bone Orchard', text: 'Ribs stand in rows, as if someone planted them.', choices: [
    { text: 'Harvest. +180 calcite and +40 chitin at each battle start.', effect: { bonus: { calcite: 180, chitin: 40 } } },
    { text: 'Plant your own dead. Gain a rare evolution; future rivals gain 1 evolution.', effect: { rare: 1, rivalBoon: 1 } },
  ] },
  { id: 'drowned_choir', title: 'The Drowned Voices', text: 'Under a still pool, something is singing your song, slightly wrong.', choices: [
    { text: 'Take the verse you lack. Gain a rare evolution; rivals grow fiercer.', effect: { rare: 1, difficulty: 0.1 } },
    { text: 'Drain the pool. +40 ichor and +30 bile at each battle start.', effect: { bonus: { ichor: 40, acid: 30 } } },
    { text: 'Sing back until it stops. Gain 2 essence.', effect: { essence: 2 } },
  ] },
  { id: 'glass_egg', title: 'An Egg of Glass', text: 'Warm, clear, and very old. Something inside turns to watch you.', choices: [
    { text: 'Hatch it inside you. Gain an apex evolution, lose a random one; future rivals gain 1 evolution.', effect: { apex: 1, lose: 1, rivalBoon: 1 } },
    { text: 'Grind the shell. +150 calcite and +50 chitin at each battle start.', effect: { bonus: { calcite: 150, chitin: 50 } } },
  ] },
  { id: 'long_fast', title: 'The Long Fast', text: 'Nothing lives here. Hunger could be taught to cut deeper.', choices: [
    { text: 'Fast. Lose 100 biomass at each battle start, gain 2 rare evolutions.', effect: { rare: 2, bonus: { biomass: -100 } } },
    { text: 'Gnaw the old roots. Gain a common evolution and +80 biomass at each battle start.', effect: { common: 1, bonus: { biomass: 80 } } },
    { text: 'Move on. The rivals you face are weakened.', effect: { difficulty: -0.1 } },
  ] },
];

export const FEAST_BONUSES = [
  { text: 'Gorge: +200 biomass and +100 calcite at each battle start.', effect: { bonus: { biomass: 200, calcite: 100 } } },
  { text: 'Fatten: +350 biomass at each battle start.', effect: { bonus: { biomass: 350 } } },
  { text: 'Hoard plate: +60 chitin at each battle start.', effect: { bonus: { chitin: 60 } } },
  { text: 'Sip the deep: +60 ichor and +30 neurogel at each battle start.', effect: { bonus: { ichor: 60, neurogel: 30 } } },
  { text: 'Brew bile: +60 brimstone and +30 bile at each battle start.', effect: { bonus: { brimstone: 60, acid: 30 } } },
  { text: 'Crack the marrow: +150 calcite at each battle start, and 2 essence.', effect: { bonus: { calcite: 150 }, essence: 2 } },
  { text: 'Feed in the open: +300 biomass and +150 calcite at each battle start; rivals grow fiercer.', effect: { bonus: { biomass: 300, calcite: 150 }, difficulty: 0.1 } },
];

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function rivalBoons(rng, n) {
  const team = { boons: [] };
  for (let i = 0; i < n; i++) {
    const [id] = rollBoons(rng, team, 1, (x) => !x.flags.includes('thirdeye'));
    if (id) team.boons.push(id);
  }
  return team.boons;
}

/** Its own stream, so affixes never reshuffle the rest of a seeded run. */
function rollAffixes(seed, n) {
  const rng = mulberry32((seed ^ 0x41464658) >>> 0), pool = AFFIXES.map((a) => a.id);
  return Array.from({ length: n }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}

export function newRun(seed = Date.now() >>> 0, strainId = 'choir', memory = []) {
  const { unlocked } = memoryEffects(memory);
  const rng = mulberry32(seed);
  const layers = [];
  for (let l = 0; l < LAYERS; l++) {
    const n = l === LAYERS - 1 ? 1 : l === 0 ? 2 : 2 + (rng() < 0.55 ? 1 : 0);
    layers.push(Array.from({ length: n }, (_, i) => ({
      id: `n${l}_${i}`, layer: l,
      x: 0.07 + (l / (LAYERS - 1)) * 0.86,
      y: n === 1 ? 0.5 : 0.18 + (i / (n - 1)) * 0.64 + (rng() - 0.5) * 0.1,
      type: 'battle',
    })));
  }

  // edges: nearest neighbour in the next layer, sometimes a second branch; no orphans
  const edges = [];
  const link = (a, b) => { if (!edges.some(([f, t]) => f === a.id && t === b.id)) edges.push([a.id, b.id]); };
  const nearest = (node, list) => [...list].sort((p, q) => Math.abs(p.y - node.y) - Math.abs(q.y - node.y));
  for (let l = 0; l < LAYERS - 1; l++) {
    for (const a of layers[l]) {
      const [first, second] = nearest(a, layers[l + 1]);
      link(a, first);
      if (second && rng() < 0.55) link(a, second);
    }
    for (const b of layers[l + 1]) {
      if (!edges.some(([, t]) => t === b.id)) link(nearest(b, layers[l])[0], b);
    }
  }

  const nodes = layers.flat();
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const parentsFight = (n) => edges.every(([f, t]) => t !== n.id || FIGHT.has(byId[f].type));
  const forced = pick(rng, layers[2]);
  const used = new Set();
  const names = new Set();
  for (const node of nodes) {
    const l = node.layer;
    if (l === LAYERS - 1) node.type = 'boss';
    else if (l > 0 && parentsFight(node) && (node === forced || rng() < 0.38)) node.type = rng() < 0.5 ? 'feast' : 'mutation';
    else if (l >= 2 && rng() < 0.28) node.type = 'elite';

    node.biome = l === LAYERS - 1 ? 'caldera' : pick(rng, BIOME_IDS);
    node.rival = node.type === 'boss' ? 'hunger' : pick(rng, RIVAL_STRAINS);
    node.size = SIZE[l];
    node.difficulty = node.type === 'elite' ? Math.round((DIFFICULTY[l] + 0.15) * 100) / 100 : DIFFICULTY[l];
    node.seed = Math.floor(rng() * 0x7fffffff);
    do node.name = `${pick(rng, NAME_A)} ${pick(rng, NAME_B[node.biome])}`; while (names.has(node.name));
    names.add(node.name);
    if (node.type === 'boss') node.name = 'The Maw of the First Hunger';
    node.rivalBoons = rivalBoons(rng, RIVAL_BOONS[l] + (node.type === 'elite' ? 1 : 0));
    if (node.type === 'elite') node.affixes = rollAffixes(node.seed, l >= 4 ? 2 : 1);

    if (node.type === 'mutation') {
      const fresh = EVENTS.filter((e) => !used.has(e.id));
      const ev = pick(rng, fresh.length ? fresh : EVENTS);
      used.add(ev.id);
      node.event = { id: ev.id, title: ev.title, text: ev.text };
      node.choices = ev.choices;
    } else if (node.type === 'feast') {
      const a = Math.floor(rng() * FEAST_BONUSES.length);
      const b = (a + 1 + Math.floor(rng() * (FEAST_BONUSES.length - 1))) % FEAST_BONUSES.length;
      const [id] = rollBoons(rng, { boons: [], unlocked }, 1);
      node.event = { id: 'feast', title: 'A Feast', text: 'No rival here, only meat. Choose what to carry forward.' };
      node.choices = [FEAST_BONUSES[a], FEAST_BONUSES[b],
        evolveChoice(id)];
    }
  }

  return {
    seed, strain: strainId, boons: [], layer: 0, nodes, edges, current: null, pending: null,
    history: [], essence: 0, startBonus: {}, rivalExtra: 0, difficultyBonus: 0, won: false,
    memory: [...memory], banished: [],
  };
}

/** What the rolls need to know about this run. */
const rollTeam = (run) => ({ boons: run.boons, strain: run.strain, unlocked: memoryEffects(run.memory).unlocked, banished: run.banished ?? [] });

const nodeById = (run, id) => run.nodes.find((n) => n.id === id);
const evolveChoice = (id) => ({ text: `Evolve: ${BOON_BY_ID[id].name}. ${BOON_BY_ID[id].desc}`, effect: { boon: id } });

/** Feasts are laid when the run begins: take anything banished since off the table. */
function dropBanished(run) {
  for (const node of run.nodes) {
    if (node.type !== 'feast') continue;
    node.choices?.forEach((c, i) => {
      if (!run.banished?.includes(c.effect?.boon)) return;
      const [id] = rollBoons(mulberry32((node.seed ^ 0x42414e) >>> 0), rollTeam(run), 1);
      if (id) node.choices[i] = evolveChoice(id);
    });
  }
}

/** Nodes that can be entered next. */
export function available(run) {
  if (run.won) return [];
  if (!run.current) return run.nodes.filter((n) => n.layer === 0);
  return run.edges.filter(([f]) => f === run.current).map(([, t]) => nodeById(run, t));
}

export function enterRegion(run, id) {
  const node = available(run).find((n) => n.id === id);
  if (!node) return null;
  run.pending = id;
  return node;
}

/** Call after winning a battle (boons = the player's full list) or finishing an event. */
export function completeRegion(run, { boons, stats } = {}) {
  const node = nodeById(run, run.pending);
  if (!node) return run;
  if (boons) run.boons = [...boons];
  dropBanished(run);
  run.current = node.id;
  run.pending = null;
  run.layer = node.layer + 1;
  run.essence += { battle: 2, elite: 4, boss: 10 }[node.type] ?? 1;
  run.history.push({ id: node.id, type: node.type, name: node.name, stats: stats ?? null });
  if (node.type === 'elite') offerSpoils(run, node);
  if (node.type === 'boss') run.won = true;
  return run;
}

/** Elite victory: three rare-or-better evolutions, one of which must be taken before moving on. */
function offerSpoils(run, node) {
  const picks = rollBoons(mulberry32((node.seed ^ 0x53504f49) >>> 0), rollTeam(run), 3, (x) => x.rarity !== 'common');
  if (!picks.length) return;
  run.reward = {
    id: node.id, type: 'reward', name: node.name,
    event: { id: 'spoils', title: 'Spoils of the Entrenched', text: 'Its Heart was old and well fed. Take one shape from it.' },
    choices: picks.map((id) => ({ text: `${BOON_BY_ID[id].name} (${BOON_BY_ID[id].rarity}). ${BOON_BY_ID[id].desc}`, effect: { boon: id } })),
  };
}

export function claimReward(run, choiceIndex) {
  const choice = run.reward?.choices[choiceIndex];
  if (!choice) return null;
  run.boons.push(choice.effect.boon);
  delete run.reward;
  return { text: choice.text, gained: [choice.effect.boon], lost: [] };
}

/** What Ancestral Memory gives a lost battle: the run goes on, one evolution poorer. Null if it cannot. */
export function reprieve(run) {
  if (run.reprieved || !memoryEffects(run.memory).secondChance) return null;
  run.reprieved = true;
  const rng = mulberry32((run.seed + run.history.length * 7919) >>> 0);
  const [lost = null] = run.boons.length ? run.boons.splice(Math.floor(rng() * run.boons.length), 1) : [];
  run.pending = null;
  dropBanished(run);
  return { lost };
}

export function battleConfig(run, node) {
  const fx = memoryEffects(run.memory);
  const start = { ...BASE_START };
  for (const [k, v] of Object.entries(fx.start)) start[k] = (start[k] ?? 0) + v;
  for (const [k, v] of Object.entries(run.startBonus)) start[k] = Math.max(0, (start[k] ?? 0) + v);
  const extra = rivalBoons(mulberry32(node.seed ^ 0x9e3779b9), run.rivalExtra);
  return {
    seed: node.seed, biome: node.biome, size: node.size,
    strains: [run.strain, node.rival],
    boons: [[...run.boons], [...node.rivalBoons, ...extra]],
    aiTeams: [1],
    affixes: [...(node.affixes ?? [])],
    boss: node.type === 'boss',
    difficulty: Math.round((node.difficulty + run.difficultyBonus) * 100) / 100,
    start,
    perks: { unlocked: fx.unlocked, banished: [...(run.banished ?? [])], rerolls: fx.rerolls, banishes: fx.banishes, free: fx.free },
  };
}

/** Apply a feast or mutation choice and complete the node. Returns {text, gained, lost}. */
export function resolveEvent(run, node, choiceIndex) {
  const choice = node.choices?.[choiceIndex];
  if (!choice || !available(run).some((n) => n.id === node.id)) return null;
  const e = choice.effect;
  const rng = mulberry32((node.seed + choiceIndex * 7919) >>> 0);
  const gained = [], lost = [];

  for (let i = 0; i < (e.lose ?? 0) && run.boons.length; i++) {
    lost.push(...run.boons.splice(Math.floor(rng() * run.boons.length), 1));
  }
  const gain = (rarity) => {
    const team = rollTeam(run);
    const fresh = (x) => !lost.includes(x.id);
    let [id] = rollBoons(rng, team, 1, (x) => x.rarity === rarity && fresh(x));
    if (!id) [id] = rollBoons(rng, team, 1, fresh);
    if (id) { run.boons.push(id); gained.push(id); }
  };
  for (const rarity of ['common', 'rare', 'apex']) for (let i = 0; i < (e[rarity] ?? 0); i++) gain(rarity);
  if (e.boon) {
    const owned = run.boons.filter((x) => x === e.boon).length;
    if (owned < BOON_BY_ID[e.boon].max) { run.boons.push(e.boon); gained.push(e.boon); }
    else gain(BOON_BY_ID[e.boon].rarity);
  }
  for (const [k, v] of Object.entries(e.bonus ?? {})) run.startBonus[k] = (run.startBonus[k] ?? 0) + v;
  run.rivalExtra += e.rivalBoon ?? 0;
  run.difficultyBonus += e.difficulty ?? 0;
  run.essence += e.essence ?? 0;

  run.pending = node.id;
  completeRegion(run);
  return { text: choice.text, gained, lost };
}
