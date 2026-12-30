// Plasmids: rings of borrowed code carried for a whole run. Vials: brews spent on the next battle.
// mods/adds/flags join the player's modifiers in battle; start/units/organs are placed when it begins;
// `run` holds effects that work between battles (see meta/run.js).
const p = (id, name, rarity, desc, flavor, o = {}) => ({ id, name, rarity, desc, flavor, mods: {}, adds: {}, flags: [], start: {}, units: {}, organs: {}, run: {}, ...o });

export const PLASMIDS = [
  p('amber_bead', 'Amber Bead', 'common', 'Each battle starts with +90 biomass and +50 calcite.', 'Something was caught mid-meal, and is still chewing.', { start: { biomass: 90, calcite: 50 } }),
  p('ring_of_voices', 'Ring of Voices', 'common', '+10 psyche.', 'It hums at the pitch of whoever holds it.', { adds: { 'psyche.cap': 10 } }),
  p('old_tooth', 'Old Tooth', 'common', 'All units deal +7% damage.', 'Worn flat by a jaw no one has seen.', { mods: { 'unit.dmg': 1.07 } }),
  p('wax_sheath', 'Waxen Sheath', 'common', 'All units have +7% health.', 'Shed by something in a hurry.', { mods: { 'unit.hp': 1.07 } }),
  p('spur', 'Running Spur', 'common', 'All units move 8% faster.', 'It points north, then changes its mind.', { mods: { 'unit.speed': 1.08 } }),
  p('marrow_key', 'Marrow Key', 'common', 'Organs cost 7% less.', 'It fits every bone.', { mods: { 'build.cost': 0.93 } }),
  p('brood_jelly', 'Brood Jelly', 'common', 'Hatching takes 9% less time.', 'Feed it to one egg. Watch the others notice.', { mods: { 'hatch.time': 0.91 } }),
  p('salt_lung', 'Salt Lung', 'common', 'Refining is 12% faster.', 'It breathes for the stomachs.', { mods: { 'refine.rate': 1.12 } }),
  p('stray_bases', 'Stray Bases', 'common', '+20 Codons after every battle.', 'Loose letters, swept up from the floor.', { run: { codons: 20 } }),
  p('root_hair', 'Root Hair', 'common', 'Extraction is 10% faster.', 'A single thread, a mile long.', { mods: { 'extract.rate': 1.1 } }),
  p('lichen_map', 'Lichen Map', 'common', 'Creep reaches 20% farther.', 'It shows where you will have been.', { mods: { 'creep.radius': 1.2 } }),
  p('slick_lining', 'Slick Lining', 'common', 'Veins run 25% faster.', 'Nothing sticks. Nothing stays.', { mods: { 'vein.speed': 1.25 } }),
  p('second_rind', 'Second Rind', 'common', 'All units have +1 armour.', 'The first one was only for show.', { adds: { 'unit.armor': 1 } }),
  p('barb_script', 'Barb Script', 'common', 'Skitters and Quillbacks deal +13% damage.', 'One line, repeated until it is sharp.', { mods: { 'skitter.dmg': 1.13, 'quill.dmg': 1.13 } }),
  p('storm_glass', 'Storm Glass', 'common', 'Hazards hurt your bodies and organs half as much.', 'The weather inside it is always worse.', { mods: { 'hazard.dmg': 0.5 } }),
  p('star_chart', 'Star Chart', 'common', 'Omens answer you 35% faster.', 'Every star on it has already fallen.', { mods: { 'omen.claim': 1.35 } }),
  p('cold_yolk', 'Cold Yolk', 'common', 'War Den creatures hatch 13% faster.', 'It keeps. It keeps and keeps.', { mods: { 'hatch.t2': 0.87 } }),

  p('first_litter', 'First Litter', 'rare', 'Each battle starts with 6 Skitters and 2 Quillbacks.', 'They were born waiting.', { units: { skitter: 6, quill: 2 } }),
  p('second_pit', 'The Second Pit', 'rare', 'Each battle starts with a grown Brood Pit.', 'Dig here. It has already been dug.', { organs: { broodpit: 1 } }),
  p('seer_stone', 'Seer Stone', 'rare', '+1 evolution reroll in each battle.', 'It shows the hand you were not dealt.', { run: { rerolls: 1 } }),
  p('black_lip', 'Black Lip', 'rare', '+1 banish in each battle.', 'It has said no since before there were questions.', { run: { banishes: 1 } }),
  p('echo_gland', 'Echo Gland', 'rare', 'Powers recharge 30% faster.', 'Scream once. Scream again for free.', { mods: { 'power.cd': 0.7 } }),
  p('iron_spiracle', 'Iron Spiracle', 'rare', 'Turrets deal +25% damage and have +25% health.', 'It inhales splinters.', { mods: { 'turret.dmg': 1.25, 'spine.organhp': 1.25, 'mortar.organhp': 1.25 } }),
  p('wound_memory', 'Wound Memory', 'rare', 'Your Heart has +20% health and mends twice as fast.', 'It remembers being whole.', { mods: { 'heart.organhp': 1.2, 'heart.regen': 2 } }),
  p('phage_crown', 'Phage Crown', 'rare', 'Units deal +20% damage to organs.', 'Six legs, one needle, no second thoughts.', { mods: { 'siege.dmg': 1.2 } }),
  p('market_tongue', 'Market Tongue', 'rare', 'Everything costs 20% fewer Codons.', 'It haggles in its sleep.', { run: { discount: 0.2 } }),
  p('lucky_codon', 'The Lucky Codon', 'rare', 'Gambles succeed 20% more often.', 'Three letters that always come up.', { run: { luck: 0.2 } }),
  p('menagerie', 'Menagerie', 'rare', 'Units deal +3% damage for each plasmid you carry.', 'They get along. It is unsettling.', { flags: ['menagerie'] }),
  p('split_tongue', 'Split Tongue', 'rare', 'Rival Hearts leave two rewards to choose from after an entrenched battle, not one.', 'One half lies. The other is worse.', { run: { spoils: 1 } }),
  p('knit_scar', 'Knitted Scar', 'rare', 'Your organs, all but the Heart, regrow 1.2% health a second.', 'It has forgotten where it was cut.', { flags: ['reef'] }),
  p('sour_blood', 'Sour Blood', 'rare', 'Anything that bites one of your bodies takes 7 damage.', 'An acquired taste. Nobody has acquired it.', { flags: ['acidblood'] }),
  p('pale_milk', 'Pale Milk', 'rare', 'Weavers heal 40% more and have +25% health.', 'For the ones who come back open.', { mods: { 'heal.rate': 1.4, 'weaver.hp': 1.25 } }),
  p('codon_mould', 'Codon Mould', 'rare', 'After every battle, your Codons grow by a fifth, up to 45.', 'Leave letters in the damp, and see what they say.', { run: { interest: 0.2 } }),
  p('midwife', 'The Midwife', 'rare', 'Last broods of rival Hearts are 35% smaller, and each one you force pays 15 Codons.', 'She has never lost one she did not mean to.', { flags: ['midwife'] }),
  p('hungry_ring', 'The Hungry Ring', 'rare', 'All units deal +16% damage. It eats 15 of the Codons you earn from every battle.', 'You wear it. It has begun to say the same of you.', { mods: { 'unit.dmg': 1.16 }, run: { codons: -15 } }),
  p('heavy_crown', 'The Heavy Crown', 'rare', 'All units have +16% health and move 6% slower.', 'It fits. That is the worst of it.', { mods: { 'unit.hp': 1.16, 'unit.speed': 0.94 } }),
  p('siege_tongue', 'The Far Tongue', 'rare', 'Turrets reach 15% farther.', 'It can taste the next valley.', { mods: { 'turret.range': 1.15 } }),
  p('thin_wall', 'The Thin Wall', 'rare', 'Hatching takes 18% less time. Organs have 15% less health.', 'You can see them moving in there.', { mods: { 'hatch.time': 0.82, 'build.hp': 0.85 } }),
  p('long_fuse', 'The Long Fuse', 'rare', 'Tier III predators hatch 25% faster.', 'Lit before you were born.', { mods: { 'hatch.t3': 0.75 } }),

  p('primordial_soup', 'Primordial Soup', 'apex', 'Each battle starts with +50 chitin, +30 bile and +30 neurogel.', 'Still warm, four billion years on.', { start: { chitin: 50, acid: 30, neurogel: 30 } }),
  p('crown_of_eyes', 'Crown of Eyes', 'apex', 'Behemoths and Mindreavers have +30% health and damage.', 'The last thing to evolve was the audience.', { mods: { 'behemoth.hp': 1.3, 'behemoth.dmg': 1.3, 'mindreaver.hp': 1.3, 'mindreaver.dmg': 1.3 } }),
  p('undying_spore', 'Undying Spore', 'apex', 'Once, a lost battle costs this plasmid and not the run.', 'It has died before. It was not impressed.', { run: { spare: true } }),
  p('golden_base', 'The Golden Base', 'apex', '+4 Codons for every Hunger sated in battle.', 'The fifth letter. It is not in any of the books.', { run: { hunger: 4 } }),
  p('second_strand', 'The Second Strand', 'apex', 'The first evolution you take in each battle is copied, if it can be.', 'Every word, and its answer.', { flags: ['secondstrand'] }),
  p('seed_of_worlds', 'Seed of the Last World', 'apex', 'Each battle starts with a grown Helix Womb.', 'It was a planet, once. Somebody finished it.', { organs: { helix: 1 } }),
  p('hush_crown', 'The Hush Crown', 'apex', 'Every hit from your bodies and turrets slows its victim by 40% for 1.5s.', 'They kneel, because their legs have stopped.', { flags: ['numbing'] }),
  p('ground_treaty', 'A Treaty with the Ground', 'apex', 'The land no longer harms, moves or slows you, and creep reaches 20% farther.', 'Signed by both parties. One of them is a mountain.', { flags: ['native'], mods: { 'creep.radius': 1.2 } }),
  p('empty_throne', 'The Empty Throne', 'apex', 'All units have +15% health and damage. -10 psyche.', 'Nobody has sat here for some time. Listen to how well it runs.', { mods: { 'unit.hp': 1.15, 'unit.dmg': 1.15 }, adds: { 'psyche.cap': -10 } }),
  p('mother_cell', 'Mother Cell', 'apex', 'Your Heart makes 4 more biomass a second.', 'She has never stopped dividing.', { adds: { 'heart.income': 4 } }),
  p('knotted_thread', 'Knotted Thread', 'common', 'A vow you keep pays 40 Codons more. A vow you break costs nothing.', 'One knot for each thing it said it would do.', { run: { oath: 40 } }),
  p('trophy_hook', 'Trophy Hook', 'common', 'Champions are worth 30 more Codons.', 'It has room for one more. It always does.', { adds: { 'champion.prize': 30 } }),
  p('weathervane', 'The Weathervane', 'common', 'Omens answer you 35% faster.', 'It points at whatever is about to be your problem.', { mods: { 'omen.claim': 1.35 } }),
  p('false_dawn', 'False Dawn', 'rare', 'Champions rise 3 minutes later, and hatching takes 6% less time.', 'They are still asleep. Something is holding the sun down.', { adds: { 'champion.late': 180 }, mods: { 'hatch.time': 0.94 } }),
  p('first_drawing', 'The First Drawing', 'rare', 'The first body of each kind you hatch in a battle has 80% more health and damage.', 'Charcoal, on the inside of an egg. It is you, but better.', { flags: ['firstborn'] }),
  p('old_quarrel', 'An Old Quarrel', 'rare', 'Every rival body you kill teaches yours: 1% less damage from its kind, up to 30%.', 'Nobody remembers how it began. Your skin does.', { flags: ['immune'] }),
];
export const PLASMID_BY_ID = Object.fromEntries(PLASMIDS.map((x) => [x.id, x]));

const v = (id, name, desc, flavor, o = {}) => ({ id, name, desc, flavor, mods: {}, adds: {}, flags: [], start: {}, units: {}, organs: {}, ...o });
export const VIALS = [
  v('vial_glut', 'Vial of Glut', 'Next battle: +300 biomass and +120 calcite at the start.', 'Drink before you are hungry.', { start: { biomass: 300, calcite: 120 } }),
  v('vial_teeth', 'Vial of Teeth', 'Next battle: units deal +15% damage.', 'It bites on the way down.', { mods: { 'unit.dmg': 1.15 } }),
  v('vial_amnion', 'Vial of Amnion', 'Next battle: units have +15% health.', 'The first armour anyone wore.', { mods: { 'unit.hp': 1.15 } }),
  v('vial_haste', 'Vial of Haste', 'Next battle: hatching takes 20% less time.', 'Nine months, poured into a thimble.', { mods: { 'hatch.time': 0.8 } }),
  v('vial_guard', 'Vial of Plate', 'Next battle: begins with 3 Ravagers at your side.', 'Already growling.', { units: { ravager: 3 } }),
  v('vial_spines', 'Vial of Spines', 'Next battle: your Heart starts with 2 more Spine Clusters.', 'Plant, step back.', { organs: { spine: 2 } }),
  v('vial_strand', 'Vial of Strand', 'Next battle: +12 Apex Strand at the start, and Helix Wombs work 40% faster.', 'A shortcut through a billion years.', { start: { strand: 12 }, mods: { 'refine.helix': 1.4 } }),
  v('vial_wings', 'Vial of Wings', 'Next battle: begins with 4 Stingers at your side.', 'It is trying to leave the glass.', { units: { stinger: 4 } }),
  v('vial_ichor', 'Vial of Ichor', 'Next battle: +110 ichor and +35 neurogel at the start.', 'Thick, blue, and thinking.', { start: { ichor: 110, neurogel: 35 } }),
  v('vial_numb', 'Vial of Hush', 'Next battle: your hits slow their victims by 40% for 1.5s.', 'Drink. Wait. Do not try to stand.', { flags: ['numbing'] }),
  v('vial_mending', 'Vial of Mending', 'Next battle: units regrow 2% health a second after 5s without fighting.', 'It closes over your finger.', { flags: ['regrowth'] }),
  v('vial_weather', 'Vial of Fair Weather', 'Next battle: the land does not harm, move or slow you.', 'There is a small sun at the bottom.', { flags: ['native'] }),
  v('vial_star', 'Vial of Starlight', 'Next battle: Omens answer you twice as fast.', 'It leans toward the window.', { mods: { 'omen.claim': 2 } }),
  v('vial_stone', 'Vial of Stillness', 'Next battle: bodies that have stood still for 2s take 25% less damage.', 'You put it down an hour ago. It is still settling.', { flags: ['stonestill'] }),
  v('vial_crowd', 'Vial of Voices', 'Next battle: +16 psyche.', 'Hold it to your ear. Now hold it further away.', { adds: { 'psyche.cap': 16 } }),
  v('vial_roots', 'Vial of Roots', 'Next battle: extraction and refining are 18% faster.', 'The ground leans in.', { mods: { 'extract.rate': 1.18, 'refine.rate': 1.18 } }),
  v('vial_lullaby', 'Vial of Lullaby', 'Next battle: a champion rises 4 minutes later.', 'It is humming in there. Do not hum back.', { adds: { 'champion.late': 240 } }),
  v('vial_firsts', 'Vial of Firsts', 'Next battle: the first body of each kind you hatch has 80% more health and damage.', 'One drop each. There is only the one drop.', { flags: ['firstborn'] }),
  v('vial_few', 'Vial of the Few', 'Next battle: while you have fewer than 14 bodies, they deal 30% more damage and take 25% less.', 'It is nearly empty. That is how it works.', { flags: ['bottleneck'] }),
  v('vial_mercy', 'Vial of Endings', 'Next battle: your bodies deal +45% damage to bodies below 35% health.', 'It tastes of the last page.', { flags: ['mercy'] }),
  v('vial_samples', 'Vial of Samples', 'Next battle: every 20 kills yield 8 neurogel and 2 Apex Strand.', 'Somebody has written your name on it, and a date.', { flags: ['samples'] }),
  v('vial_nest', 'Vial of Stitches', 'Next battle: begins with 2 Stitchers at your side.', 'There are eyes in it. They are all from different people.', { units: { stitcher: 2 } }),
];
export const VIAL_BY_ID = Object.fromEntries(VIALS.map((x) => [x.id, x]));
export const PRICES = { common: 38, rare: 72, apex: 125, chimera: 115, plasmid: { common: 60, rare: 95, apex: 150 }, vial: 28, wrapped: 45, excise: 30, restock: 12 };

/** What the stallkeeper will not say. */
export const WRAPPED = { id: 'wrapped', name: 'Something Wrapped', rarity: 'rare', desc: 'An evolution, a plasmid or a vial. You will find out which when it is yours.', flavor: 'It is warm. It turned over when you picked it up.' };

const total = (list, key, table) => (list ?? []).reduce((s, id) => s + (table[id]?.run?.[key] ?? 0), 0);
/** What the carried plasmids do between battles. */
export const plasmidEffects = (ids) => ({
  codons: total(ids, 'codons', PLASMID_BY_ID), rerolls: total(ids, 'rerolls', PLASMID_BY_ID), banishes: total(ids, 'banishes', PLASMID_BY_ID),
  discount: total(ids, 'discount', PLASMID_BY_ID), luck: total(ids, 'luck', PLASMID_BY_ID), hunger: total(ids, 'hunger', PLASMID_BY_ID), interest: total(ids, 'interest', PLASMID_BY_ID), spoils: total(ids, 'spoils', PLASMID_BY_ID), oath: total(ids, 'oath', PLASMID_BY_ID),
});

/** n distinct plasmids not yet carried. */
export function rollPlasmids(rng, owned = [], n = 3, filter = null) {
  const pool = PLASMIDS.filter((x) => !owned.includes(x.id) && (!filter || filter(x))), out = [];
  const w = { common: 55, rare: 36, apex: 9 }, count = {};
  for (const x of pool) count[x.rarity] = (count[x.rarity] ?? 0) + 1;
  while (out.length < n && pool.length) {
    let r = rng() * pool.reduce((s, x) => s + w[x.rarity] / count[x.rarity], 0), i = 0;
    while (i < pool.length - 1 && r >= w[pool[i].rarity] / count[pool[i].rarity]) r -= w[pool[i].rarity] / count[pool[i++].rarity];
    out.push(pool.splice(i, 1)[0].id);
  }
  return out;
}
