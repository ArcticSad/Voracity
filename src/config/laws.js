// Laws of the ground: a rule some regions have, that binds both broods alike. Known before you descend.
//   mods/adds/flags  apply to both       start  given to both       omens  the pace of Omens (and `race`: claim this many to win)
//   restless  how many times as often the ground's own hazard comes
const law = (id, name, desc, o = {}) => ({ id, name, desc, mods: {}, adds: {}, flags: [], start: {}, ...o });

export const LAWS = [
  law('oracle', 'The Listening Ground', 'Omens come early and often. The first brood to claim 4 wins: the other Heart stops.', { omens: { race: 4, first: 150, gap: 45, gapJitter: 25, max: 99 } }),
  law('fat', 'Fat Ground', 'Both broods start with 300 more biomass and 150 more calcite, and hatch 15% faster.', { mods: { 'hatch.time': 0.85 }, start: { biomass: 300, calcite: 150 } }),
  law('giants', 'Ground of Giants', 'Behemoths and Mindreavers hatch 35% faster and have 15% more health.', { mods: { 'hatch.t3': 0.65, 'behemoth.hp': 1.15, 'mindreaver.hp': 1.15 } }),
  law('brittle', 'Brittle Ground', 'Every organ has 25% less health. So has every Heart.', { mods: { 'build.hp': 0.75 } }),
  law('crowded', 'Room for Many', 'Both broods have 30 more psyche.', { adds: { 'psyche.cap': 30 } }),
  law('thin_air', 'Thin Air', 'All bodies move 15% faster. Turrets reach 15% less far.', { mods: { 'unit.speed': 1.15, 'turret.range': 0.85 } }),
  law('blood_price', 'The Blood Price', 'Every kill pays its brood 2 biomass.', { flags: ['bloodtithe'] }),
  law('restless', 'Restless Ground', 'The hazard of this place comes twice as often.', { restless: 2 }),
  law('stone', 'Stone Ground', 'All bodies have 2 more armour.', { adds: { 'unit.armor': 2 } }),
  law('gentle', 'Kind Ground', 'Bodies regrow 2% health a second after 5 seconds without fighting.', { flags: ['regrowth'] }),
  law('sharp', 'Sharp Ground', 'All bodies deal 25% more damage and have 10% less health.', { mods: { 'unit.dmg': 1.25, 'unit.hp': 0.9 } }),
  law('homeland', 'Every Hill a Home', 'Creep reaches 30% farther, and bodies deal 15% more damage standing on their own.', { mods: { 'creep.radius': 1.3 }, flags: ['homecreep'] }),
  law('hot_ash', 'A Short Fuse', 'Skitters of both broods burst when they die.', { flags: ['volatile'] }),
  law('early', 'An Early Spring', 'Refining is 35% faster, and Tier II bodies hatch 20% faster.', { mods: { 'refine.rate': 1.35, 'hatch.t2': 0.8 } }),
];
export const LAW_BY_ID = Object.fromEntries(LAWS.map((l) => [l.id, l]));
