export const RES = ['biomass', 'calcite', 'ichor', 'brimstone', 'chitin', 'acid', 'neurogel', 'strand'];

export const RES_INFO = {
  biomass: { name: 'Biomass', color: '#b5443a', tier: 1, desc: 'Raw meat of the land. Every organ and every body starts here.' },
  calcite: { name: 'Calcite', color: '#e6dcc0', tier: 1, desc: 'Old bone and shell ground into the soil. Hardens what you grow.' },
  ichor: { name: 'Ichor', color: '#d9952b', tier: 1, desc: 'Amber seep from vents. Feeds nerve and bile.' },
  brimstone: { name: 'Brimstone', color: '#c9c23a', tier: 1, desc: 'Sulphur crust around vents. Contested, caustic.' },
  chitin: { name: 'Chitin', color: '#6b4a7a', tier: 2, desc: 'Plate pressed in a Gizzard. Armour for the brood.' },
  acid: { name: 'Bile', color: '#86b83c', tier: 2, desc: 'Digestive fire from a Bile Vat.' },
  neurogel: { name: 'Neurogel', color: '#4fa7b0', tier: 2, desc: 'Living thought from a Cortex.' },
  strand: { name: 'Apex Strand', color: '#e0588a', tier: 3, desc: 'The pattern of an apex predator, spun in a Helix Womb.' },
};

export const RI = Object.fromEntries(RES.map((r, i) => [r, i]));
