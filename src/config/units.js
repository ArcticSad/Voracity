// cost is {resId: n}. Speed in tiles/s, ranges in tiles.
const u = (o) => ({
  armor: 0, psyche: 0, sight: 8, cost: {}, time: 0, fly: false, aoe: 0, minRange: 0,
  proj: null, vsBuilding: 1, hitsAir: false, heal: 0, tier: 1, ...o,
});

export const UNITS = {
  skitter: u({ name: 'Skitter', desc: 'Cheap fast biter. Strength in number.', hp: 45, dmg: 7, range: 0.6, cd: 0.7, speed: 3.7, radius: 0.28, psyche: 1, sight: 7, cost: { biomass: 8 }, time: 4.4 }),
  quill: u({ name: 'Quillback', desc: 'Throws barbs at ground and air.', hp: 55, dmg: 11, range: 5.5, cd: 1.3, speed: 2.8, radius: 0.33, psyche: 1, sight: 8, cost: { biomass: 7, calcite: 4 }, time: 6, proj: 'quill', hitsAir: true }),
  ravager: u({ name: 'Ravager', desc: 'Plated brute that soaks and rends.', hp: 320, dmg: 24, range: 0.9, cd: 1.2, speed: 2.5, armor: 3, radius: 0.55, psyche: 3, sight: 7, cost: { biomass: 11, chitin: 8 }, time: 9, tier: 2 }),
  bombard: u({ name: 'Bombard', desc: 'Long-range bile siege. Ruinous to organs.', hp: 140, dmg: 45, range: 10, cd: 3.5, speed: 1.8, radius: 0.55, psyche: 3, sight: 10, cost: { chitin: 6, acid: 7 }, time: 12, aoe: 1.6, minRange: 3, vsBuilding: 1.75, proj: 'bile', tier: 2 }),
  stinger: u({ name: 'Stinger', desc: 'Winged harrier that stings from above.', hp: 90, dmg: 9, range: 3, cd: 0.8, speed: 4.6, radius: 0.4, psyche: 2, sight: 9, cost: { biomass: 8, neurogel: 4 }, time: 7.5, fly: true, proj: 'sting', hitsAir: true, tier: 2 }),
  weaver: u({ name: 'Weaver', desc: 'Knits wounded kin back together.', hp: 110, dmg: 0, range: 4.5, cd: 1, speed: 2.8, radius: 0.4, psyche: 2, sight: 8, cost: { neurogel: 6 }, time: 9, heal: 10, tier: 2 }),
  behemoth: u({ name: 'Behemoth', desc: 'A walking hill that breaks walls and hearts.', hp: 1600, dmg: 80, range: 1.6, cd: 1.8, speed: 1.7, armor: 6, radius: 1.1, psyche: 8, sight: 9, cost: { chitin: 20, strand: 8 }, time: 30, aoe: 1.4, vsBuilding: 2, tier: 3 }),
  mindreaver: u({ name: 'Mindreaver', desc: 'Its thought-arcs leap between minds.', hp: 700, dmg: 40, range: 7, cd: 1.5, speed: 2.2, armor: 2, radius: 0.85, psyche: 7, sight: 10, cost: { neurogel: 15, strand: 7 }, time: 30, proj: 'arc', hitsAir: true, chains: 3, chainFalloff: 0.6, tier: 3 }),
  // signature creatures: hatched at the War Den, only by the strain named
  cantor: u({ name: 'Cantor', desc: 'Its song quickens kin within 5 (+20% attack speed, +10% speed). Every 6s it shouts a cone that wounds and slows.', hp: 220, dmg: 18, range: 4, cd: 6, speed: 2.6, armor: 1, radius: 0.5, psyche: 3, sight: 9, cost: { chitin: 8, neurogel: 6 }, time: 14, hitsAir: true, tier: 2, strain: 'choir', shout: { r: 4.5, half: 0.75, slow: 2 } }),
  sower: u({ name: 'Sower', desc: 'Leaves creep where it walks. Can root (G) into a garden that spreads creep and heals.', hp: 300, dmg: 9, range: 0.9, cd: 1.4, speed: 1.7, armor: 2, radius: 0.65, psyche: 3, sight: 8, cost: { biomass: 16, chitin: 8 }, time: 14, tier: 2, strain: 'bloomkin', roots: true }),
  hollow: u({ name: 'Hollow', desc: 'Unseen beyond 3 tiles until it strikes. Its first blow from hiding deals triple damage. Severs veins and extractors.', hp: 120, dmg: 22, range: 0.8, cd: 1.2, speed: 3.4, radius: 0.4, psyche: 3, sight: 9, cost: { biomass: 10, neurogel: 8 }, time: 13, tier: 2, strain: 'silence', stealth: true, vsSoft: 2 }),
  changeling: u({ name: 'Changeling', desc: 'Every kill adds a page: +7% health and damage each, up to 10, and it mends. When it dies, half its pages pass to the nearest Changeling within 9.', hp: 230, dmg: 21, range: 0.9, cd: 1.0, speed: 3.1, armor: 1, radius: 0.5, psyche: 3, sight: 8, cost: { biomass: 12, neurogel: 6 }, time: 12, tier: 2, strain: 'unwritten', rewrites: true }),
  stitcher: u({ name: 'Stitcher', desc: 'Gathers the fallen of either brood within 7. From every 8 lesser bodies, or fewer great ones, it sews a Ravager.', hp: 240, dmg: 16, range: 1.1, cd: 1.1, speed: 2.7, armor: 1, radius: 0.5, psyche: 3, sight: 8, cost: { biomass: 12, neurogel: 6 }, time: 12, tier: 2, strain: 'grafted', sews: true }),
  prowler: u({ name: 'Prowler', desc: 'Lean wild hunter guarding its nest.', hp: 110, dmg: 10, range: 0.7, cd: 0.9, speed: 3.2, armor: 1, radius: 0.4, neutral: true, bounty: 10 }),
  spitjaw: u({ name: 'Spitjaw', desc: 'Wild spitter with a long throat.', hp: 130, dmg: 13, range: 5, cd: 1.4, speed: 2.4, radius: 0.45, proj: 'sting', hitsAir: true, neutral: true, bounty: 14 }),
  alpha: u({ name: 'Alpha', desc: 'Old apex of the wilds.', hp: 1100, dmg: 45, range: 1.3, cd: 1.6, speed: 2.2, armor: 4, radius: 0.95, aoe: 1.2, sight: 9, neutral: true, bounty: 120, tier: 3 }),
};

/**
 * How hard the computer rival's bodies hit and hold, by difficulty: [difficulty, factor], linear between.
 * The knob that sets the win rate of each run layer (scripts/duel.mjs --layer).
 */
export const RIVAL_MIGHT = [[0.7, 1.02], [0.85, 1.12], [1.05, 1.22], [1.25, 1.48], [1.5, 1.7], [1.9, 1.7]];
export function rivalMight(d) {
  const t = RIVAL_MIGHT;
  if (d <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (d <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (d - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
  }
  return t[t.length - 1][1];
}

/** Share of a blow that gets through a Heart's coat, by the tier of the striker: [young Heart, by the Quickening]. */
export const HEART_COAT = { 1: [0.02, 0.06], 2: [0.035, 0.16], 3: [0.16, 1.1] };

export const NEUTRAL_AGGRO = 7;
export const NEUTRAL_LEASH = 14;
export const PSYCHE_BASE = 30;
export const PSYCHE_MAX = 160;
export const UNIT_KINDS = Object.keys(UNITS);
export const SIGNATURE = { choir: 'cantor', bloomkin: 'sower', silence: 'hollow', unwritten: 'changeling', grafted: 'stitcher' };
/** May this strain hatch this kind? Signature creatures belong to one strain. */
export const strainAllows = (strain, kind) => !UNITS[kind]?.strain || UNITS[kind].strain === strain;
