// Cards for everything heritable: evolutions, plasmids and vials, each with its own rendered plate.
import { DEED_BY_ID } from '../config/deeds.js';
import { el, btn, cap } from './dom.js';
import { BOONS, UNITS, BUILDINGS } from './cfg.js';
import { TRAITS, TRAIT_AT, lineages, FAMILIES } from '../config/boons.js';
import { PLASMID_BY_ID, VIAL_BY_ID, WRAPPED } from '../config/plasmids.js';
import { genePlate, GENE, hashOf } from '../render/geneart.js';

/** What each trait does to the look of a brood (see render/models/growths.js). */
export const MARK_TEXT = {
  swarm: ['Your brood bristles.', 'The bristles stand.'], carapace: ['Blades of bone break through your backs.', 'The blades lengthen.'],
  venom: ['Your brood fills with green.', 'The sacs are full.'], mind: ['Your brood opens another eye.', 'All its eyes are open.'],
  bloom: ['Your brood flowers.', 'Your brood is a garden.'], helix: ['The code climbs out along your backs.', 'The code stands up.'],
};
export const FAMILY = { swarm: 'Swarm', carapace: 'Carapace', venom: 'Venom', mind: 'Mind', bloom: 'Bloom', helix: 'Helix' };
export const RARITY = { common: 'Common', rare: 'Rare', apex: 'Apex', chimera: 'Chimera' };
export const numbers = (s) => String(s).split(/([+\-−]?\d+(?:\.\d+)?%?)/).map((p, i) => (i % 2 ? el('b', 'num', p) : p));

const BY_FLAG = {
  bloodtithe: ['ravager', 2], cannibal: ['ravager', 1], twinbirth: ['skitter', 2], volatile: ['skitter', 3], frenzy: ['skitter', 1], thorns: ['carapace', 3], rattle: ['heart', 1], rigor: ['heart', 1], stillbirth: ['broodpit', 2], midwife: ['broodpit', 1], regrowth: ['ravager', 1], splitter: ['ravager', 2],
  phoenixheart: ['heart', 1], corrosive: ['quill', 1], lifesteal: ['stinger', 2], mirecreep: ['polyp', 3], thirdeye: ['mindreaver', 1], homecreep: ['synapse', 2], symbiosis: ['gizzard', 2], overgrowth: ['polyp', 1], scavenger: ['skitter', 5],
  refrain: ['cantor', 1], perennial: ['sower', 3], taproot: ['sower_rooted', 1], unheard: ['hollow', 1], cleancut: ['hollow', 2], openbook: ['changeling', 1], testament: ['changeling', 2], selection: ['alpha', 1], mitosis: ['skitter', 2], telomere: ['ravager', 3], contagion: ['bombard', 1], codebreaker: ['heart', 1],
  quickstudy: ['cortex', 1], transfer: ['mindreaver', 2], livingsoil: ['polyp', 2], perfectcopy: ['quill', 2], junkdna: [null, 1], polyploid: [null, 1], recombine: [null, 1], genesis: ['crucible', 1], atavism: ['behemoth', 1], founder: [null, 1], menagerie: ['weaver', 1], secondstrand: [null, 1],
};
const BY_KEY = {
  hatch: 'broodpit', refine: 'gizzard', extract: 'gnawer', vein: 'ventricle', build: 'gizzard', creep: 'polyp', turret: 'spine', heal: 'mender', psyche: 'synapse', heart: 'heart', siege: 'bombard', power: 'weaver',
};
const BY_POWER = { rage: ['skitter', 5], miasma: ['bombard', 1], quake: ['behemoth', 1], spawnrain: ['skitter', 5], replicate: ['quill', 3], graft: ['mender', 1], stasis: ['weaver', 1], unravel: [null, 1] };
const BY_ID = {
  thick_hide: ['ravager', 1], long_legs: ['skitter', 3], potent_venom: ['stinger', 1], long_throat: ['quill', 3], foresight: ['prowler', 1], living_mountain: ['behemoth', 1], glass_fangs: ['skitter', 1], heat_shock: ['bombard', 1], fast_twitch: ['spitjaw', 1],
  base_pairs: [null, 1], polymerase: [null, 1], silent_mutation: ['skitter', 1], point_mutation: ['alpha', 1], splice_variant: ['warden', 1], dominant_allele: [null, 1], single_will: ['alpha', 1], dense_organs: ['carapace', 1], cheap_growth: ['polyp', 2], fast_growth: ['broodpit', 2], endless_tide: ['skitter', 5],
  knotted_thread: ['~fork', 1], trophy_hook: ['~spur', 1], weathervane: ['~eye', 1], false_dawn: ['~orb', 1], first_drawing: ['broodpit', 1], old_quarrel: ['carapace', 1],
  amber_bead: ['~orb', 1], old_tooth: ['tooth*', 1], wax_sheath: ['carapace', 1], spur: ['~spur', 1], stray_bases: ['~bases', 1], seer_stone: ['~eye', 1], black_lip: ['~lips', 1], market_tongue: ['~tongue', 1],
  lucky_codon: ['~codon', 1], split_tongue: ['~fork', 1], primordial_soup: ['bilevat', 1], undying_spore: ['fungus*', 1], golden_base: ['~bar', 1], second_strand: ['helix', 1],
  lichen_map: ['polyp', 1], slick_lining: ['ventricle', 1], second_rind: ['carapace', 2], barb_script: ['quill', 1], cold_yolk: ['warden', 1], knit_scar: ['broodpit', 1], sour_blood: ['bombard', 1], pale_milk: ['weaver', 1], codon_mould: ['fungus*', 3], long_fuse: ['crucible', 1],
  seed_of_worlds: ['helix', 1], hush_crown: ['hollow', 1], vial_wings: ['stinger', 3], vial_ichor: ['proboscis', 1], vial_numb: ['mindreaver', 1], vial_mending: ['weaver', 1],
  long_needle: ['stitcher', 1], spare_parts: ['stitcher', 2], wrapped: ['~orb', 1], storm_glass: ['~orb', 1], star_chart: ['~eye', 1], hungry_ring: ['~lips', 1], heavy_crown: ['alpha', 1], siege_tongue: ['~tongue', 1], thin_wall: ['broodpit', 1], ground_treaty: ['fungus*', 1], empty_throne: ['~spur', 1],
  vial_lullaby: ['cantor', 1], vial_firsts: ['broodpit', 1], vial_few: ['ravager', 1], vial_mercy: ['tooth*', 2], vial_samples: ['cortex', 1], vial_nest: ['stitcher', 2],
  vial_weather: ['~orb', 1], vial_star: ['~eye', 1], vial_stone: ['behemoth', 1], vial_crowd: ['synapse', 1],
  vial_glut: ['gnawer', 1], vial_teeth: ['tooth*', 3], vial_amnion: ['~orb', 1],
  chitin_tide: ['skitter', 5], toxic_litter: ['skitter', 3], telepathy: ['mindreaver', 2], budding: ['broodpit', 3], runaway: ['skitter', 2], acid_plate: ['ravager', 1], thinking_stone: ['spine', 3], coral_reef: ['carapace', 3], living_fossil: ['behemoth', 1],
  immune_memory: ['carapace', 1], bottleneck: ['ravager', 1], genetic_drift: ['helix', 1], tissue_samples: ['cortex', 1], scar_tissue: ['tooth*', 2], firstborn: ['broodpit', 1], loose_letters: ['rib*', 2], directed_evolution: ['synapse', 1],
  grief_reflex: ['skitter', 2], long_stride: ['prowler', 2], standing_stone: ['behemoth', 1], slow_gestation: ['warden', 1], coup_de_grace: ['ravager', 1], glass_teeth: ['tooth*', 3], lodestone: ['synapse', 2], ossuary: ['rib*', 1], native_flora: ['fungus*', 3], full_expression: ['changeling', 1],
  neurotoxin: ['hollow', 1], rotting_field: ['polyp', 3], mutagen: ['alpha', 1], root_mind: ['ventricle', 1], open_genome: ['cortex', 1], tree_of_life: ['helix', 1],
  wide_brood: ['synapse', 1], deep_well: ['synapse', 3], mass_overmind: ['mindreaver', 3], world_womb: ['heart', 1], deep_maws: ['gnawer', 2], fat_roots: ['gnawer', 1], nitrogen_fixers: ['gnawer', 3], marrow_miners: ['proboscis', 1], arc_lineage: ['mindreaver', 2],
};
/** [model, how many] that best shows what a card does. */
export function subjectOf(item) {
  if (BY_ID[item.id]) return BY_ID[item.id];
  if (item.power && BY_POWER[item.power]) return BY_POWER[item.power];
  for (const f of item.flags ?? []) if (BY_FLAG[f]) return BY_FLAG[f];
  const unit = Object.keys(item.units ?? {})[0] ?? Object.keys(item.organs ?? {})[0];
  if (unit) return [unit, 3];
  const keys = [...Object.keys(item.mods ?? {}), ...Object.keys(item.adds ?? {})];
  for (const k of keys) {
    const [a, b] = k.split('.');
    if (UNITS[a]) return [a, 1 + (hashOf(item.id) % 3)];
    if (BUILDINGS[b]) return [b, 1];
    if (BUILDINGS[a] && a !== 'heart') return [a, 2];
    if (b === 't3') return ['crucible', 1];
    if (b === 't2') return ['warden', 1];
    if (BY_KEY[a]) return [BY_KEY[a], 1];
  }
  return [null, 1];
}

const FORMS = ['cross', 'cross', 'column', 'cross'];
const RING = { common: ['#c79a5e', '#ffe9c0'], rare: ['#4fc3d9', '#d2fbff'], apex: ['#ffb52e', '#fff1c0'] };
const VIAL = ['#ff6d8d', '#ffe0e8'];

export function plateFor(kind, id, w = 460, h = 380) {
  const item = { boon: BOONS, plasmid: PLASMID_BY_ID, vial: VIAL_BY_ID, deed: DEED_BY_ID, wrapped: { wrapped: WRAPPED } }[kind][id];
  const [subject, count] = item?.art ?? (item ? subjectOf(item) : [null, 1]), seed = hashOf(id);
  const [color, accent] = kind === 'boon' || kind === 'deed' ? GENE[item?.family] ?? GENE.helix : kind === 'plasmid' ? RING[item?.rarity] : kind === 'wrapped' ? ['#b9a48e', '#fff0d8'] : VIAL;
  const form = kind === 'plasmid' ? 'ring' : kind === 'vial' || kind === 'wrapped' ? 'column' : subject ? FORMS[seed % 4] : 'open';
  try {
    return genePlate({ twin: item?.cross ? GENE[item.cross[1]][0] : null, subject, count: kind === 'plasmid' ? 1 : count, color, accent, seed, form, w, h });
  } catch (e) { console.warn('[card art]', e.message); return ''; }
}

/** A small plate that is only drawn once it is scrolled into view, one a frame, so a page of a hundred opens at once. */
const waiting = [];
let drawing = 0;
const drawNext = () => {
  const img = waiting.shift();
  if (img?.isConnected) { img.src = plateFor(img.dataset.kind, img.dataset.id, 264, 216); img.classList.add('in'); }
  drawing = waiting.length ? requestAnimationFrame(drawNext) : 0;
};
const watcher = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((seen) => {
  for (const e of seen) if (e.isIntersecting) { watcher.unobserve(e.target); waiting.push(e.target); }
  if (waiting.length && !drawing) drawing = requestAnimationFrame(drawNext);
}, { rootMargin: '160px' });
export function lazyPlate(kind, id) {
  const img = el('img', { class: 'lazyart', alt: '', draggable: 'false' });
  img.dataset.kind = kind; img.dataset.id = id;
  watcher?.observe(img);
  return img;
}

/** The card's own banding, as a chromosome would show it. */
export function bands(id, color, n = 26) {
  let h = hashOf(id), out = '', x = 0;
  for (let i = 0; i < n; i++) {
    h = (Math.imul(h, 48271) + 11) >>> 0;
    const w = 2 + (h % 7), a = [0.12, 0.3, 0.55, 0.95][(h >> 5) % 4];
    if (i === Math.floor(n * 0.4)) { out += `<path d="M${x} 0l5 4 5 -4v8l-5 -4 -5 4z" fill="${color}"/>`; x += 11; continue; }
    out += `<rect x="${x}" y="0" width="${w}" height="8" fill="${color}" opacity="${a}"/>`;
    x += w + 1;
  }
  return `<svg class="bands" viewBox="0 0 ${x} 8" preserveAspectRatio="none" aria-hidden="true">${out}</svg>`;
}

/** Where this lineage stands with the card taken: pips to the next trait. */
export function lineageLine(family, owned) {
  const n = (lineages(owned)[family] ?? 0) + 1, ease = owned.includes('dominant_allele') ? 1 : 0;
  const tier = n <= TRAIT_AT[0] - ease ? 0 : n <= TRAIT_AT[1] - ease ? 1 : 2;
  if (tier > 1) return el('span', 'trait full', `${FAMILY[family]} lineage complete`);
  const need = TRAIT_AT[tier] - ease, t = TRAITS[family][tier], done = n >= need;
  return el('span', { class: 'trait' + (done ? ' full' : ''), title: t.desc },
    el('span', 'pips', Array.from({ length: need }, (_, i) => el('i', i < n - 1 ? 'on' : i === n - 1 ? 'new' : null))),
    el('span', null, done ? 'Expresses ' : '', el('b', null, t.name), `: ${t.desc}`));
}

/**
 * A card. kind: boon | plasmid | vial. opts: owned (evolutions carried), onclick, no (its place, for the key),
 * note, price node, small, disabled.
 */
export function geneCard(kind, id, { owned = [], onclick, no, note = '', foot = '', small = false, disabled = false } = {}) {
  const item = { boon: BOONS, plasmid: PLASMID_BY_ID, vial: VIAL_BY_ID, wrapped: { wrapped: WRAPPED } }[kind][id] || { name: id, desc: '', rarity: 'common', family: 'helix' };
  const [color, accent] = kind === 'boon' ? GENE[item.family] ?? GENE.helix : kind === 'plasmid' ? RING[item.rarity] : kind === 'wrapped' ? ['#b9a48e', '#fff0d8'] : VIAL;
  const have = kind === 'boon' ? owned.filter((x) => x === id).length : 0;
  const what = kind === 'boon' ? item.cross ? item.cross.map((f) => FAMILY[f]).join(' × ') : `${FAMILY[item.family]} lineage` : kind === 'plasmid' ? 'Plasmid' : kind === 'wrapped' ? 'Unlabelled' : 'Vial';
  const c = btn(`gene k-${kind} rar-${item.rarity || 'common'}${small ? ' small' : ''}`, onclick,
    el('span', 'gart', el('img', { src: plateFor(kind, id), alt: '', draggable: 'false' })),
    no ? el('kbd', null, no) : '',
    el('span', 'gbody',
      el('span', 'gline', el('span', null, what), el('span', 'grar', kind === 'vial' ? 'One battle' : kind === 'wrapped' ? '?' : RARITY[item.rarity] || cap(item.rarity))),
      el('span', 'gname', item.name, have ? el('small', 'num', ` ×${have + 1}`) : ''),
      el('span', { class: 'gbands', html: bands(id, color) }),
      el('span', 'gdesc', numbers(item.desc)),
      item.flavor && !small ? el('span', 'gflavor', item.flavor) : '',
      el('span', 'gfoot', kind !== 'boon' ? '' : item.cross ? el('span', 'trait full', 'Counts toward both lineages') : lineageLine(item.family, owned), note ? el('span', 'gnote', note) : '', foot)));
  c.style.setProperty('--gene', color);
  c.style.setProperty('--gene-hi', accent);
  if (item.cross) c.style.setProperty('--gene-two', GENE[item.cross[1]][0]);
  if (disabled) c.setAttribute('aria-disabled', 'true');
  return c;
}

export const codon = (n) => el('span', { class: 'codon num', title: 'Codons' }, el('span', { html: CODON }), String(n));
export const CODON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4c0 6 16 10 16 16M20 4C20 10 4 14 4 20" fill="none" stroke="#f0c04a" stroke-width="2.6" stroke-linecap="round"/><path d="M6.500 6.500h11M9 9.500h6M9 14.500h6M6.500 17.500h11" stroke="#fff2c0" stroke-width="1.800" stroke-linecap="round"/></svg>';

/** The lineages carried and the traits they express, as one row. */
export function lineageRow(ids) {
  const n = lineages(ids), ease = ids.includes('dominant_allele') ? 1 : 0;
  return el('span', 'lineages', FAMILIES.filter((f) => n[f]).map((f) => {
    const tier = TRAIT_AT.filter((t) => n[f] >= t - ease).length;
    const tip = TRAITS[f].map((t, i) => `${TRAIT_AT[i] - ease}: ${t.name}. ${t.desc}${tier > i ? ' (expressed)' : ''}`).join('\n');
    const s = el('span', { class: `lin t${tier}`, title: tip }, el('i'), `${FAMILY[f]} ${n[f]}`, tier ? el('b', null, TRAITS[f][tier - 1].name) : '');
    s.style.setProperty('--gene', GENE[f][0]);
    return s;
  }));
}
