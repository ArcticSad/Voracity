// Elite region affixes. mods/adds/flags join the rival's modifiers; organs/units/start are placed at battle start.
const a = (id, name, desc, o = {}) => ({ id, name, desc, mods: {}, adds: {}, flags: [], organs: {}, units: {}, start: {}, ...o });

export const AFFIXES = [
  a('armoured', 'Armoured Brood', 'Rival bodies have +2 armour but move 5% slower.', { adds: { 'unit.armor': 2 }, mods: { 'unit.speed': 0.95 } }),
  a('early_hunger', 'Early Hunger', 'The rival begins with an army already hatched.', { units: { skitter: 8, quill: 3 } }),
  a('twin_polyps', 'Twin Polyps', 'Two polyps already spread the rival creep toward you.', { organs: { polyp: 2 } }),
  a('relentless', 'Relentless Waves', 'Rival hatching takes 25% less time, with +20 psyche.', { mods: { 'hatch.time': 0.75 }, adds: { 'psyche.cap': 20 } }),
  a('venom_ground', 'Venomous Ground', 'Your bodies bleed 3 health a second on rival creep.', { flags: ['venomground'] }),
  a('deep_roots', 'Deep Roots', 'Rival organs have +30% health.', { mods: { 'build.hp': 1.3 } }),
  a('bristling', 'Bristling Nest', 'The rival Heart is ringed by three grown spine clusters.', { organs: { spine: 3 } }),
  a('gorged', 'Gorged Stores', 'The rival starts rich and extracts 20% faster.', { mods: { 'extract.rate': 1.2 }, start: { biomass: 300, calcite: 150, chitin: 60 } }),
  a('unclosing', 'Unclosing Wounds', 'Rival bodies regrow after 5 seconds out of combat.', { flags: ['regrowth'] }),
  a('long_barbs', 'Long Barbs', 'Rival quills and turrets reach farther.', { mods: { 'quill.range': 1.18, 'turret.range': 1.2 } }),
  a('split_shells', 'Split Shells', 'Rival Ravagers break into 2 Skitters when they die.', { flags: ['splitter'] }),
  a('bursting', 'Bursting Brood', 'Rival Skitters burst on death for 14 damage.', { flags: ['volatile'] }),
  a('acid_blood', 'Acid Blood', 'Your bodies take 7 damage each time they bite a rival body.', { flags: ['acidblood'] }),
  a('knitting_walls', 'Knitting Walls', 'Rival organs, all but the Heart, regrow 1.2% health a second.', { flags: ['reef'] }),
  a('carriers', 'Carriers', 'Bodies the rival kills burst for 16 damage around them.', { flags: ['contagion'] }),
  a('numbing', 'Numbing Venom', 'Rival hits slow your bodies by 40% for 1.5 seconds.', { flags: ['numbing'] }),
  a('teeming_heart', 'Teeming Heart', 'Each last brood of the rival Heart is 50% larger.', { flags: ['rattle'] }),
  a('old_guard', 'The Old Guard', 'Four grown Ravagers already stand beside the rival Heart.', { units: { ravager: 4 } }),
];
export const AFFIX_BY_ID = Object.fromEntries(AFFIXES.map((x) => [x.id, x]));
export const VENOM_GROUND_DPS = 3;
