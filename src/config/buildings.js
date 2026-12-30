// size in tiles; cost is {resId: n}; time in seconds.
const c = (biomass, rest = {}) => (biomass ? { biomass, ...rest } : { ...rest });

export const BUILDINGS = {
  heart: {
    name: 'Heart', desc: 'Your core. Stores everything, spreads creep, spits at intruders. Lose it and the run ends.',
    cat: 'core', size: 5, hp: 9000, armor: 5, regen: { rate: 10, after: 10 }, cost: {}, time: 0, hotkey: '', needsCreep: true,
    creepRadius: 13, storage: 3000, income: { biomass: 1.5 }, sight: 14,
    // a mind with few bodies left feeds them faster
    desperate: { psyche: 10, biomass: 3 }, homeGuard: { radius: 18, taken: 0.85, young: 0.55, organ: 0.4, until: 0.5 },
    turret: { dmg: 14, range: 8, cd: 0.6, aoe: 0.5, minRange: 0, hitsAir: true, ground: true, proj: 'spine' },
  },
  lesser: {
    name: 'Lesser Heart', desc: 'One of three that keep the Many-Hearted alive. While any of them beats, its great Heart cannot be hurt.',
    cat: 'core', size: 3, hp: 2000, armor: 4, cost: {}, time: 0, hotkey: '', needsCreep: true, wild: true,
    creepRadius: 7, storage: 0, sight: 10,
    turret: { dmg: 12, range: 6.5, cd: 0.8, aoe: 0.4, minRange: 0, hitsAir: true, ground: true, proj: 'spine' },
  },
  vein: {
    name: 'Vein', desc: 'Carries matter in the direction it faces, 8 items a second.',
    cat: 'logistics', size: 1, hp: 40, cost: c(1), time: 0.4, hotkey: 'v', needsCreep: false, speed: 8,
  },
  crossvein: {
    name: 'Crossvein', desc: 'Two veins crossing without mixing.',
    cat: 'logistics', size: 1, hp: 60, cost: c(3), time: 0.5, hotkey: 'x', needsCreep: false,
  },
  ganglion: {
    name: 'Ganglion', desc: 'Splits matter evenly to every neighbour that will take it.',
    cat: 'logistics', size: 1, hp: 60, cost: c(4), time: 0.5, hotkey: 'g', needsCreep: false,
  },
  valve: {
    name: 'Valve', desc: 'The chosen resource passes straight; everything else turns aside.',
    cat: 'logistics', size: 1, hp: 60, cost: c(4, { calcite: 2 }), time: 0.5, hotkey: 'f', needsCreep: false,
  },
  tendon: {
    name: 'Tendon', desc: 'Leaps matter over up to 4 tiles to a second Tendon.',
    cat: 'logistics', size: 1, hp: 60, cost: c(6, { calcite: 4 }), time: 0.6, hotkey: 't', needsCreep: false, reach: 4,
  },
  siphon: {
    name: 'Siphon', desc: 'Beside the Heart, draws one chosen resource out of storage, 6 a second.',
    cat: 'logistics', size: 1, hp: 90, cost: c(20, { calcite: 15 }), time: 2, hotkey: 'h', needsCreep: true, rate: 6,
  },
  ventricle: {
    name: 'Ventricle', desc: 'A satellite port of the Heart: takes any matter into storage, and siphons may draw beside it. Grows within 16 tiles of your Heart, four at most.',
    cat: 'logistics', size: 2, hp: 400, cost: c(50, { calcite: 30 }), time: 8, hotkey: 'k', needsCreep: true, heartRange: 16, max: 4,
  },
  gnawer: {
    name: 'Gnawer', desc: 'Chews biomass or calcite out of the ground, 0.26 a second per ore tile.',
    cat: 'extract', size: 2, hp: 160, cost: c(30), time: 4, hotkey: 'q', needsCreep: true, ores: [1, 2], rate: 0.26,
  },
  proboscis: {
    name: 'Proboscis', desc: 'Drinks ichor or brimstone from vents, 0.2 a second per ore tile.',
    cat: 'extract', size: 2, hp: 160, cost: c(40, { calcite: 25 }), time: 5, hotkey: 'e', needsCreep: true, ores: [3, 4], rate: 0.2,
  },
  gizzard: {
    armor: 2,
    name: 'Gizzard', desc: '2 calcite + 1 biomass become 1 chitin.',
    cat: 'refine', size: 3, hp: 320, cost: c(60, { calcite: 40 }), time: 8, hotkey: 'z', needsCreep: true,
    recipe: { in: { calcite: 2, biomass: 1 }, out: { chitin: 1 }, time: 1.15 },
  },
  cortex: {
    armor: 2,
    name: 'Cortex', desc: '2 ichor + 1 biomass become 1 neurogel.',
    cat: 'refine', size: 3, hp: 320, cost: c(80, { chitin: 35 }), time: 9, hotkey: 'c', needsCreep: true,
    recipe: { in: { ichor: 2, biomass: 1 }, out: { neurogel: 1 }, time: 1.4 },
  },
  bilevat: {
    armor: 2,
    name: 'Bile Vat', desc: '1 brimstone + 1 ichor become 1 bile.',
    cat: 'refine', size: 3, hp: 320, cost: c(80, { chitin: 35 }), time: 9, hotkey: 'b', needsCreep: true,
    recipe: { in: { brimstone: 1, ichor: 1 }, out: { acid: 1 }, time: 1.2 },
  },
  helix: {
    armor: 2,
    name: 'Helix Womb', desc: '2 chitin + 1 neurogel + 1 bile become 1 Apex Strand.',
    cat: 'refine', size: 3, hp: 420, cost: { chitin: 60, neurogel: 25, acid: 25 }, time: 15, hotkey: 'n', needsCreep: true,
    recipe: { in: { chitin: 2, neurogel: 1, acid: 1 }, out: { strand: 1 }, time: 2.2 },
  },
  broodpit: {
    armor: 2,
    name: 'Brood Pit', desc: 'Hatches Skitters and Quillbacks without end while fed.',
    cat: 'hatch', size: 3, hp: 450, cost: c(80, { calcite: 30 }), time: 8, hotkey: '1', needsCreep: true,
    makes: ['skitter', 'quill'],
  },
  warden: {
    armor: 2,
    name: 'War Den', desc: 'Hatches Ravagers, Bombards, Stingers and Weavers.',
    cat: 'hatch', size: 3, hp: 650, cost: c(120, { chitin: 55 }), time: 12, hotkey: '2', needsCreep: true,
    makes: ['ravager', 'bombard', 'stinger', 'weaver', 'cantor', 'sower', 'hollow', 'changeling', 'stitcher'],
  },
  crucible: {
    armor: 2,
    name: 'Apex Crucible', desc: 'Grows the great predators: Behemoth and Mindreaver.',
    cat: 'hatch', size: 4, hp: 1200, cost: { chitin: 80, neurogel: 30, acid: 30 }, time: 24, hotkey: '3', needsCreep: true,
    makes: ['behemoth', 'mindreaver'],
  },
  spine: {
    armor: 2,
    name: 'Spine Cluster', desc: 'Fires barbs at ground and air.',
    cat: 'defend', size: 2, hp: 350, cost: c(40, { calcite: 25 }), time: 5, hotkey: 'r', needsCreep: true,
    turret: { dmg: 14, range: 7.5, cd: 0.7, aoe: 0, minRange: 0, hitsAir: true, ground: true, proj: 'spine' },
  },
  mortar: {
    armor: 2,
    name: 'Bile Mortar', desc: 'Lobs bursting bile at ground targets. Blind up close.',
    cat: 'defend', size: 2, hp: 350, cost: { chitin: 60, acid: 40 }, time: 8, hotkey: 'y', needsCreep: true,
    turret: { dmg: 45, range: 13, cd: 3, aoe: 1.8, minRange: 3, hitsAir: false, ground: true, proj: 'bile' },
  },
  carapace: {
    armor: 3,
    name: 'Carapace', desc: 'A wall of dead shell.',
    cat: 'defend', size: 1, hp: 320, cost: { calcite: 6 }, time: 1.5, hotkey: 'u', needsCreep: true,
  },
  polyp: {
    name: 'Polyp', desc: 'Spreads creep and watches. Can be seeded within 3 tiles of your creep.',
    cat: 'spread', size: 1, hp: 120, cost: c(25, { calcite: 10 }), time: 4, hotkey: 'p', needsCreep: true,
    creepRadius: 9, sight: 10, creepReach: 3,
  },
  mender: {
    name: 'Weeping Gland', desc: 'Heals organs and bodies within 7 tiles, 6 a second.',
    cat: 'spread', size: 2, hp: 200, cost: c(40, { ichor: 20 }), time: 6, hotkey: 'm', needsCreep: true,
    heal: { radius: 7, rate: 6 },
  },
  synapse: {
    name: 'Synapse', desc: 'Widens the mind: +12 psyche.',
    cat: 'spread', size: 2, hp: 220, cost: c(60, { calcite: 30 }), time: 6, hotkey: 'o', needsCreep: true, psyche: 12,
  },
};

export const BUILDING_KINDS = Object.keys(BUILDINGS);
