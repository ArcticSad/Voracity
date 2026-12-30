export const FAMILIES = ['swarm', 'carapace', 'venom', 'mind', 'bloom', 'helix'];

/** A lineage expresses a trait once you carry 3 of its evolutions, and a second one at 6. */
export const TRAIT_AT = [3, 6];
export const TRAITS = {
  swarm: [{ name: 'Fecund', desc: 'Hatching takes 10% less time.', mods: { 'hatch.time': 0.9 } }, { name: 'Superorganism', desc: '+24 psyche.', adds: { 'psyche.cap': 24 } }],
  carapace: [{ name: 'Armoured', desc: 'All units have +1 armour.', adds: { 'unit.armor': 1 } }, { name: 'Unbreakable', desc: 'Units and organs have +15% health.', mods: { 'unit.hp': 1.15, 'build.hp': 1.15 } }],
  venom: [{ name: 'Toxic', desc: 'All units deal +8% damage.', mods: { 'unit.dmg': 1.08 } }, { name: 'Lethal', desc: 'All units attack 14% faster.', mods: { 'unit.cd': 0.88 } }],
  mind: [{ name: 'Lucid', desc: '+12 psyche.', adds: { 'psyche.cap': 12 } }, { name: 'Omniscient', desc: 'Refining is 30% faster.', mods: { 'refine.rate': 1.3 } }],
  bloom: [{ name: 'Fertile', desc: 'Extraction is 12% faster.', mods: { 'extract.rate': 1.12 } }, { name: 'Paradise', desc: 'Organs cost 18% less.', mods: { 'build.cost': 0.82 } }],
  helix: [{ name: 'Heterozygous', desc: 'Units have +6% health and damage.', mods: { 'unit.hp': 1.06, 'unit.dmg': 1.06 } }, { name: 'Perfected', desc: 'Tier III bodies have +30% health and damage.', mods: { 'behemoth.hp': 1.3, 'behemoth.dmg': 1.3, 'mindreaver.hp': 1.3, 'mindreaver.dmg': 1.3 } }],
};
/** {family: count} for a list of evolutions. */
export function lineages(ids = []) {
  const n = {};
  for (const id of ids) { const x = BOON_BY_ID[id]; for (const f of x?.cross ?? (x ? [x.family] : [])) n[f] = (n[f] ?? 0) + 1; }
  return n;
}
/** Traits expressed by a set of evolutions: [{family, tier, ...trait}]. */
export function traitsOf(ids = []) {
  const n = lineages(ids), ease = ids.includes('dominant_allele') ? 1 : 0;
  return FAMILIES.flatMap((f) => TRAITS[f].flatMap((t, i) => ((n[f] ?? 0) >= TRAIT_AT[i] - ease ? [{ family: f, tier: i + 1, ...t }] : [])));
}
export const RARITY_WEIGHT = { common: 70, rare: 25, apex: 5, chimera: 22 };

/** Active powers granted by boons. cd in seconds. */
export const POWERS = {
  rage: { name: 'Blood Frenzy', desc: 'Allies in radius 5: +50% speed and attack speed for 8s.', cd: 45, r: 5, dur: 8, speed: 1.5, atkSpeed: 1.5 },
  miasma: { name: 'Miasma', desc: 'Cloud of radius 4 deals 20 damage a second for 6s.', cd: 60, r: 4, dur: 6, dps: 20 },
  quake: { name: 'Sunder', desc: '120 damage and 2s stun in radius 4.', cd: 75, r: 4, dmg: 120, stun: 2 },
  spawnrain: { name: 'Brood Rain', desc: '8 free Skitters fall from the sky.', cd: 90, r: 2.5, count: 8 },
  replicate: { name: 'Replicate', desc: 'Copies up to 6 of your tier I and II bodies in radius 4, if there is psyche for them.', cd: 100, r: 4, count: 6 },
  graft: { name: 'Graft', desc: 'Bodies and organs in radius 5 recover 350 health.', cd: 60, r: 5, heal: 350 },
  stasis: { name: 'Stasis', desc: 'Enemies in radius 5 are held still for 4s.', cd: 70, r: 5, stun: 4 },
  unravel: { name: 'Unravel', desc: 'One rival organ near the target loses 1200 health. Hearts lose a third as much.', cd: 80, r: 3, dmg: 1200 },
};

const b = (id, name, family, rarity, desc, flavor, o = {}) => ({
  id, name, family, rarity, desc, flavor, mods: {}, adds: {}, flags: [], power: null,
  max: rarity === 'common' ? 3 : 1, ...o,
});

/** A chimera belongs to two lineages, and is only offered once both run at least this deep. */
export const CHIMERA_AT = 2;
const x = (id, name, one, two, desc, flavor, o) => b(id, name, one, 'chimera', desc, flavor, { cross: [one, two], ...o });

export const BOONS = [
  // swarm
  b('quick_clutch', 'Quick Clutch', 'swarm', 'common', 'Hatching takes 12% less time.', 'Shells crack before they harden.', { mods: { 'hatch.time': 0.88 } }),
  b('razor_mandibles', 'Razor Mandibles', 'swarm', 'common', 'Skitters deal +25% damage.', 'Each jaw honed on the last meal.', { mods: { 'skitter.dmg': 1.25 } }),
  b('long_legs', 'Stilted Legs', 'swarm', 'common', 'All units move 10% faster.', 'The tide arrives early.', { mods: { 'unit.speed': 1.1 } }),
  b('wide_brood', 'Crowded Mind', 'swarm', 'common', '+12 psyche.', 'Room for one more voice. And another.', { adds: { 'psyche.cap': 12 } }),
  b('carrion_feast', 'Red Tithe', 'swarm', 'common', 'Every kill gives 2 biomass.', 'Nothing is left to the soil.', { flags: ['bloodtithe'], max: 1 }),
  b('gorging', 'Gorging Maws', 'swarm', 'common', 'Units heal 20% of max health on a kill.', 'Eat while you fight.', { flags: ['cannibal'], max: 1 }),
  b('twin_birth', 'Twin Birth', 'swarm', 'rare', '30% chance of a free extra Skitter. Skitters have -10% health.', 'Two thin sisters from one egg.', { flags: ['twinbirth'], mods: { 'skitter.hp': 0.9 } }),
  b('volatile_brood', 'Volatile Brood', 'swarm', 'rare', 'Skitters burst on death for 14 damage. Skitters have -15% health.', 'Their bellies are full of fire.', { flags: ['volatile'], mods: { 'skitter.hp': 0.85 } }),
  b('frenzy_blood', 'Last Frenzy', 'swarm', 'rare', 'Below 40% health, units attack 40% faster.', 'Dying things bite hardest.', { flags: ['frenzy'] }),
  b('war_cry', 'Blood Frenzy', 'swarm', 'rare', 'Power: allies gain +50% speed and attack speed for 8s.', 'One scream, a thousand throats.', { power: 'rage' }),
  b('endless_tide', 'The Endless Tide', 'swarm', 'apex', 'Hatching takes 35% less time, +24 psyche. All units have -15% health.', 'Quantity is its own god.', { mods: { 'hatch.time': 0.65, 'unit.hp': 0.85 }, adds: { 'psyche.cap': 24 }, needs: ['quick_clutch'] }),
  b('brood_rain', 'Brood Rain', 'swarm', 'apex', 'Power: 8 free Skitters fall anywhere you choose. Organs cost 10% more.', 'The sky has a womb.', { power: 'spawnrain', mods: { 'build.cost': 1.1 } }),
  // carapace
  b('thick_hide', 'Thickened Hide', 'carapace', 'common', 'All units have +12% health.', 'Scar over scar.', { mods: { 'unit.hp': 1.12 } }),
  b('dense_organs', 'Calcified Organs', 'carapace', 'common', 'Organs have +25% health.', 'Bone grows where the soft was.', { mods: { 'build.hp': 1.25 } }),
  b('plated_ravager', 'Ridge Plates', 'carapace', 'common', 'Ravagers gain +3 armour.', 'They do not flinch.', { adds: { 'ravager.armor': 3 } }),
  b('barbed_walls', 'Barbed Cuticle', 'carapace', 'common', 'Organs reflect 8 damage to melee attackers.', 'Bite and be bitten.', { flags: ['thorns'], max: 1 }),
  b('knitting_flesh', 'Limb Bud', 'carapace', 'rare', 'Units regrow 2% health a second after 5s without fighting.', 'What was lost is still written down.', { flags: ['regrowth'] }),
  b('split_shell', 'Split Shell', 'carapace', 'rare', 'Dead Ravagers split into 2 Skitters.', 'Crack the husk, meet the children.', { flags: ['splitter'] }),
  b('bastion', 'Bastion Instinct', 'carapace', 'rare', 'Turrets gain +25% damage and +15% range. Units move 8% slower.', 'Why walk to the enemy?', { mods: { 'turret.dmg': 1.25, 'turret.range': 1.15, 'unit.speed': 0.92 } }),
  b('second_heart', 'Second Heart', 'carapace', 'rare', 'The Heart revives once at 40% health.', 'Something else still beats below.', { flags: ['phoenixheart'] }),
  b('sunder', 'Sunder', 'carapace', 'rare', 'Power: 120 damage and a 2s stun in radius 4.', 'The earth takes your side.', { power: 'quake' }),
  b('living_mountain', 'Living Mountain', 'carapace', 'apex', 'All units +2 armour and +20% health, but hatch 25% slower.', 'Patience in plate.', { adds: { 'unit.armor': 2 }, mods: { 'unit.hp': 1.2, 'hatch.time': 1.25 }, needs: ['thick_hide'] }),
  b('titan_line', 'Titan Line', 'carapace', 'apex', 'Behemoths +40% health and damage. Skitters -20% damage.', 'Let the small ones starve.', { mods: { 'behemoth.hp': 1.4, 'behemoth.dmg': 1.4, 'skitter.dmg': 0.8 } }),
  // venom
  b('sharp_quills', 'Honed Quills', 'venom', 'common', 'Quillbacks deal +25% damage.', 'Sharpened against stone.', { mods: { 'quill.dmg': 1.25 } }),
  b('long_throat', 'Long Throat', 'venom', 'common', 'All unit range +10%.', 'Reach before you are reached.', { mods: { 'unit.range': 1.1 } }),
  b('potent_venom', 'Potent Venom', 'venom', 'common', 'All units deal +10% damage.', 'Every mouth drips.', { mods: { 'unit.dmg': 1.1 } }),
  b('turret_glands', 'Swollen Glands', 'venom', 'common', 'Spines and Mortars deal +20% damage.', 'The organs resent visitors.', { mods: { 'turret.dmg': 1.2 } }),
  b('caustic', 'Caustic Saliva', 'venom', 'rare', 'Ranged hits add 4 damage a second for 3s.', 'The wound keeps working.', { flags: ['corrosive'] }),
  b('piercing_quills', 'Piercing Quills', 'venom', 'rare', 'Quills pierce 1 extra body. Quillbacks fire 10% slower.', 'Through the first, into the second.', { flags: ['longspine'], mods: { 'quill.cd': 1.1 }, needs: ['sharp_quills'] }),
  b('leech_sting', 'Leech Sting', 'venom', 'rare', 'Stingers heal for 40% of damage dealt.', 'They drink on the wing.', { flags: ['lifesteal'] }),
  b('miasma', 'Miasma', 'venom', 'rare', 'Power: a cloud dealing 20 damage a second for 6s.', 'Breathe out. Let them breathe in.', { power: 'miasma' }),
  b('mire', 'Grasping Mire', 'venom', 'rare', 'Enemies on your creep are 25% slower.', 'The ground does not let go.', { flags: ['mirecreep'] }),
  b('glass_fangs', 'Glass Fangs', 'venom', 'apex', 'All units +35% damage and -20% health.', 'Kill first. There is no second.', { mods: { 'unit.dmg': 1.35, 'unit.hp': 0.8 } }),
  b('siege_bile', 'Ruinous Bile', 'venom', 'apex', 'Bombards deal +60% damage and reach 20% farther, but fire 20% slower.', 'Whole cities, back to broth.', { mods: { 'bombard.dmg': 1.6, 'bombard.range': 1.2, 'bombard.cd': 1.2 } }),
  // mind
  b('clear_thought', 'Clear Thought', 'mind', 'common', 'Refining is 15% faster.', 'One idea, fewer errors.', { mods: { 'refine.rate': 1.15 } }),
  b('foresight', 'Far Sense', 'mind', 'common', 'All unit range +8% and speed +5%.', 'You know where they will be.', { mods: { 'unit.range': 1.08, 'unit.speed': 1.05 } }),
  b('deep_well', 'Deeper Well', 'mind', 'common', '+16 psyche.', 'The Choir learns to count higher.', { adds: { 'psyche.cap': 16 } }),
  b('patient_healers', 'Patient Weavers', 'mind', 'common', 'All healing +30%.', 'Threads that never tire.', { mods: { 'heal.rate': 1.3 } }),
  b('third_eye', 'Third Eye', 'mind', 'rare', 'Evolutions offer 4 choices. +6 psyche.', 'See one more future.', { flags: ['thirdeye'], adds: { 'psyche.cap': 6 } }),
  b('home_dream', 'Dreaming Ground', 'mind', 'rare', 'Units deal +15% damage on your creep.', 'Here you are never alone.', { flags: ['homecreep'] }),
  b('arc_lineage', 'Arc Lineage', 'mind', 'rare', 'Mindreavers and Weavers +25% range and +20% health.', 'Old nerves, long reach.', { mods: { 'mindreaver.range': 1.25, 'mindreaver.hp': 1.2, 'weaver.range': 1.25, 'weaver.hp': 1.2 } }),
  b('mass_overmind', 'Overmind', 'mind', 'apex', '+40 psyche and units +10% damage. Refining is 20% slower.', 'The thought is too large to hurry.', { adds: { 'psyche.cap': 40 }, mods: { 'unit.dmg': 1.1, 'refine.rate': 0.8 }, needs: ['deep_well'] }),
  b('symbiont_mind', 'Symbiosis', 'mind', 'apex', 'Every 4th craft yields double. Organs have -15% health.', 'Two stomachs, one will.', { flags: ['symbiosis'], mods: { 'build.hp': 0.85 } }),
  // bloom
  b('fat_roots', 'Fat Roots', 'bloom', 'common', 'Extraction is 15% faster.', 'Dig deeper, drink longer.', { mods: { 'extract.rate': 1.15 } }),
  b('fast_veins', 'Eager Veins', 'bloom', 'common', 'Veins move matter 30% faster.', 'The pulse quickens.', { mods: { 'vein.speed': 1.3 } }),
  b('cheap_growth', 'Lean Growth', 'bloom', 'common', 'Organs cost 8% less.', 'Waste nothing.', { mods: { 'build.cost': 0.92 } }),
  b('fast_growth', 'Surging Growth', 'bloom', 'common', 'Organs grow 25% faster.', 'Cells double, and double again.', { mods: { 'build.time': 0.75 } }),
  b('wide_stain', 'Wide Stain', 'bloom', 'common', 'Creep spreads 15% farther.', 'The stain has no edge.', { mods: { 'creep.radius': 1.15 } }),
  b('overgrowth', 'Overgrowth', 'bloom', 'rare', 'Destroyed enemy organs seed your creep.', 'Their ruins are your soil.', { flags: ['overgrowth'] }),
  b('scavengers', 'Scavengers', 'bloom', 'rare', 'Destroyed enemy organs pay you 50% of their cost.', 'Unmake and remake.', { flags: ['scavenger'] }),
  b('deep_maws', 'Ravenous Maws', 'bloom', 'rare', 'Extraction +35%, organs -20% health.', 'The roots eat your walls too.', { mods: { 'extract.rate': 1.35, 'build.hp': 0.8 }, needs: ['fat_roots'] }),
  // signature creatures: each rolls only for its own strain
  b('long_refrain', 'Long Refrain', 'mind', 'rare', 'The Cantor\'s song reaches 7 tiles instead of 5.', 'The verse carries past the hill.', { flags: ['refrain'], strain: 'choir' }),
  b('breaking_note', 'Breaking Note', 'venom', 'rare', 'Cantor shouts deal +60% damage.', 'A pitch that splits shell.', { mods: { 'cantor.dmg': 1.6 }, strain: 'choir' }),
  b('perennial', 'Perennial Gardens', 'bloom', 'rare', 'A Sower\'s trail lasts 90s instead of 40s.', 'What is planted stays.', { flags: ['perennial'], strain: 'bloomkin' }),
  b('deep_taproot', 'Deep Taproot', 'carapace', 'rare', 'Rooted Sowers heal twice as fast. Sowers +25% health.', 'It drinks from far below.', { flags: ['taproot'], mods: { 'sower.hp': 1.25 }, strain: 'bloomkin' }),
  b('unheard', 'Unheard', 'mind', 'rare', 'Hollows are only noticed within 2 tiles.', 'Not a footfall. Not a thought.', { flags: ['unheard'], strain: 'silence' }),
  b('clean_cut', 'Clean Cut', 'venom', 'rare', 'A Hollow\'s strike from hiding deals four times damage, not three.', 'Over before it began.', { flags: ['cleancut'], strain: 'silence' }),
  // ancestral shapes: only offered once Ancestral Memory holds them
  b('death_rattle', 'Death Rattle', 'bloom', 'common', 'When your Heart convulses, its last brood is 50% larger.', 'It is not finished. It is only loud.', { flags: ['rattle'] }),
  b('rigor', 'Rigor', 'carapace', 'rare', 'When your Heart convulses it stays shut 10 seconds longer and mends 15% of its health.', 'The body closes round the part that matters.', { flags: ['rigor'] }),
  b('stillbirth', 'Stillbirth', 'venom', 'rare', 'Bodies born of a rival Heart\'s throes come out with half their health.', 'You were there before the egg was.', { flags: ['stillbirth'] }),
  b('open_book', 'The Open Book', 'helix', 'rare', 'Changelings can hold 16 pages, not 10.', 'There is always room in the margin.', { flags: ['openbook'], strain: 'unwritten' }),
  b('last_testament', 'Last Testament', 'swarm', 'rare', 'A dying Changeling passes on all its pages, not half, and Changelings are 20% faster.', 'It finishes the sentence in another mouth.', { flags: ['testament'], mods: { 'changeling.speed': 1.2 }, strain: 'unwritten' }),
  b('mother_of_teeth', 'Mother of Teeth', 'swarm', 'rare', 'Skitters +50% damage, +30% health and +15% speed. Quillbacks and Ravagers -30% damage.', 'Only the small ones are loved.', { mods: { 'skitter.dmg': 1.5, 'skitter.hp': 1.3, 'skitter.speed': 1.15, 'quill.dmg': 0.7, 'ravager.dmg': 0.7 }, locked: 'ancestors1' }),
  b('iron_court', 'The Iron Court', 'carapace', 'rare', 'Ravagers +45% health, +25% damage, +2 armour. Skitters -25% health.', 'The plated ones are fed first.', { mods: { 'ravager.hp': 1.45, 'ravager.dmg': 1.25, 'skitter.hp': 0.75 }, adds: { 'ravager.armor': 2 }, locked: 'ancestors1' }),
  b('furnace_gut', 'Furnace Gut', 'bloom', 'rare', 'Refining +60% and veins 40% faster. Extraction -15%.', 'Less eaten, more made.', { mods: { 'refine.rate': 1.6, 'vein.speed': 1.4, 'extract.rate': 0.85 }, locked: 'ancestors2' }),
  b('red_communion', 'Red Communion', 'venom', 'rare', 'Every kill heals the killer and pays 2 biomass. All other healing is halved.', 'Why weave what can be bitten?', { flags: ['cannibal', 'bloodtithe'], mods: { 'heal.rate': 0.5 }, locked: 'ancestors2' }),
  b('single_will', 'The Single Will', 'mind', 'apex', 'All units +40% health and +30% damage. -20 psyche.', 'Fewer mouths. Each one a god.', { mods: { 'unit.hp': 1.4, 'unit.dmg': 1.3 }, adds: { 'psyche.cap': -20 }, locked: 'ancestors3' }),
  b('rooted_mind', 'The Rooted Mind', 'carapace', 'apex', 'Turrets +60% damage and +30% range, organs +35% health. Units -20% speed.', 'The mountain does not go hunting.', { mods: { 'turret.dmg': 1.6, 'turret.range': 1.3, 'build.hp': 1.35, 'unit.speed': 0.8 }, locked: 'ancestors3' }),
  b('world_womb', 'World Womb', 'bloom', 'apex', 'Extraction and refining +30%. Units have -10% damage.', 'The planet itself feeds you.', { mods: { 'extract.rate': 1.3, 'refine.rate': 1.3, 'unit.dmg': 0.9 } }),
  b('long_needle', 'The Long Needle', 'carapace', 'rare', 'Stitchers gather from 10 tiles, and need 6 lesser bodies, not 8.', 'It can thread you from across a valley.', { flags: ['needle'], strain: 'grafted' }),
  b('spare_parts', 'Spare Parts', 'swarm', 'rare', 'With every Ravager a Stitcher sews, 2 Skitters crawl out of what was left.', 'Waste is a kind of hunger.', { flags: ['spareparts'], strain: 'grafted' }),
  // ---- second generation: replication, repair and splicing ----
  b('replication_fork', 'Replication Fork', 'swarm', 'common', 'Skitters and Quillbacks hatch 18% faster.', 'The strand opens, and there are two.', { mods: { 'hatch.t1': 0.82 } }),
  b('pack_gene', 'Pack Gene', 'swarm', 'common', 'Skitters gain +12% health and speed.', 'Inherited from something that hunted in circles.', { mods: { 'skitter.hp': 1.12, 'skitter.speed': 1.12 } }),
  b('volley_reflex', 'Volley Reflex', 'swarm', 'common', 'Quillbacks fire 12% faster and have +12% health.', 'They loose together without being told.', { mods: { 'quill.cd': 0.88, 'quill.hp': 1.12 } }),
  b('brute_litter', 'Brute Litter', 'swarm', 'common', 'Ravagers hatch 22% faster.', 'Two in the egg, and neither gives way.', { mods: { 'hatch.ravager': 0.78 } }),
  b('natural_selection', 'Natural Selection', 'swarm', 'rare', 'Each kill gives a body +4% damage, up to +40%.', 'Whatever is left standing was right.', { flags: ['selection'] }),
  b('replicate', 'Replicate', 'swarm', 'rare', 'Power: copies up to 6 of your lesser bodies where they stand.', 'The original is not consulted.', { power: 'replicate' }),
  b('mitosis', 'Mitosis', 'swarm', 'apex', 'A Skitter that lives 45s divides in two, while there is psyche to spare.', 'No egg. No father. No end.', { flags: ['mitosis'], locked: 'ancestors4' }),
  b('heat_shock', 'Heat-Shock Protein', 'carapace', 'common', 'All units gain +1 armour.', 'Folded once, never unfolded.', { adds: { 'unit.armor': 1 }, max: 2 }),
  b('keratin_code', 'Keratin Code', 'carapace', 'common', 'Spines, Mortars and Carapace walls have +45% health.', 'Horn, nail, shell: one word, three accents.', { mods: { 'spine.organhp': 1.45, 'mortar.organhp': 1.45, 'carapace.organhp': 1.45 } }),
  b('heartwood', 'Heartwood', 'carapace', 'common', 'Your Heart has +25% health and mends twice as fast.', 'Ring inside ring inside ring.', { mods: { 'heart.organhp': 1.25, 'heart.regen': 2 }, max: 2 }),
  b('hardened_line', 'Hardened Line', 'carapace', 'rare', 'Tier II bodies have +22% health.', 'The soft ones were not copied.', { mods: { 'ravager.hp': 1.22, 'bombard.hp': 1.22, 'stinger.hp': 1.22, 'weaver.hp': 1.22, 'cantor.hp': 1.22, 'sower.hp': 1.22, 'hollow.hp': 1.22 } }),
  b('last_telomere', 'Last Telomere', 'carapace', 'rare', 'Tier II and III bodies survive their first killing blow with 20% health.', 'A little length left at the end of the thread.', { flags: ['telomere'] }),
  b('graft', 'Graft', 'carapace', 'rare', 'Power: bodies and organs in radius 5 recover 350 health.', 'It takes. It always takes.', { power: 'graft' }),
  b('gigantism', 'Gigantism', 'carapace', 'apex', 'Behemoths and Mindreavers have +45% health and hatch 25% faster.', 'The signal to stop growing was removed.', { mods: { 'behemoth.hp': 1.45, 'mindreaver.hp': 1.45, 'hatch.t3': 0.75 } }),
  b('hemotoxin', 'Hemotoxin', 'venom', 'common', 'Ravagers and Stingers deal +16% damage.', 'It turns their colour against them.', { mods: { 'ravager.dmg': 1.16, 'stinger.dmg': 1.16 } }),
  b('bile_sacs', 'Doubled Sacs', 'venom', 'common', 'Bombards deal +20% damage and have +15% health.', 'A duplication error, kept.', { mods: { 'bombard.dmg': 1.2, 'bombard.hp': 1.15 } }),
  b('fast_twitch', 'Fast-Twitch Fibre', 'venom', 'common', 'All units attack 8% faster.', 'Strike, then decide.', { mods: { 'unit.cd': 0.92 } }),
  b('contagion', 'Contagion', 'venom', 'rare', 'Bodies you kill burst for 16 damage around them.', 'The message finds a new reader.', { flags: ['contagion'] }),
  b('codebreaker', 'Codebreaker', 'venom', 'rare', 'Tier I and II bodies get 60% more damage through a Heart\'s coat.', 'Every lock is a sentence.', { flags: ['codebreaker'] }),
  b('unravel', 'Unravel', 'venom', 'rare', 'Power: one rival organ loses 1200 health.', 'Pull here.', { power: 'unravel' }),
  b('crossfire', 'Crossfire Gene', 'venom', 'rare', 'Quillbacks and turrets reach 14% farther.', 'Expressed only in the throat.', { mods: { 'quill.range': 1.14, 'turret.range': 1.14 } }),
  b('signal_cascade', 'Signal Cascade', 'mind', 'common', 'Cortexes make neurogel 30% faster.', 'One molecule knocks. A thousand answer.', { mods: { 'refine.cortex': 1.3 } }),
  b('wing_memory', 'Wing Memory', 'mind', 'common', 'Stingers move 15% faster and have +15% health.', 'The body forgot. The code did not.', { mods: { 'stinger.speed': 1.15, 'stinger.hp': 1.15 } }),
  b('reading_frame', 'Open Reading Frame', 'mind', 'rare', 'Hungers ask 20% less of you.', 'Start here. Stop there. Everything between is yours.', { flags: ['quickstudy'] }),
  b('stasis', 'Stasis', 'mind', 'rare', 'Power: enemies in radius 5 are held still for 4s.', 'Mid-breath, mid-bite.', { power: 'stasis' }),
  b('apex_script', 'Apex Script', 'mind', 'rare', 'Behemoths and Mindreavers hatch 30% faster.', 'The last chapter, read first.', { mods: { 'hatch.t3': 0.7 } }),
  b('overclocked', 'Unregulated Enzymes', 'mind', 'rare', 'Refining +30%, organs -10% health.', 'Nothing tells them to stop.', { mods: { 'refine.rate': 1.3, 'build.hp': 0.9 } }),
  b('horizontal_transfer', 'Horizontal Transfer', 'mind', 'apex', 'For every 12 rival organs you destroy, take one of the rival\'s evolutions.', 'Why descend when you can borrow?', { flags: ['transfer'], locked: 'ancestors5' }),
  b('crop_gene', 'Second Crop', 'bloom', 'common', 'Gizzards press chitin 30% faster.', 'Grind, swallow, grind.', { mods: { 'refine.gizzard': 1.3 } }),
  b('ferment', 'Cold Ferment', 'bloom', 'common', 'Bile Vats work 35% faster.', 'It hums in the dark.', { mods: { 'refine.bilevat': 1.35 } }),
  b('mycelial_web', 'Mycelial Web', 'bloom', 'common', 'Creep spreads 8% farther and veins run 15% faster.', 'Older than roots.', { mods: { 'creep.radius': 1.08, 'vein.speed': 1.15 } }),
  b('nitrogen_fixers', 'Nitrogen Fixers', 'bloom', 'common', 'Biomass is extracted 20% faster.', 'They eat the air and leave you meat.', { mods: { 'extract.biomass': 1.2 } }),
  b('marrow_miners', 'Marrow Miners', 'bloom', 'common', 'Calcite is extracted 25% faster.', 'Small mouths for small cracks.', { mods: { 'extract.calcite': 1.25 } }),
  b('green_heart', 'Green Heart', 'bloom', 'rare', 'Your Heart makes 3 more biomass a second.', 'It learned to eat the sun.', { adds: { 'heart.income': 3 } }),
  b('coiled_spring', 'Coiled Spring', 'bloom', 'rare', 'Helix Wombs spin Apex Strand 50% faster.', 'Wound tight, let go.', { mods: { 'refine.helix': 1.5 } }),
  b('living_soil', 'Living Soil', 'bloom', 'apex', 'Your bodies recover 1.5% health a second on your creep, even while fighting.', 'The ground has your blood type.', { flags: ['livingsoil'] }),
  // helix: the code itself
  b('base_pairs', 'Base Pairs', 'helix', 'common', 'All units have +6% health and damage.', 'Two letters that only trust each other.', { mods: { 'unit.hp': 1.06, 'unit.dmg': 1.06 } }),
  b('polymerase', 'Polymerase', 'helix', 'common', 'Hatching, refining and extraction are 6% faster.', 'It reads and writes in the same motion.', { mods: { 'hatch.time': 0.94, 'refine.rate': 1.06, 'extract.rate': 1.06 } }),
  b('silent_mutation', 'Silent Mutation', 'helix', 'common', '+8 psyche and units move 5% faster.', 'Nobody noticed. That was the point.', { adds: { 'psyche.cap': 8 }, mods: { 'unit.speed': 1.05 } }),
  b('point_mutation', 'Point Mutation', 'helix', 'common', 'All units deal +14% damage and have -5% health.', 'One letter wrong, and suddenly teeth.', { mods: { 'unit.dmg': 1.14, 'unit.hp': 0.95 } }),
  b('splice_variant', 'Splice Variant', 'helix', 'common', 'War Den creatures hatch 14% faster.', 'Same gene, cut differently.', { mods: { 'hatch.t2': 0.86 } }),
  b('perfect_copy', 'Perfect Copy', 'helix', 'rare', 'Tier I and II hatchings have a 12% chance to produce a free twin.', 'Not one error in three billion letters.', { flags: ['perfectcopy'] }),
  b('junk_dna', 'Junk DNA', 'helix', 'rare', 'Units have +1.5% health for every evolution you carry.', 'It was never junk.', { flags: ['junkdna'] }),
  b('polyploidy', 'Polyploidy', 'helix', 'rare', 'Your common evolutions are 30% stronger.', 'Why keep one copy when there is room for four?', { flags: ['polyploid'] }),
  b('dominant_allele', 'Dominant Allele', 'helix', 'rare', 'Lineage traits need one evolution fewer.', 'It does not ask the other half.', {}),
  b('gene_drive', 'Gene Drive', 'helix', 'rare', 'Tier II bodies gain +10% health, damage and speed.', 'Inheritance, with a thumb on the scale.', { mods: Object.fromEntries(['ravager', 'bombard', 'stinger', 'weaver', 'cantor', 'sower', 'hollow'].flatMap((k) => ['hp', 'dmg', 'speed'].filter((x) => k !== 'weaver' || x !== 'dmg').map((x) => [`${k}.${x}`, 1.1]))) }),
  b('recombination', 'Recombination', 'helix', 'rare', 'Rare and apex evolutions are offered twice as often.', 'Shuffle. Cut. Deal.', { flags: ['recombine'] }),
  b('genesis', 'Genesis Event', 'helix', 'apex', 'When a tier III body hatches, every body you have heals fully and frenzies for 12s.', 'They felt it arrive.', { flags: ['genesis'] }),
  b('atavism', 'Atavism', 'helix', 'apex', 'Tier III bodies fall apart into 3 Ravagers when they die.', 'Scratch the god and find the beast.', { flags: ['atavism'], locked: 'ancestors4' }),
  b('founder_effect', 'Founder Effect', 'helix', 'apex', 'Units have +5% health and damage for every different lineage you carry.', 'A whole world, from a boatload.', { flags: ['founder'], locked: 'ancestors5' }),
  b('swallowed_guest', 'The Swallowed Guest', 'bloom', 'apex', 'Refining +30%, and all units deal +2% damage for every plasmid you carry.', 'It was food once. Now it pays rent.', { flags: ['menagerie'], mods: { 'refine.rate': 1.3 }, locked: 'ancestors6' }),
  b('speciation', 'Speciation', 'helix', 'apex', 'War Den creatures have +25% health and damage and hatch 15% faster. Skitters and Quillbacks deal 15% less.', 'A valley apart, and already strangers.', { mods: { ...Object.fromEntries(['ravager.hp', 'ravager.dmg', 'bombard.hp', 'bombard.dmg', 'stinger.hp', 'stinger.dmg', 'weaver.hp'].map((k) => [k, 1.25])), 'hatch.t2': 0.85, 'skitter.dmg': 0.85, 'quill.dmg': 0.85 }, locked: 'ancestors6' }),
  // chimeras: one for every pair of lineages
  x('chitin_tide', 'Chitin Tide', 'swarm', 'carapace', 'Skitters have +70% health and +2 armour.', 'The flood grew a shell and kept coming.', { mods: { 'skitter.hp': 1.7 }, adds: { 'skitter.armor': 2 } }),
  x('toxic_litter', 'Toxic Litter', 'swarm', 'venom', 'Skitters burst on death for 14 damage, and whatever your bodies kill bursts for 16.', 'Nobody wins that room.', { flags: ['volatile', 'contagion'] }),
  x('telepathy', 'One Thousand Ears', 'swarm', 'mind', '+30 psyche, and hatching takes 15% less time.', 'They heard the order before it was given.', { adds: { 'psyche.cap': 30 }, mods: { 'hatch.time': 0.85 } }),
  x('budding', 'Budding', 'swarm', 'bloom', 'Every organ you finish growing, veins aside, drops 2 free Skitters.', 'The wall is also a womb.', { flags: ['budding'] }),
  x('runaway', 'Runaway Selection', 'swarm', 'helix', 'Each kill gives a body +4% damage, up to +40%, and hatchings have a 12% chance of a free twin.', 'Too much of a good thing, copied.', { flags: ['selection', 'perfectcopy'] }),
  x('acid_plate', 'Acid Blood', 'carapace', 'venom', 'Anything that bites one of your bodies takes 7 damage.', 'Go on. Have a taste.', { flags: ['acidblood'] }),
  x('thinking_stone', 'Thinking Stone', 'carapace', 'mind', 'Turrets have +40% damage and +15% range. +10 psyche.', 'It has been watching the pass for some time.', { mods: { 'turret.dmg': 1.4, 'turret.range': 1.15 }, adds: { 'psyche.cap': 10 } }),
  x('coral_reef', 'Coral Reef', 'carapace', 'bloom', 'Your organs, all but the Heart, regrow 1.2% health a second.', 'Broken ground is only new ground.', { flags: ['reef'] }),
  x('living_fossil', 'Living Fossil', 'carapace', 'helix', 'Tier II and III bodies survive their first killing blow, and units have +1.5% health for every evolution you carry.', 'It worked the first time.', { flags: ['telomere', 'junkdna'] }),
  x('neurotoxin', 'Neurotoxin', 'venom', 'mind', 'Every hit from your bodies and turrets slows its victim by 40% for 1.5s.', 'The legs forget first.', { flags: ['numbing'] }),
  x('rotting_field', 'Rotting Field', 'venom', 'bloom', 'Rival bodies that walk your creep are 25% slower and lose 3 health a second.', 'The garden is not for walking in.', { flags: ['mirecreep', 'venomground'] }),
  x('mutagen', 'Mutagen', 'venom', 'helix', 'All units deal +14% damage and attack 11% faster.', 'Change, by the mouthful.', { mods: { 'unit.dmg': 1.14, 'unit.cd': 0.9 } }),
  x('root_mind', 'The Wood Wide Web', 'mind', 'bloom', 'Refining +25%, extraction +18%, and veins run 25% faster.', 'Every root is also a nerve.', { mods: { 'refine.rate': 1.25, 'extract.rate': 1.18, 'vein.speed': 1.25 } }),
  x('open_genome', 'The Open Genome', 'mind', 'helix', 'Every evolution you take in battle also gives 25 neurogel and 5 Apex Strand, and heals your bodies by a quarter.', 'Read aloud, it does something.', { flags: ['insight'] }),
  x('tree_of_life', 'Tree of Life', 'bloom', 'helix', 'Helix Wombs work 50% faster, tier III hatches 25% faster, and your Heart makes 3 more biomass a second.', 'Every branch is still attached.', { mods: { 'refine.helix': 1.5, 'hatch.t3': 0.75 }, adds: { 'heart.income': 3 } }),
  // ---- third generation: how a brood stands, grieves and belongs ----
  b('grief_reflex', 'Grief Reflex', 'swarm', 'rare', 'When a body dies, your bodies within 4 tiles attack 25% faster for 3s.', 'It has no word for mourning. It has this.', { flags: ['avenge'] }),
  b('long_stride', 'Long Stride', 'swarm', 'common', 'All units move 7% faster.', 'The ground was closer than they thought.', { mods: { 'unit.speed': 1.07 }, max: 2 }),
  b('standing_stone', 'Standing Stone', 'carapace', 'rare', 'Bodies that have stood still for 2s take 25% less damage.', 'Moss first. Then the certainty.', { flags: ['stonestill'] }),
  b('slow_gestation', 'Slow Gestation', 'carapace', 'rare', 'All units have +20% health and +8% damage, and take 18% longer to hatch.', 'It is not late. It is being finished.', { mods: { 'unit.hp': 1.2, 'unit.dmg': 1.08, 'hatch.time': 1.18 } }),
  b('coup_de_grace', 'Mercy Gene', 'venom', 'rare', 'Your bodies deal +45% damage to bodies below 35% health.', 'Something in the wound calls the teeth back.', { flags: ['mercy'] }),
  b('glass_teeth', 'Glass Teeth', 'venom', 'rare', 'All units deal +28% damage and have 15% less health.', 'They break off in whatever they are in.', { mods: { 'unit.dmg': 1.28, 'unit.hp': 0.85 } }),
  b('lodestone', 'Lodestone', 'mind', 'rare', 'Omens answer you 60% faster, and each one claimed is worth +5 psyche until the battle ends.', 'Everything that falls here has always been falling toward you.', { flags: ['lodestone'] }),
  b('ossuary', 'Ossuary', 'bloom', 'common', 'Each of your dead leaves 4 calcite behind.', 'Nothing is lost. It is only put away.', { flags: ['ossuary'] }),
  b('native_flora', 'Native Flora', 'bloom', 'rare', 'The land no longer harms, moves or slows you. Extraction +10%.', 'You were not forgiven. You were recognised.', { flags: ['native'], mods: { 'extract.rate': 1.1 } }),
  b('full_expression', 'Full Expression', 'helix', 'rare', 'Units have +4% health and damage for every trait your lineages express.', 'Every gene in the house with its lamp lit.', { flags: ['expressed'] }),
  // ---- fourth generation: what a genome learns while it is still in use ----
  b('immune_memory', 'Immune Memory', 'carapace', 'rare', 'Every rival body you kill teaches yours: 1% less damage from its kind, up to 30%.', 'It has met you before. It kept notes.', { flags: ['immune'] }),
  b('bottleneck', 'The Bottleneck', 'helix', 'rare', 'While you have fewer than 14 bodies, they deal 30% more damage and take 25% less.', 'Almost none of you made it. Look at the ones who did.', { flags: ['bottleneck'] }),
  b('genetic_drift', 'Genetic Drift', 'helix', 'rare', 'Every 2 minutes all units gain 4% health, damage or speed, whichever chance prefers.', 'Nobody chose this. It is working.', { flags: ['drift'] }),
  b('tissue_samples', 'Tissue Samples', 'mind', 'rare', 'Every 20 kills yield 8 neurogel and 2 Apex Strand.', 'Label it. Date it. Taste it.', { flags: ['samples'] }),
  b('scar_tissue', 'Written in Scar', 'venom', 'rare', 'A body once cut below half its health deals 20% more damage for the rest of its life.', 'The wound closes over the lesson.', { flags: ['scarred'] }),
  b('firstborn', 'Firstborn', 'swarm', 'rare', 'The first body of each kind you hatch in a battle has 80% more health and damage.', 'It ate the others. There were no others. It ate the idea of them.', { flags: ['firstborn'] }),
  b('loose_letters', 'Loose Letters', 'bloom', 'common', 'Every 8 kills shake loose a Codon to carry out of the battle, up to 30.', 'Everybody spills a little, at the end.', { flags: ['letters'] }),
  b('directed_evolution', 'Directed Evolution', 'mind', 'apex', 'Every 6 minutes of battle, choose an evolution.', 'It had been chance until now. It had been getting tired of chance.', { flags: ['directed'] }),
];

export const BOON_BY_ID = Object.fromEntries(BOONS.map((x) => [x.id, x]));

/** n distinct offer ids. `team` needs {boons:[id]}; optional unlocked:[memory ids] and banished:[boon ids]. */
export function rollBoons(rng, team, n = 3, filter = null) {
  const owned = {};
  const families = new Set();
  for (const id of team?.boons ?? []) {
    owned[id] = (owned[id] ?? 0) + 1;
    if (BOON_BY_ID[id]) families.add(BOON_BY_ID[id].family);
  }
  const deep = lineages(team?.boons);
  const pool = BOONS.filter((x) =>
    (!x.cross || team?.mixed || x.cross.every((f) => (deep[f] ?? 0) >= (team?.unlocked?.includes('mingled') ? 1 : CHIMERA_AT))) &&
    (!x.locked || team?.unlocked?.includes(x.locked)) && !team?.banished?.includes(x.id) && (!x.strain || x.strain === team?.strain) &&
    (owned[x.id] ?? 0) < x.max && (!x.needs || x.needs.every((q) => owned[q])) && (!filter || filter(x)));
  const count = {};
  for (const x of pool) count[x.rarity] = (count[x.rarity] ?? 0) + 1;
  // rarity share is 70/25/5 (and 22 for a chimera, where one is possible) regardless of how many boons each rarity holds
  const keen = (x) => (owned.recombination && x.rarity !== 'common' ? 2 : 1);
  const weights = pool.map((x) => (RARITY_WEIGHT[x.rarity] * keen(x) / count[x.rarity]) * (families.has(x.family) ? 1.5 : 1));
  const out = [];
  while (out.length < n && pool.length) {
    let total = 0;
    for (const w of weights) total += w;
    let r = rng() * total, i = 0;
    while (i < pool.length - 1 && r >= weights[i]) r -= weights[i++];
    out.push(pool[i].id);
    pool.splice(i, 1);
    weights.splice(i, 1);
  }
  return out;
}
