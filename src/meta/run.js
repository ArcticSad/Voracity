// A run: a branching path of regions ending at the First Hunger. Plain JSON, deterministic.
import { BOON_BY_ID, rollBoons } from '../config/boons.js';
import { BIOME_IDS } from '../config/biomes.js';
import { RIVAL_STRAINS, PLAYER_STRAINS, STRAINS } from '../config/strains.js';
import { LAWS } from '../config/laws.js';
import { CHAMPIONS } from '../config/champions.js';
import { AFFIXES } from '../config/affixes.js';
import { memoryEffects } from '../config/memory.js';
import { EVENTS, FEAST_BONUSES, REST_CHOICES, TALE_BY_ID } from '../config/events.js';
import { PLASMID_BY_ID, VIALS, VIAL_BY_ID, PRICES, plasmidEffects, rollPlasmids } from '../config/plasmids.js';
import { depthEffects } from '../config/depths.js';
import { VOWS, VOW_BY_ID, VOW_REFUSE, VOW_PRICE, vowChoice } from '../config/vows.js';
import { FACES, FACE_IDS } from '../config/faces.js';
import { newTangle, turned, spent, prizeOf } from '../config/tangle.js';
import { mulberry32 } from '../sim/util.js';

/** Battles on the way to and including the First Hunger. */
export const FRONTS = 6;
/** How many stops lie between one front and the next. */
const GAPS = [1, 2, 1, 2, 2];
export const LAYERS = FRONTS + GAPS.reduce((a, b) => a + b);
export const MAX_VIALS = 3;
export const BASE_START = { biomass: 220, calcite: 80 };
const DIFFICULTY = [0.7, 0.85, 1.05, 1.25, 1.5, 1.9];
const SIZE = [96, 96, 104, 112, 120, 128];
const RIVAL_BOONS = [0, 3, 7, 11, 16, 20];
const FIGHT = new Set(['battle', 'elite', 'boss']);

const NAME_A = ['The Weeping', 'The Sunken', 'The Howling', 'The Salted', 'The Smoking', 'The Gnawed', 'The Sleeping', 'The Broken', 'The Amber', 'The Hollow', 'The Black', 'The Scalded'];
const NAME_B = {
  dunes: ['Dunes', 'Sandsea', 'Ergs', 'Sunscar', 'Drifts'],
  boneflats: ['Ossuary', 'Pans', 'Ribfields', 'Jawlands', 'Saltwaste'],
  redmarsh: ['Fen', 'Mire', 'Sumps', 'Wallows', 'Bloodflats'],
  fungal: ['Sporewood', 'Caps', 'Rotgrove', 'Mycelia', 'Thicket'],
  reef: ['Reef', 'Coils', 'Shoals', 'Spiral Beds', 'Dry Sea'],
  archive: ['Archive', 'Shelves', 'Glacier', 'Cold Stacks', 'Permafrost'],
  caldera: ['Caldera', 'Ashfall', 'Cinders', 'Vents', 'Furnace'],
};

export { EVENTS, FEAST_BONUSES };

const PLACES = {
  market: ['The Gene Market', 'The Barter Pool', 'The Codon Stalls'],
  bed: ['The Crossing Bed', 'The Marriage Pool', 'The Square Garden'],
  echoes: ['The Hall of Echoes', 'The Listening Gallery', 'The Place That Answers'],
  tangle: ['The Knotted Gene', 'The Wrong Order', 'The Backward Spring'],
  splice: ['The Splicing Pool', 'The Open Table', 'The Seam'],
  vault: ['The Fossil Vault', 'The Amber Cache', 'The Sealed Clutch'],
  vow: ['The Listening Stone', 'The Oath Pit', 'The Old Witness'],
  rest: ['The Still Cavern', 'The Dormant Hollow', 'The Warm Dark'],
  feast: ['The Carrion Field', 'The Fat Valley', 'The Open Larder'],
};
export const isFight = (type) => FIGHT.has(type);
/** Which front a node belongs to; runs saved before interludes had one front per layer. */
export const frontOf = (node) => node.front ?? node.layer;

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

function rivalBoons(rng, n) {
  const team = { boons: [] };
  for (let i = 0; i < n; i++) {
    const [id] = rollBoons(rng, team, 1, (x) => !x.flags.includes('thirdeye') && !x.cross);
    if (id) team.boons.push(id);
  }
  return team.boons;
}

/** Three regions in five have a law, and no two on a front the same. Its own stream too. */
function rollLaw(seed, near) {
  const rng = mulberry32((seed ^ 0x4c4157) >>> 0);
  if (rng() >= 0.6) return null;
  const fresh = LAWS.filter((l) => !near.includes(l.id));
  return fresh[Math.floor(rng() * fresh.length)].id;
}
/** Its own stream, so affixes never reshuffle the rest of a seeded run. */
function rollAffixes(seed, n) {
  const rng = mulberry32((seed ^ 0x41464658) >>> 0), pool = AFFIXES.map((a) => a.id);
  return Array.from({ length: n }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}

/** Every entrenched rival has a champion, and from the third front some others do too. */
function rollChampion(node) {
  const rng = mulberry32((node.seed ^ 0x4348) >>> 0);
  if (node.type !== 'elite' && !(node.type === 'battle' && node.front >= 2 && rng() < 0.4)) return null;
  return CHAMPIONS[Math.floor(rng() * CHAMPIONS.length)].id;
}

/** The path: a front, one or two stops where nobody fights, the next front, and so on. */
function plan() {
  const out = [];
  for (let f = 0; f < FRONTS; f++) {
    out.push({ front: f, stop: false });
    for (let g = 0; g < (GAPS[f] ?? 0); g++) out.push({ front: f, stop: true, last: f === FRONTS - 2 && g === GAPS[f] - 1 });
  }
  return out;
}

/** One planet a day, the same for everybody: {day, seed, strain}. */
export function dailyOf(date = new Date()) {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  let seed = 2166136261;
  for (const ch of 'voracity' + day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rng = mulberry32(seed);
  return { day, seed: seed & 0x7fffffff, strain: PLAYER_STRAINS[Math.floor(rng() * PLAYER_STRAINS.length)] };
}
export function newRun(seed = Date.now() >>> 0, strainId = 'choir', memory = [], depth = 0) {
  const deep = depthEffects(depth);
  const fx = memoryEffects(memory);
  const { unlocked } = fx;
  const rng = mulberry32(seed);
  const steps = plan();
  const layers = steps.map((step, l) => {
    const n = l === LAYERS - 1 || step.last ? 1 : l === 0 ? 2 : step.stop ? 3 : 2 + (rng() < 0.5 ? 1 : 0);
    return Array.from({ length: n }, (_, i) => ({
      id: `n${l}_${i}`, layer: l, front: step.front, stop: step.stop,
      x: 0.03 + (l / (LAYERS - 1)) * 0.94,
      y: n === 1 ? 0.5 : 0.18 + (i / (n - 1)) * 0.64 + (rng() - 0.5) * 0.1,
      type: 'battle',
    }));
  });

  // edges: nearest neighbour in the next layer, sometimes a second branch; no orphans
  const edges = [];
  const link = (a, b) => { if (!edges.some(([f, t]) => f === a.id && t === b.id)) edges.push([a.id, b.id]); };
  const nearest = (node, list) => [...list].sort((p, q) => Math.abs(p.y - node.y) - Math.abs(q.y - node.y));
  for (let l = 0; l < LAYERS - 1; l++) {
    for (const a of layers[l]) {
      const [first, second] = nearest(a, layers[l + 1]);
      link(a, first);
      if (second && rng() < (layers[l + 1][0].stop ? 0.85 : 0.55)) link(a, second);
    }
    for (const b of layers[l + 1]) {
      if (!edges.some(([, t]) => t === b.id)) link(nearest(b, layers[l])[0], b);
    }
  }

  // what the stops hold: every layer offers three different things, and a market always waits before the end
  let since = 0;
  steps.forEach((step, l) => {
    if (!step.stop) return;
    if (step.last) { layers[l][0].type = 'market'; return; }
    const bag = [['mutation', 5], ['market', since > 1 ? 12 : 3], ['tangle', 2], ['echoes', 2], ['bed', 2], ['splice', 2], ['vault', 2], ['rest', 2], ['feast', 2], ['vow', 2]];
    since++;
    // the middle stop is reachable from most places, so what the run needs goes there
    for (const node of [layers[l][1], layers[l][0], layers[l][2]]) {
      let r = rng() * bag.reduce((t, x) => t + x[1], 0), i = 0;
      while (i < bag.length - 1 && r >= bag[i][1]) r -= bag[i++][1];
      node.type = bag[i][0];
      // mutations may share a layer: no two are alike
      if (node.type === 'mutation') bag[i][1] = 1.5;
      else bag.splice(i, 1);
      if (node.type === 'market') since = 0;
    }
  });

  const nodes = layers.flat();
  const used = new Set();
  const names = new Set();
  for (const node of nodes) {
    const l = node.front;
    if (node.layer === LAYERS - 1) node.type = 'boss';
    else if (!node.stop && l >= 1 && rng() < deep.elite) node.type = 'elite';

    node.biome = node.type === 'boss' ? 'caldera' : pick(rng, BIOME_IDS);
    node.rival = node.type === 'boss' ? 'hunger' : pick(rng, RIVAL_STRAINS);
    node.size = SIZE[l];
    node.difficulty = node.type === 'elite' ? Math.round((DIFFICULTY[l] + 0.15) * 100) / 100 : DIFFICULTY[l];
    node.seed = Math.floor(rng() * 0x7fffffff);
    if (PLACES[node.type]) {
      const free = PLACES[node.type].filter((x) => !names.has(x));
      node.name = pick(rng, free.length ? free : PLACES[node.type]);
    } else do node.name = `${pick(rng, NAME_A)} ${pick(rng, NAME_B[node.biome])}`; while (names.has(node.name));
    names.add(node.name);
    if (node.type === 'boss') { node.face = FACE_IDS[mulberry32((node.seed ^ 0x46414345) >>> 0)() * 3 | 0]; node.name = FACES[node.face].place; }
    node.rivalBoons = node.stop ? [] : rivalBoons(rng, RIVAL_BOONS[l] + (node.type === 'elite' ? 1 : 0) + (node.type === 'boss' && deep.boss ? 2 : 0));
    const lord = rollChampion({ ...node, front: l });
    if (lord) node.champion = lord;
    if (node.type === 'elite') node.affixes = rollAffixes(node.seed, (l >= 4 ? 2 : 1) + deep.affix);
    else if (node.type === 'boss' && deep.boss) node.affixes = rollAffixes(node.seed, 2);

    if (node.type === 'battle' && l >= 1) node.law = rollLaw(node.seed, nodes.filter((n) => n.front === l).map((n) => n.law));

    if (node.type === 'mutation') {
      const fits = EVENTS.filter((e) => !e.strain || e.strain === strainId), fresh = fits.filter((e) => !used.has(e.id)), own = fresh.filter((e) => e.strain);
      // what is meant for you finds you more often than chance would have it
      const ev = pick(rng, own.length && rng() < 0.22 ? own : fresh.length ? fresh : fits);
      used.add(ev.id);
      node.event = { id: ev.id, art: ev.art, title: ev.title, text: ev.text };
      node.choices = ev.choices;
    } else if (node.type === 'tangle') {
      node.tangle = newTangle(node.seed, l);
    } else if (node.type === 'feast') {
      const bag = [...FEAST_BONUSES], take = () => bag.splice(Math.floor(rng() * bag.length), 1)[0];
      const [id] = rollBoons(rng, { boons: [], unlocked, strain: strainId }, 1);
      node.event = { id: 'feast', art: 'feast', title: 'A Feast', text: 'No rival here, only plenty. Choose what to carry forward.' };
      node.choices = [take(), take(), ...Array.from({ length: fx.feast ?? 0 }, take), evolveChoice(id)];
    } else if (node.type === 'rest') {
      const bag = REST_CHOICES.slice(1), out = [REST_CHOICES[0]];
      while (out.length < 3 + (fx.rest ?? 0)) out.push(bag.splice(Math.floor(rng() * bag.length), 1)[0]);
      node.event = { id: 'rest', art: 'rest', title: 'Dormancy', text: 'Warm rock, slow water, nothing hunting. The brood folds itself small, and the code runs quietly without you.' };
      node.choices = out;
    } else if (node.type === 'vow') {
      const bag = [...VOWS], take = () => bag.splice(Math.floor(rng() * bag.length), 1)[0];
      node.event = { id: 'vow', art: 'eye', title: 'The Old Witness', text: 'It has no use for you, but it likes to be told things and then watch. Say what you will do in the next battle you win.' };
      node.choices = [vowChoice(take()), vowChoice(take()), vowChoice(take()), { ...VOW_REFUSE }];
    } else if (node.type === 'vault') {
      const [a, b] = rollPlasmids(rng, [], 2);
      node.event = { id: 'vault', art: 'amber', title: 'What Was Sealed Here', text: 'Rings of old code, wax-dark and patient. The seal will bear opening once.' };
      node.choices = [plasmidChoice(a), plasmidChoice(b), { text: 'Take the seal itself. Gain 80 Codons.', effect: { codons: 80 } }];
    }
  }

  const run = {
    seed, strain: strainId, boons: [], layer: 0, front: 0, nodes, edges, current: null, pending: null,
    history: [], essence: 0, startBonus: {}, rivalExtra: deep.rivalExtra, difficultyBonus: deep.difficulty, depth, won: false,
    memory: [...memory], banished: [], codons: 40 + (fx.codons ?? 0), plasmids: [], vials: [],
  };
  inherit(run, fx);
  return run;
}

/** What Ancestral Memory hands a new run before its first step. */
function inherit(run, fx) {
  const rng = mulberry32((run.seed ^ 0x494e4852) >>> 0);
  if (fx.vials) for (let i = 0; i < fx.vials; i++) gainVial(run, rng);
  for (let i = 0; i < fx.plasmids; i++) run.plasmids.push(rollPlasmids(rng, run.plasmids, 1, (x) => x.rarity === 'common')[0]);
  const what = fx.inherit ?? [];
  if (!what.length) return;
  const choices = [];
  if (what.includes('boon')) choices.push(...rollBoons(rng, rollTeam(run), 2 + (what.includes('rare') ? 0 : 1) - (what.includes('chimera') ? 1 : 0), (x) => x.rarity === 'common').map(evolveChoice));
  if (what.includes('rare')) choices.push(...rollBoons(rng, rollTeam(run), 1, (x) => x.rarity === 'rare').map(evolveChoice));
  if (what.includes('plasmid')) choices.push(...rollPlasmids(rng, run.plasmids, 1, (x) => x.rarity === 'common').map(plasmidChoice));
  if (what.includes('chimera')) choices.push(...rollBoons(rng, { ...rollTeam(run), mixed: true }, 1, (x) => x.cross).map(evolveChoice));
  run.reward = {
    id: 'birth', type: 'reward', name: 'Before the first step', label: 'Inheritance',
    event: { id: 'birth', art: 'helix', title: 'What You Were Born With', text: 'The dead leave more than hunger. One thing comes with you.' }, choices,
  };
}

/** What the rolls need to know about this run. */
const rollTeam = (run) => ({ boons: run.boons, strain: run.strain, unlocked: memoryEffects(run.memory).unlocked, banished: run.banished ?? [] });

const nodeById = (run, id) => run.nodes.find((n) => n.id === id);
const evolveChoice = (id) => ({ text: `Evolve: ${BOON_BY_ID[id].name}. ${BOON_BY_ID[id].desc}`, effect: { boon: id } });
const plasmidChoice = (id) => ({ text: `Plasmid: ${PLASMID_BY_ID[id].name}. ${PLASMID_BY_ID[id].desc}`, effect: { plasmid: id } });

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
export function completeRegion(run, { boons, stats, hungers = 0, codons = 0 } = {}) {
  const node = nodeById(run, run.pending);
  if (!node) return run;
  if (boons) run.boons = [...boons];
  dropBanished(run);
  run.current = node.id;
  run.pending = null;
  run.layer = node.layer + 1;
  if (FIGHT.has(node.type)) {
    run.front = frontOf(node) + 1;
    run.vials = [];
    judge(run, { ...stats, hungers });
    const fx = plasmidEffects(run.plasmids);
    run.codons = (run.codons ?? 0) + Math.min(45, Math.round((run.codons ?? 0) * fx.interest)) + 45 + 6 * frontOf(node) + (node.type === 'elite' ? 35 : 0) + fx.codons + memoryEffects(run.memory).pay + codons + hungers * (3 + fx.hunger);
  }
  run.essence += { battle: 2, elite: 4, boss: 10, market: 0, splice: 0 }[node.type] ?? 1;
  if (FIGHT.has(node.type)) run.essence += memoryEffects(run.memory).essence + depthEffects(run.depth).essence;
  run.history.push({ id: node.id, type: node.type, name: node.name, stats: stats ?? null });
  if (node.type === 'elite') offerSpoils(run, node);
  if (node.type === 'boss') run.won = true;
  if (FIGHT.has(node.type) || run.layer === LAYERS - 1) ripen(run);
  return run;
}

/** A battle won settles what was sworn before it. The verdict stays in `run.sworn` for the result page. */
function judge(run, stats) {
  delete run.sworn;
  const vow = VOW_BY_ID[run.vow];
  delete run.vow;
  if (!vow) return;
  const oath = plasmidEffects(run.plasmids).oath, kept = vow.kept(stats), out = { gained: [], lost: [], notes: [] };
  if (kept) applyEffect(run, oath ? { ...vow.effect, codons: (vow.effect.codons ?? 0) + oath } : vow.effect, mulberry32((run.seed ^ 0x564f57) + run.history.length * 7919 >>> 0), out);
  else if (!oath) run.codons = Math.max(0, (run.codons ?? 0) - VOW_PRICE);
  run.sworn = { id: vow.id, kept, cost: kept || oath ? 0 : VOW_PRICE, gained: out.gained, notes: out.notes };
}

/** Something left behind catches up: after the next battle won, and always before the First Hunger. */
export function ripen(run) {
  if (run.won || run.reward || run.splice || !run.tales?.length) return false;
  const i = run.tales.findIndex((t) => run.front >= t.due || run.layer === LAYERS - 1);
  const tale = i >= 0 && TALE_BY_ID[run.tales.splice(i, 1)[0].id];
  if (!tale) return false;
  run.reward = { id: 'tale', type: 'reward', name: 'Some way on', label: 'It comes back', event: { id: tale.id, art: tale.art, title: tale.title, text: tale.text }, choices: tale.choices };
  return true;
}

/** Elite victory: two rare-or-better evolutions and a plasmid, one of which must be taken before moving on. */
function offerSpoils(run, node, times = 1 + plasmidEffects(run.plasmids).spoils) {
  const rng = mulberry32((node.seed ^ 0x53504f49 ^ times) >>> 0);
  const picks = rollBoons(rng, rollTeam(run), 2, (x) => x.rarity !== 'common');
  const rings = rollPlasmids(rng, run.plasmids, 3 - picks.length);
  if (!picks.length && !rings.length) return;
  run.reward = {
    id: node.id, type: 'reward', name: node.name, label: 'Spoils', again: times - 1,
    event: { id: 'spoils', art: 'husk', title: 'Spoils of the Entrenched', text: 'Its Heart was old and well fed. Take one thing from its code.' },
    choices: [...picks.map((id) => ({ text: `${BOON_BY_ID[id].name} (${BOON_BY_ID[id].rarity}). ${BOON_BY_ID[id].desc}`, effect: { boon: id } })), ...rings.map(plasmidChoice)],
  };
}

export function claimReward(run, choiceIndex) {
  const reward = run.reward, choice = reward?.choices[choiceIndex];
  const can = choice && canChoose(run, choice);
  if (!can?.ok) return null;
  run.codons = (run.codons ?? 0) - can.price;
  const out = { text: choice.text, gained: [], lost: [], notes: [] };
  delete run.reward;
  run.claims = (run.claims ?? 0) + 1;
  applyEffect(run, choice.effect, mulberry32((run.seed + run.history.length * 104729 + run.claims * 15485863 + choiceIndex * 7919) >>> 0), out);
  if (reward.again > 0) offerSpoils(run, nodeById(run, reward.id), reward.again);
  ripen(run);
  return out;
}

/** What Ancestral Memory gives a lost battle: the run goes on, one evolution poorer. Null if it cannot. */
export function reprieve(run) {
  const spore = run.plasmids?.indexOf('undying_spore') ?? -1;
  if (spore >= 0) {
    run.plasmids.splice(spore, 1);
    run.pending = null;
    return { lost: null, spore: true };
  }
  if (Number(run.reprieved ?? 0) >= memoryEffects(run.memory).secondChance) return null;
  run.reprieved = Number(run.reprieved ?? 0) + 1;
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
  const plasmids = [...(run.plasmids ?? [])], vials = [...(run.vials ?? [])], ring = plasmidEffects(plasmids);
  for (const item of [...plasmids.map((id) => PLASMID_BY_ID[id]), ...vials.map((id) => VIAL_BY_ID[id])]) {
    for (const [k, v] of Object.entries(item?.start ?? {})) start[k] = (start[k] ?? 0) + v;
  }
  for (const [k, v] of Object.entries(run.startBonus)) start[k] = Math.max(0, (start[k] ?? 0) + v);
  const deep = depthEffects(run.depth);
  for (const k of ['biomass', 'calcite']) start[k] = Math.round(start[k] * deep.start);
  const extra = rivalBoons(mulberry32(node.seed ^ 0x9e3779b9), run.rivalExtra);
  return {
    seed: node.seed, biome: node.biome, size: node.size,
    strains: [run.strain, node.rival],
    boons: [[...run.boons], [...node.rivalBoons, ...extra]],
    aiTeams: [1],
    affixes: [...(node.affixes ?? [])],
    champion: node.champion ? { id: node.champion, front: frontOf(node) } : null,
    boss: node.type === 'boss', face: node.face, law: node.law ?? null,
    difficulty: Math.round(Math.max(0.6, node.difficulty + run.difficultyBonus + fx.difficulty) * 100) / 100,
    start,
    perks: { unlocked: fx.unlocked, banished: [...(run.banished ?? [])], rerolls: fx.rerolls + ring.rerolls + (STRAINS[run.strain]?.rerolls ?? 0), banishes: fx.banishes + ring.banishes, free: fx.free, memory: { mods: deep.heart === 1 ? fx.mods : { ...fx.mods, 'heart.organhp': (fx.mods['heart.organhp'] ?? 1) * deep.heart }, adds: fx.adds, flags: fx.flags } },
    plasmids, vials,
  };
}

// ---------- between battles: effects, events, the market, the splicing pool ----------
/** Whether a choice can be taken now: {ok, reason}. */
export function canChoose(run, choice) {
  const price = costOf(run, choice.cost ?? 0);
  if ((run.codons ?? 0) < price) return { ok: false, reason: `${price - (run.codons ?? 0)} more Codons needed`, price };
  if (run.boons.length < (choice.needs ?? 0)) return { ok: false, reason: `Needs ${choice.needs} evolution${choice.needs === 1 ? '' : 's'}`, price };
  return { ok: true, reason: null, price };
}
/** A price after Market Tongue and Ancestral Memory have had their say. */
export const costOf = (run, base) => Math.round(base * depthEffects(run.depth).price * (1 - Math.min(0.5, plasmidEffects(run.plasmids).discount + (memoryEffects(run.memory).discount ?? 0))));

function gainVial(run, rng, id = VIALS[Math.floor(rng() * VIALS.length)].id) {
  run.vials ??= [];
  if (run.vials.length >= MAX_VIALS) { run.codons += 15; return null; }
  run.vials.push(id);
  return id;
}

/** Everything an event can do, in one place. `out` collects {gained, lost, notes}. */
function applyEffect(run, e, rng, out) {
  const lose = (id) => { run.boons.splice(run.boons.indexOf(id), 1); out.lost.push(id); };
  for (let i = 0; i < (e.lose ?? 0) && run.boons.length; i++) lose(run.boons[Math.floor(rng() * run.boons.length)]);
  const gain = (rarity) => {
    const team = rollTeam(run);
    const fresh = (x) => !out.lost.includes(x.id);
    let [id] = rollBoons(rng, team, 1, (x) => x.rarity === rarity && fresh(x));
    if (!id) [id] = rollBoons(rng, team, 1, fresh);
    if (id) { run.boons.push(id); out.gained.push(id); }
  };
  for (let i = 0; i < (e.swap ?? 0) && run.boons.length; i++) {
    const old = run.boons[Math.floor(rng() * run.boons.length)];
    lose(old);
    gain(BOON_BY_ID[old]?.rarity ?? 'common');
  }
  for (const rarity of ['common', 'rare', 'apex']) for (let i = 0; i < (e[rarity] ?? 0); i++) gain(rarity);
  if (e.boon) {
    const owned = run.boons.filter((x) => x === e.boon).length;
    if (owned < BOON_BY_ID[e.boon].max) { run.boons.push(e.boon); out.gained.push(e.boon); }
    else gain(BOON_BY_ID[e.boon].rarity);
  }
  const ring = (id) => {
    if (!id) { run.codons += 60; return; }
    if (run.plasmids.includes(id)) [id] = rollPlasmids(rng, run.plasmids, 1);
    if (id) { run.plasmids.push(id); out.notes.push(`Plasmid: ${PLASMID_BY_ID[id].name}`); }
  };
  run.plasmids ??= [];
  if (e.plasmid) ring(e.plasmid);
  if (e.plasmids === 'rare') ring(rollPlasmids(rng, run.plasmids, 1, (x) => x.rarity !== 'common')[0]);
  else for (let i = 0; i < (e.plasmids ?? 0); i++) ring(rollPlasmids(rng, run.plasmids, 1)[0]);
  for (const id of [...(e.vialIds ?? []), ...Array.from({ length: e.vials ?? 0 })]) {
    const got = gainVial(run, rng, id);
    out.notes.push(got ? VIAL_BY_ID[got].name : 'No room for the vial: 15 Codons');
  }
  for (const [k, v] of Object.entries(e.bonus ?? {})) run.startBonus[k] = (run.startBonus[k] ?? 0) + v;
  run.rivalExtra += e.rivalBoon ?? 0;
  run.difficultyBonus += e.difficulty ?? 0;
  run.essence += e.essence ?? 0;
  if (e.codons) { run.codons = Math.max(0, (run.codons ?? 0) + e.codons); out.notes.push(`${e.codons > 0 ? '+' : ''}${e.codons} Codons`); }
  if (e.gamble) {
    const won = rng() < e.gamble.p + plasmidEffects(run.plasmids).luck;
    out.notes.push(won ? 'The odds fall your way' : 'The odds fall the other way');
    applyEffect(run, (won ? e.gamble.win : e.gamble.lose) ?? {}, rng, out);
  }
  if (e.slay || e.unlaw) {
    const here = nodeById(run, run.current)?.layer ?? -1, ahead = run.nodes.filter((n) => n.layer > here && !n.stop && n.type !== 'boss');
    const strip = (key, from, yes, no) => {
      const layer = Math.min(...from.map((n) => n.layer)), hit = ahead.filter((n) => n.layer === layer && n[key]);
      for (const n of hit) delete n[key];
      out.notes.push(hit.length ? yes : no);
      if (!hit.length) run.codons = (run.codons ?? 0) + 40;
    };
    if (e.slay) strip('champion', ahead.filter((n) => n.champion), 'A champion ahead will not rise', 'No champion was left to stop: +40 Codons');
    if (e.unlaw) strip('law', ahead, 'The next ground keeps no laws', 'The next ground had no laws: +40 Codons');
  }
  if (e.vow) { run.vow = e.vow; out.notes.push(`Sworn: ${VOW_BY_ID[e.vow].say}`); }
  if (e.tale) (run.tales ??= []).push({ id: e.tale, due: run.front + 1 });
  if (e.pick) offerPick(run, e.pick, rng);
  if (e.splice) run.splice = { op: e.splice, uses: 1 };
}

/** One of three, chosen on the next page. */
function offerPick(run, { what, rarity, family }, rng) {
  let choices;
  if (what === 'plasmid') choices = rollPlasmids(rng, run.plasmids, 3).map(plasmidChoice);
  else {
    let ids = rollBoons(rng, { ...rollTeam(run), mixed: rarity === 'chimera' }, 3, (x) => (!rarity || x.rarity === rarity) && (!family || x.family === family));
    if (!ids.length) ids = rollBoons(rng, rollTeam(run), 3);
    choices = ids.map(evolveChoice);
  }
  if (!choices.length) { run.codons += 60; return; }
  run.reward = { id: 'pick', type: 'reward', name: 'One of three', label: 'A choice', event: { id: 'pick', art: 'helix', title: what === 'plasmid' ? 'Three Rings' : 'Three Readings', text: 'The same strand, read three ways. Only one can be kept.' }, choices };
}

/** Take an event's choice and complete the node. Returns {text, gained, lost, notes}, or null if it cannot be taken. */
export function resolveEvent(run, node, choiceIndex) {
  const choice = node.choices?.[choiceIndex];
  if (!choice || !available(run).some((n) => n.id === node.id)) return null;
  const can = canChoose(run, choice);
  if (!can.ok) return null;
  run.codons = (run.codons ?? 0) - can.price;
  const out = { text: choice.text, gained: [], lost: [], notes: [] };
  applyEffect(run, choice.effect, mulberry32((node.seed + choiceIndex * 7919) >>> 0), out);
  run.pending = node.id;
  completeRegion(run);
  return out;
}

/** What is in the parcel: mostly worth a little less than it costs, now and then a great deal more. */
function wrap(rng, run) {
  const r = rng(), evo = (rarity) => ({ kind: 'boon', id: rollBoons(rng, rollTeam(run), 1, (x) => x.rarity === rarity)[0] });
  const it = r < 0.4 ? evo('common') : r < 0.67 ? evo('rare') : r < 0.73 ? evo('apex') : r < 0.92 ? { kind: 'plasmid', id: rollPlasmids(rng, run.plasmids, 1)[0] } : null;
  return it?.id ? it : { kind: 'vial', id: VIALS[Math.floor(rng() * VIALS.length)].id };
}

/** The market's goods, laid out the first time it is entered. */
export function openMarket(run, node) {
  if (!node.stock) {
    node.restocks ??= 0;
    const rng = mulberry32((node.seed ^ 0x4d41524b) + node.restocks * 7919 >>> 0);
    const fx = memoryEffects(run.memory);
    const boons = rollBoons(rng, rollTeam(run), 3 + (fx.stock ?? 0));
    // one rare is always on the table
    if (!boons.some((id) => BOON_BY_ID[id].rarity !== 'common')) {
      const [id] = rollBoons(rng, rollTeam(run), 1, (x) => x.rarity === 'rare');
      if (id) boons[0] = id;
    }
    const vials = [...VIALS];
    node.stock = [
      ...boons.map((id) => ({ kind: 'boon', id, base: PRICES[BOON_BY_ID[id].rarity] })),
      ...rollPlasmids(rng, run.plasmids, 3).map((id) => ({ kind: 'plasmid', id, base: PRICES.plasmid[PLASMID_BY_ID[id].rarity] })),
      ...[0, 1].map(() => ({ kind: 'vial', id: vials.splice(Math.floor(rng() * vials.length), 1)[0].id, base: PRICES.vial })),
    ];
    // something is always going cheap
    const deal = node.stock[Math.floor(rng() * node.stock.length)];
    deal.base = Math.round(deal.base / 2);
    deal.deal = true;
    node.stock.push({ kind: 'wrapped', id: 'wrapped', base: PRICES.wrapped, inside: wrap(rng, run) });
  }
  return node.stock;
}
export function buy(run, node, i) {
  const item = node.stock?.[i];
  if (!item || item.sold) return { ok: false, reason: 'Already gone' };
  const price = costOf(run, item.base);
  if (run.codons < price) return { ok: false, reason: `${price - run.codons} more Codons needed` };
  if (item.kind === 'wrapped') {
    const { kind, id } = item.inside;
    run.codons -= price;
    item.sold = true;
    // what cannot be carried is bought back on the spot
    const no = kind === 'vial' ? run.vials.length >= MAX_VIALS : kind === 'plasmid' ? run.plasmids.includes(id) : run.boons.filter((x) => x === id).length >= BOON_BY_ID[id].max;
    if (no) run.codons += price;
    else run[{ boon: 'boons', plasmid: 'plasmids', vial: 'vials' }[kind]].push(id);
    return { ok: true, inside: item.inside, back: no };
  }
  if (item.kind === 'vial' && run.vials.length >= MAX_VIALS) return { ok: false, reason: `You can carry ${MAX_VIALS} vials` };
  if (item.kind === 'boon' && run.boons.filter((x) => x === item.id).length >= BOON_BY_ID[item.id].max) return { ok: false, reason: 'Already grown to its limit' };
  if (item.kind === 'plasmid' && run.plasmids.includes(item.id)) return { ok: false, reason: 'Already carried' };
  run.codons -= price;
  item.sold = true;
  run[{ boon: 'boons', plasmid: 'plasmids', vial: 'vials' }[item.kind]].push(item.id);
  return { ok: true };
}
/** What a stall gives for a plasmid you carry: always less than any stall would ask for it. */
export const sellPrice = (id, run) => Math.round(PRICES.plasmid[PLASMID_BY_ID[id].rarity] * 0.25 * (1 + memoryEffects(run.memory).sell));
export function sell(run, id) {
  const i = run.plasmids.indexOf(id);
  if (i < 0) return { ok: false, reason: 'Not yours to sell' };
  const price = sellPrice(id, run);
  run.plasmids.splice(i, 1);
  run.codons += price;
  return { ok: true, price };
}
export const restockPrice = (run, node) => costOf(run, PRICES.restock * Math.max(0, 1 + (node.restocks ?? 0) - memoryEffects(run.memory).restock));
export function restock(run, node) {
  const price = restockPrice(run, node);
  if (run.codons < price) return false;
  run.codons -= price;
  node.restocks = (node.restocks ?? 0) + 1;
  delete node.stock;
  openMarket(run, node);
  return true;
}
export const ECHO_TRIES = 7;
/** Twelve cells of an echoing hall, six things said twice. */
export function openEchoes(run, node) {
  if (node.echo) return node.echo;
  const rng = mulberry32((node.seed ^ 0x4543484f) >>> 0), team = rollTeam(run);
  const rare = rollBoons(rng, team, 1, (x) => x.rarity === 'rare'), plain = rollBoons(rng, team, 3, (x) => x.rarity === 'common');
  const said = [...rare, ...plain].slice(0, 3).map((id) => ({ kind: 'boon', id }));
  const [ring] = rollPlasmids(rng, run.plasmids, 1);
  if (ring) said.push({ kind: 'plasmid', id: ring });
  said.push({ kind: 'vial', id: pick(rng, VIALS).id });
  for (const n of [50, 35, 25]) if (said.length < 6) said.push({ kind: 'codons', n });
  const cells = said.flatMap((x) => [{ ...x }, { ...x }]);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return node.echo = { cells, first: null, tries: ECHO_TRIES };
}
export const echoOver = (e) => e.tries <= 0 || e.cells.every((c) => c.found);
/** Ask one cell. The first of a pair is only heard; the second either answers it or does not. */
export function askEcho(run, node, i) {
  const e = node.echo, c = e?.cells[i];
  if (!c || c.found || i === e.first || echoOver(e)) return null;
  if (e.first == null) { e.first = i; return { heard: true }; }
  const a = e.cells[e.first], from = e.first;
  e.first = null; e.tries--;
  if (a.kind !== c.kind || a.id !== c.id || a.n !== c.n) return { miss: [from, i] };
  a.found = c.found = true;
  const out = { match: [from, i], text: '', gained: [], lost: [], notes: [] };
  applyEffect(run, c.kind === 'boon' ? { boon: c.id } : c.kind === 'plasmid' ? { plasmid: c.id } : c.kind === 'vial' ? { vialIds: [c.id] } : { codons: c.n }, mulberry32((node.seed + i) >>> 0), out);
  return out;
}
export const BED_CUT = 30;
export const strikePrice = (run) => (memoryEffects(run.memory).freecut ? 0 : costOf(run, BED_CUT));
/** The four children two evolutions could have, as a square: [{ids, kind}]. The same parents always show the same four. */
export function brood(run, node, a, b) {
  if (a === b || !run.boons.includes(a) || !run.boons.includes(b)) return null;
  [a, b] = [a, b].sort();
  let h = (node.seed ^ 0x42454421) >>> 0;
  for (const ch of a + b) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rng = mulberry32(h), left = [...run.boons];
  for (const id of [a, b]) left.splice(left.indexOf(id), 1);
  const fa = BOON_BY_ID[a].family, fb = BOON_BY_ID[b].family, taken = new Set([a, b]);
  const one = (test, mixed) => { const [id] = rollBoons(rng, { ...rollTeam(run), boons: left, mixed }, 1, (x) => !taken.has(x.id) && test(x)); if (id) taken.add(id); return id; };
  const rare = (f) => one((x) => x.family === f && !x.cross && x.rarity === 'rare') ?? one((x) => !x.cross && x.rarity === 'rare');
  const both = one((x) => x.cross?.includes(fa) && x.cross.includes(fb) && fa !== fb, true) ?? one((x) => !x.cross && x.rarity === 'apex' && (x.family === fa || x.family === fb)) ?? one((x) => !x.cross && x.rarity !== 'common');
  const plain = [fa, fb].map((f) => one((x) => x.family === f && !x.cross && x.rarity === 'common') ?? one((x) => !x.cross && x.rarity === 'common'));
  const born = [{ kind: 'one', after: a, ids: [rare(fa)] }, { kind: 'both', ids: [both] }, { kind: 'plain', ids: plain }, { kind: 'one', after: b, ids: [rare(fb)] }];
  for (const c of born) c.ids = c.ids.filter(Boolean);
  return born;
}
/** Pay to be sure one of the four is not the one born. Once a bed. */
export function strike(run, node, i) {
  const price = strikePrice(run), bed = (node.bed ??= {});
  if (bed.child != null || bed.struck != null || !(i >= 0 && i < 4) || run.codons < price) return false;
  run.codons -= price;
  bed.struck = i;
  return true;
}
/** Both parents are spent, and one child is born. */
export function crossbreed(run, node, a, b) {
  const bed = (node.bed ??= {}), four = bed.child == null ? brood(run, node, a, b) : null;
  if (!four) return null;
  const rng = mulberry32((node.seed ^ 0x4249) + run.boons.length * 31 >>> 0), odds = [0, 1, 2, 3].filter((i) => i !== bed.struck);
  bed.child = odds[Math.floor(rng() * odds.length)];
  for (const id of [a, b]) run.boons.splice(run.boons.indexOf(id), 1);
  run.boons.push(...four[bed.child].ids);
  return { child: bed.child, gained: four[bed.child].ids, lost: [a, b] };
}
/** Turn a stretch of a tangled strand around. */
export function turnTangle(run, node, i, j) {
  const t = node.tangle;
  if (!t || i === j || spent(t) || !(t.order.length > Math.max(i, j)) || Math.min(i, j) < 0) return false;
  t.order = turned(t.order, i, j);
  t.turns++;
  return true;
}
/** Take what the strand is worth as it stands, and move on. */
export function takeTangle(run, node) {
  if (!node.tangle || !available(run).some((n) => n.id === node.id)) return null;
  const prize = prizeOf(node.tangle), out = { text: prize.text, gained: [], lost: [], notes: [] };
  applyEffect(run, prize.effect, mulberry32((node.seed + 31) >>> 0), out);
  run.pending = node.id;
  completeRegion(run);
  return out;
}
/** Leave a market or a pool: the way on opens. */
export function leaveStop(run, node) {
  if (!available(run).some((n) => n.id === node.id)) return false;
  run.pending = node.id;
  completeRegion(run);
  return true;
}

export const SPLICES = {
  excise: { name: 'Excise', desc: 'Cut one evolution out for good.' },
  copy: { name: 'Replicate', desc: 'Grow a second copy of a common evolution.' },
  transmute: { name: 'Transmute', desc: 'Turn one evolution into another of the same rarity, from another lineage.' },
  refine: { name: 'Refine', desc: 'Trade one evolution for a random one a rarity higher.' },
};
const HIGHER = { common: 'rare', rare: 'apex', apex: 'apex', chimera: 'apex' };
/** May `op` be done to evolution `id`? */
export function canSplice(run, op, id) {
  const b = BOON_BY_ID[id];
  if (!b || !run.boons.includes(id)) return false;
  return op !== 'copy' || run.boons.filter((x) => x === id).length < (b.rarity === 'common' ? b.max + 1 : 1);
}
/** Alter one evolution. Returns {gained, lost} or null. */
export function splice(run, op, id) {
  if (!canSplice(run, op, id)) return null;
  const b = BOON_BY_ID[id], out = { gained: [], lost: [], notes: [] };
  run.spliced = (run.spliced ?? 0) + 1;
  const rng = mulberry32((run.seed ^ 0x53504c43) + run.spliced * 7919 >>> 0);
  if (op === 'copy') { run.boons.push(id); out.gained.push(id); return out; }
  run.boons.splice(run.boons.indexOf(id), 1);
  out.lost.push(id);
  if (op === 'excise') return out;
  const want = op === 'refine' ? HIGHER[b.rarity] : b.rarity;
  let [got] = rollBoons(rng, rollTeam(run), 1, (x) => x.rarity === want && x.id !== id && (op === 'refine' || x.family !== b.family));
  if (!got) [got] = rollBoons(rng, rollTeam(run), 1, (x) => x.id !== id);
  if (got) { run.boons.push(got); out.gained.push(got); }
  return out;
}
/** What the next cut costs at a splicing pool: the first is free. */
export const splicePrice = (run, node) => costOf(run, PRICES.excise * Math.min(3, Math.max(0, (node.cuts ?? 0) - (node.type === 'splice' ? memoryEffects(run.memory).cuts : 0))));
export function spliceAt(run, node, op, id) {
  const price = splicePrice(run, node);
  if (run.codons < price) return null;
  const out = splice(run, op, id);
  if (out) { run.codons -= price; node.cuts = (node.cuts ?? 0) + 1; }
  return out;
}
