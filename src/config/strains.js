const s = (id, name, title, color, accent, flesh, desc, extra = {}) => ({
  id, name, title, color, accent, flesh, desc, mods: {}, adds: {}, flags: [],
  ai: { aggression: 0.5, expand: 0.5, tech: 0.5, air: 0.3, turtle: 0.3 }, ...extra,
});

export const STRAINS = {
  choir: s('choir', 'The Choir', 'Many Voices, One Hunger', '#c23b2e', '#ffb08a', '#7a2b26',
    'Balanced and adaptable. Every body sings the same song.', { player: true, signature: 'Cantor: its song quickens the brood around it, and its shout breaks a line.' }),
  bloomkin: s('bloomkin', 'The Bloomkin', 'The Ground Remembers', '#d08a2a', '#ffe09a', '#7d4a1c',
    'Creep reaches 25% farther and organs cost 10% less, but bodies have 8% less health.',
    { player: true, signature: 'Sower: walks its own creep into the ground, and roots into a healing garden.', mods: { 'creep.radius': 1.25, 'build.cost': 0.9, 'unit.hp': 0.92 } }),
  silence: s('silence', 'The Silence', 'Thought Without Sound', '#5a4fb0', '#b7a8ff', '#35305f',
    '+12 psyche and stronger nerve-born predators, but extraction is 10% slower.',
    { player: true, signature: 'Hollow: unseen until it strikes, and the first strike is threefold.', adds: { 'psyche.cap': 12 }, mods: { 'extract.rate': 0.9, 'stinger.dmg': 1.2, 'stinger.hp': 1.15, 'weaver.heal': 1.25, 'weaver.hp': 1.15, 'mindreaver.dmg': 1.2, 'mindreaver.hp': 1.15 } }),
  unwritten: s('unwritten', 'The Unwritten', 'Nothing Is Final', '#1fae86', '#a6ffe0', '#15574a',
    'Bodies start with 12% less health, then gain 0.8% health and damage for every evolution you carry. One more reroll in each battle.',
    { player: true, rerolls: 1, flags: ['unwritten'], signature: 'Changeling: every kill rewrites it larger and stronger, and what it learned outlives it.', mods: { 'unit.hp': 0.88, 'refine.rate': 1.08 } }),
  grafted: s('grafted', 'The Grafted', 'Made of Everyone Else', '#3a63c8', '#b4ccff', '#1f356e',
    'Every battle begins with one of the rival\'s evolutions already yours, to keep. Bodies have 7% less health and take 8% longer to hatch.',
    { player: true, flags: ['grafted'], signature: 'Stitcher: sews the fallen of either brood into new Ravagers.', mods: { 'unit.hp': 0.93, 'hatch.time': 1.08 } }),
  rot: s('rot', 'The Rot Concord', 'Everything Returns', '#7c9a2e', '#d4f26a', '#44521d',
    'Drowns its prey in bodies.',
    { mods: { 'hatch.time': 0.9, 'skitter.hp': 1.1 }, ai: { aggression: 0.8, expand: 0.6, tech: 0.3, air: 0.1, turtle: 0.1 } }),
  glass: s('glass', 'The Glass Brood', 'Seen From Above', '#3f9fb0', '#b8f4ff', '#24565f',
    'Wings and barbs; kills from afar.',
    { mods: { 'quill.range': 1.1, 'stinger.hp': 1.15 }, ai: { aggression: 0.55, expand: 0.5, tech: 0.7, air: 0.8, turtle: 0.3 } }),
  pale: s('pale', 'The Pale Tide', 'Nothing Breaks Us', '#d8d2c4', '#fff8e6', '#8d867a',
    'Slow walls of plate and siege.',
    { adds: { 'unit.armor': 1 }, mods: { 'unit.speed': 0.93 }, ai: { aggression: 0.35, expand: 0.4, tech: 0.7, air: 0.15, turtle: 0.8 } }),
  errant: s('errant', 'The Errant Code', 'Copied Badly, On Purpose', '#c44bd0', '#ffb8ff', '#5c1f6b',
    'Frail bodies that will not stay the same. It gains an evolution every three minutes, earned or not.',
    { flags: ['errant'], mods: { 'unit.hp': 0.87, 'build.hp': 0.95 }, ai: { aggression: 0.6, expand: 0.55, tech: 0.6, air: 0.35, turtle: 0.25 } }),
  hunger: s('hunger', 'The First Hunger', 'The One Before', '#8a1f4a', '#ff6fa5', '#3d0f24',
    'The oldest mind on Voracity. It wants everything.',
    { boss: true, mods: { 'unit.hp': 1.1, 'unit.dmg': 1.1, 'extract.rate': 1.15 }, adds: { 'psyche.cap': 20 }, ai: { aggression: 0.75, expand: 0.8, tech: 0.9, air: 0.5, turtle: 0.4 } }),
};
export const PLAYER_STRAINS = ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'];
export const RIVAL_STRAINS = ['rot', 'glass', 'pale', 'errant'];
/** Seconds between the Errant Code's mutations. */
export const ERRANT_EVERY = 180;
/** Seconds between the choices of Directed Evolution, and between the changes of Genetic Drift. */
export const DIRECTED_EVERY = 360, DRIFT_EVERY = 120;
