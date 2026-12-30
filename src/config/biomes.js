export const BIOMES = {
  dunes: {
    id: 'dunes', name: 'The Gilded Dunes', desc: 'Rippled golden sand over buried giants.',
    ground: ['#b98a4e', '#d0a362', '#8f6436'], rock: '#7a5232', creepTint: '#6e2a2a',
    sun: { color: '#ffd9a0', intensity: 3.2, elev: 24, azim: 135 }, sky: '#c9a981', fog: '#b7946a',
    oreMul: 1, rockDensity: 0.9, ripples: true, props: ['rib', 'skull', 'boulder', 'spire', 'deadtree', 'tuft', 'tooth'],
  },
  boneflats: {
    id: 'boneflats', name: 'The Bone Flats', desc: 'Pale salt pans under the ribs of extinct titans.',
    ground: ['#c3b7a0', '#d8cdb6', '#968a76'], rock: '#8b8172', creepTint: '#7c2f34',
    sun: { color: '#fff0d4', intensity: 3.0, elev: 28, azim: 115 }, sky: '#cfc6b4', fog: '#bdb3a0',
    oreMul: 0.95, rockDensity: 0.7, props: ['rib', 'skull', 'tooth', 'boulder', 'spire', 'tuft'],
  },
  redmarsh: {
    id: 'redmarsh', name: 'The Red Marsh', desc: 'Dark blood-mud broken by still pools.',
    ground: ['#4e3526', '#5a422e', '#2c1f19'], rock: '#453c31', creepTint: '#8a2638',
    sun: { color: '#ffd4a4', intensity: 3.1, elev: 22, azim: 150 }, sky: '#9aa0a2', fog: '#66645a',
    oreMul: 1.1, rockDensity: 0.55, wet: true, poolMul: 2.2, props: ['deadtree', 'thornbush', 'fungus', 'tuft', 'skull', 'boulder'],
  },
  fungal: {
    id: 'fungal', name: 'The Sporewood', desc: 'An ochre-green forest of fruiting towers.',
    ground: ['#80602e', '#96723a', '#503a20'], rock: '#565038', creepTint: '#74303a',
    sun: { color: '#ffe3a8', intensity: 2.7, elev: 26, azim: 125 }, sky: '#a19a6a', fog: '#7f7c52',
    oreMul: 1.15, rockDensity: 0.8, props: ['fungus', 'thornbush', 'tuft', 'deadtree', 'boulder', 'rib'],
  },
  caldera: {
    id: 'caldera', name: 'The Black Caldera', desc: 'Ash fields and sulphur where the world still burns.',
    ground: ['#33302d', '#47423c', '#1f1d1c'], rock: '#262322', creepTint: '#7a2222',
    sun: { color: '#ffa066', intensity: 3.3, elev: 18, azim: 140 }, sky: '#6b4a3e', fog: '#4a3a34',
    oreMul: 1, rockDensity: 1.15, props: ['spire', 'boulder', 'tooth', 'deadtree', 'skull', 'thornbush'],
  },
  reef: {
    id: 'reef', name: 'The Coiled Reef', desc: 'A drained sea where the old codes grew as big as trees, and turned to stone.',
    ground: ['#3f5a58', '#567470', '#25393b'], rock: '#3b4a4c', creepTint: '#8a2a3c',
    sun: { color: '#ffe0b8', intensity: 3.1, elev: 25, azim: 130 }, sky: '#8fb0ae', fog: '#5d7a7a',
    oreMul: 1.05, rockDensity: 0.75, poolMul: 1.5, props: ['coil', 'coil', 'fan', 'boulder', 'spire', 'tooth'],
  },
  archive: {
    id: 'archive', name: 'The Cold Archive', desc: 'Blue ice over everything that ever failed to live here. All of it is labelled.',
    ground: ['#93a9ba', '#b0c4d1', '#647b8e'], rock: '#6b8296', creepTint: '#7a2436',
    sun: { color: '#fff1dc', intensity: 2.7, elev: 21, azim: 120 }, sky: '#a9c1d6', fog: '#a2b8c9',
    oreMul: 1, rockDensity: 0.95, props: ['cocoon', 'cocoon', 'spire', 'boulder', 'rib', 'coil'],
  },
};
export const BIOME_IDS = Object.keys(BIOMES);
export const PROP_TYPES = ['rib', 'skull', 'thornbush', 'fungus', 'boulder', 'spire', 'deadtree', 'tuft', 'tooth', 'coil', 'fan', 'cocoon'];
