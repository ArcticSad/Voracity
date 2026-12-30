// Biome hazards. Times in seconds, distances in tiles.
export const HAZARD_TIMING = { first: 150, firstJitter: 20, gapMin: 75, gapMax: 120 };
export const BIOME_HAZARD = { dunes: 'worm', caldera: 'eruption', redmarsh: 'leech', fungal: 'spores', boneflats: 'bonewind', reef: 'crossing', archive: 'whiteout' };

export const HAZARDS = {
  worm: {
    name: 'The Pale Drinker', warn: 6, strike: 5.5, halfWidth: 1.25, breaches: [0.28, 0.72], breachRadius: 2.8,
    unitDmg: 150, organDmg: 240, heapAt: [0.16, 0.4, 0.6, 0.84], heapBiomass: 50, heapLife: 30, heapRate: 6,
    line: 'The sand is drinking. Something vast turns beneath it.',
  },
  eruption: {
    name: 'Eruption', warn: 5, strike: 4, r: 2.5, unitDmg: 90, organDmg: 150, burn: 10,
    line: 'The ground holds its breath, then the vents do not.',
  },
  leech: {
    name: 'Leech Tide', warn: 5, strike: 15, reach: 3, slow: 0.4, drain: 3,
    line: 'The pools are rising, and they are hungry.',
  },
  spores: {
    name: 'Spore Bloom', warn: 5, strike: 25, r: 5, speed: 0.7, dot: 2.5, heal: 6, sight: 0.5,
    line: 'A soft cloud drifts in. It mends bodies and steals eyes.',
  },
  bonewind: {
    name: 'Bone Wind', warn: 5, strike: 20, sight: 0.5, range: 0.5, meleeSpeed: 1.1,
    line: 'The dead salt rises. Trust your teeth, not your eyes.',
  },
  crossing: {
    name: 'Crossing Over', warn: 6, strike: 1.5, r: 4.5, stun: 0.8,
    line: 'Two places on the reef are about to trade everything that stands on them.',
  },
  whiteout: {
    name: 'Whiteout', warn: 5, strike: 18,
    line: 'The cold comes down off the shelves. Only your own creep is warm.',
  },
};
