export const FAMILIES = ['swarm', 'carapace', 'venom', 'mind', 'bloom'];
export const RARITY_WEIGHT = { common: 70, rare: 25, apex: 5 };

/** Active powers granted by boons. cd in seconds. */
export const POWERS = {
  rage: { name: 'Blood Frenzy', desc: 'Allies in radius 5: +50% speed and attack speed for 8s.', cd: 45, r: 5, dur: 8, speed: 1.5, atkSpeed: 1.5 },
  miasma: { name: 'Miasma', desc: 'Cloud of radius 4 deals 20 damage a second for 6s.', cd: 60, r: 4, dur: 6, dps: 20 },
  quake: { name: 'Sunder', desc: '120 damage and 2s stun in radius 4.', cd: 75, r: 4, dmg: 120, stun: 2 },
  spawnrain: { name: 'Brood Rain', desc: '8 free Skitters fall from the sky.', cd: 90, r: 2.5, count: 8 },
};

const b = (id, name, family, rarity, desc, flavor, o = {}) => ({
  id, name, family, rarity, desc, flavor, mods: {}, adds: {}, flags: [], power: null,
  max: rarity === 'common' ? 3 : 1, ...o,
});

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
  b('barbed_walls', 'Barbed Flesh', 'carapace', 'common', 'Organs reflect 8 damage to melee attackers.', 'Bite and be bitten.', { flags: ['thorns'], max: 1 }),
  b('knitting_flesh', 'Knitting Flesh', 'carapace', 'rare', 'Units regrow 2% health a second after 5s without fighting.', 'Rest is repair.', { flags: ['regrowth'] }),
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
  b('siege_bile', 'Ruinous Bile', 'venom', 'apex', 'Bombards deal +60% damage and reach 20% farther, but fire 20% slower.', 'Cities of flesh, melted.', { mods: { 'bombard.dmg': 1.6, 'bombard.range': 1.2, 'bombard.cd': 1.2 } }),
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
  b('fast_growth', 'Surging Growth', 'bloom', 'common', 'Organs grow 25% faster.', 'Flesh like rising bread.', { mods: { 'build.time': 0.75 } }),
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
  b('mother_of_teeth', 'Mother of Teeth', 'swarm', 'rare', 'Skitters +50% damage, +30% health and +15% speed. Quillbacks and Ravagers -30% damage.', 'Only the small ones are loved.', { mods: { 'skitter.dmg': 1.5, 'skitter.hp': 1.3, 'skitter.speed': 1.15, 'quill.dmg': 0.7, 'ravager.dmg': 0.7 }, locked: 'ancestors1' }),
  b('iron_court', 'The Iron Court', 'carapace', 'rare', 'Ravagers +45% health, +25% damage, +2 armour. Skitters -25% health.', 'The plated ones are fed first.', { mods: { 'ravager.hp': 1.45, 'ravager.dmg': 1.25, 'skitter.hp': 0.75 }, adds: { 'ravager.armor': 2 }, locked: 'ancestors1' }),
  b('furnace_gut', 'Furnace Gut', 'bloom', 'rare', 'Refining +60% and veins 40% faster. Extraction -15%.', 'Less eaten, more made.', { mods: { 'refine.rate': 1.6, 'vein.speed': 1.4, 'extract.rate': 0.85 }, locked: 'ancestors2' }),
  b('red_communion', 'Red Communion', 'venom', 'rare', 'Every kill heals the killer and pays 2 biomass. All other healing is halved.', 'Why weave what can be bitten?', { flags: ['cannibal', 'bloodtithe'], mods: { 'heal.rate': 0.5 }, locked: 'ancestors2' }),
  b('single_will', 'The Single Will', 'mind', 'apex', 'All units +40% health and +30% damage. -20 psyche.', 'Fewer mouths. Each one a god.', { mods: { 'unit.hp': 1.4, 'unit.dmg': 1.3 }, adds: { 'psyche.cap': -20 }, locked: 'ancestors3' }),
  b('rooted_mind', 'The Rooted Mind', 'carapace', 'apex', 'Turrets +60% damage and +30% range, organs +35% health. Units -20% speed.', 'The mountain does not go hunting.', { mods: { 'turret.dmg': 1.6, 'turret.range': 1.3, 'build.hp': 1.35, 'unit.speed': 0.8 }, locked: 'ancestors3' }),
  b('world_womb', 'World Womb', 'bloom', 'apex', 'Extraction and refining +30%. Units have -10% damage.', 'The planet itself feeds you.', { mods: { 'extract.rate': 1.3, 'refine.rate': 1.3, 'unit.dmg': 0.9 } }),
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
  const pool = BOONS.filter((x) =>
    (!x.locked || team?.unlocked?.includes(x.locked)) && !team?.banished?.includes(x.id) && (!x.strain || x.strain === team?.strain) &&
    (owned[x.id] ?? 0) < x.max && (!x.needs || x.needs.every((q) => owned[q])) && (!filter || filter(x)));
  const count = {};
  for (const x of pool) count[x.rarity] = (count[x.rarity] ?? 0) + 1;
  // rarity share is 70/25/5 regardless of how many boons each rarity holds
  const weights = pool.map((x) => (RARITY_WEIGHT[x.rarity] / count[x.rarity]) * (families.has(x.family) ? 1.5 : 1));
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
