// Omens: things that happen in the middle of a battle, on ground neither Heart owns. Both broods are told.
// Bodies standing in the circle claim it; it answers to one mind only.
export const OMEN_TIMING = { first: 255, firstJitter: 40, gap: 125, gapJitter: 50, warn: 18, open: 95, claim: 11, radius: 4.6, max: 6 };

export const OMENS = [
  { id: 'bloom', name: 'Gene Bloom', color: '#d560ff', line: 'A strand has pushed up through the ground, already unwinding.', gift: 'One evolution, chosen from three.' },
  { id: 'carcass', name: 'Fallen Giant', color: '#ff7a3c', line: 'Something the size of a hill has lain down to die.', gift: 'Biomass and calcite, by the ton.' },
  { id: 'geyser', name: 'Strand Geyser', color: '#ff5fb0', line: 'Old code is boiling out of a crack in the rock.', gift: 'Neurogel, bile and Apex Strand.' },
  { id: 'strays', name: 'The Strays', color: '#e8c27a', line: 'A wild brood stands in the open, waiting to be told what it is.', gift: 'An Alpha and its pack join you.' },
  { id: 'salve', name: 'Milk of the Deep', color: '#5be0b0', line: 'A white spring opens. Everything nearby stops bleeding.', gift: 'Your bodies and organs heal by half, your Heart by a fifth.' },
  { id: 'rain', name: 'Rain of Letters', color: '#7fb4ff', line: 'It is raining, a little, in four colours. Everything it touches wants to be quicker.', gift: 'Every body you have attacks half again as fast for 40 seconds.' },
  { id: 'egg', name: 'The Late Egg', color: '#f0e0b0', line: 'It should have hatched an age ago. It has been listening instead.', gift: 'A Behemoth hatches, and it is yours.' },
  { id: 'cyst', name: 'Codon Cyst', color: '#ffd25e', line: 'A blister of loose letters, big as a hatchery and nearly ripe.', gift: '40 Codons to carry out of the battle, and a meal now.' },
];
export const OMEN_BY_ID = Object.fromEntries(OMENS.map((o) => [o.id, o]));
