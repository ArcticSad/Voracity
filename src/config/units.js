// cost is {resId: n}. Speed in tiles/s, ranges in tiles.
const u = (o) => ({
  armor: 0, psyche: 0, sight: 8, cost: {}, time: 0, fly: false, aoe: 0, minRange: 0,
  proj: null, vsBuilding: 1, hitsAir: false, heal: 0, tier: 1, ...o,
});

export const UNITS = {
  skitter: u({ name: 'Skitter', desc: 'Cheap fast biter. Strength in number.', hp: 45, dmg: 7, range: 0.6, cd: 0.7, speed: 3.7, radius: 0.28, psyche: 1, sight: 7, cost: { biomass: 8 }, time: 3.5 }),
  quill: u({ name: 'Quillback', desc: 'Throws barbs at ground and air.', hp: 55, dmg: 11, range: 5.5, cd: 1.3, speed: 2.8, radius: 0.33, psyche: 1, sight: 8, cost: { biomass: 7, calcite: 4 }, time: 5, proj: 'quill', hitsAir: true }),
  ravager: u({ name: 'Ravager', desc: 'Plated brute that soaks and rends.', hp: 320, dmg: 24, range: 0.9, cd: 1.2, speed: 2.5, armor: 3, radius: 0.55, psyche: 3, sight: 7, cost: { biomass: 14, chitin: 9 }, time: 11, tier: 2 }),
  bombard: u({ name: 'Bombard', desc: 'Long-range bile siege. Ruinous to organs.', hp: 140, dmg: 45, range: 10, cd: 3.5, speed: 1.8, radius: 0.55, psyche: 3, sight: 10, cost: { chitin: 6, acid: 8 }, time: 15, aoe: 1.6, minRange: 3, vsBuilding: 1.75, proj: 'bile', tier: 2 }),
  stinger: u({ name: 'Stinger', desc: 'Winged harrier that stings from above.', hp: 90, dmg: 9, range: 3, cd: 0.8, speed: 4.6, radius: 0.4, psyche: 2, sight: 9, cost: { biomass: 8, neurogel: 5 }, time: 9, fly: true, proj: 'sting', hitsAir: true, tier: 2 }),
  weaver: u({ name: 'Weaver', desc: 'Knits wounded kin back together.', hp: 110, dmg: 0, range: 4.5, cd: 1, speed: 2.8, radius: 0.4, psyche: 2, sight: 8, cost: { neurogel: 7 }, time: 11, heal: 10, tier: 2 }),
  behemoth: u({ name: 'Behemoth', desc: 'A walking hill that breaks walls and hearts.', hp: 1600, dmg: 80, range: 1.6, cd: 1.8, speed: 1.7, armor: 6, radius: 1.1, psyche: 8, sight: 9, cost: { chitin: 20, strand: 12 }, time: 38, aoe: 1.4, vsBuilding: 2, tier: 3 }),
  mindreaver: u({ name: 'Mindreaver', desc: 'Its thought-arcs leap between minds.', hp: 700, dmg: 40, range: 7, cd: 1.5, speed: 2.2, armor: 2, radius: 0.85, psyche: 7, sight: 10, cost: { neurogel: 15, strand: 10 }, time: 38, proj: 'arc', hitsAir: true, chains: 3, chainFalloff: 0.6, tier: 3 }),
  prowler: u({ name: 'Prowler', desc: 'Lean wild hunter guarding its nest.', hp: 110, dmg: 10, range: 0.7, cd: 0.9, speed: 3.2, armor: 1, radius: 0.4, neutral: true, bounty: 10 }),
  spitjaw: u({ name: 'Spitjaw', desc: 'Wild spitter with a long throat.', hp: 130, dmg: 13, range: 5, cd: 1.4, speed: 2.4, radius: 0.45, proj: 'sting', hitsAir: true, neutral: true, bounty: 14 }),
  alpha: u({ name: 'Alpha', desc: 'Old apex of the wilds.', hp: 1100, dmg: 45, range: 1.3, cd: 1.6, speed: 2.2, armor: 4, radius: 0.95, aoe: 1.2, sight: 9, neutral: true, bounty: 120, tier: 3 }),
};

export const NEUTRAL_AGGRO = 7;
export const NEUTRAL_LEASH = 14;
export const PSYCHE_BASE = 30;
export const PSYCHE_MAX = 160;
export const UNIT_KINDS = Object.keys(UNITS);
