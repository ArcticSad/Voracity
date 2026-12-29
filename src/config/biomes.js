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
    ground: ['#51402a', '#5c4c33', '#302820'], rock: '#4c4a3c', creepTint: '#8a2638',
    sun: { color: '#ffd4a4', intensity: 3.1, elev: 22, azim: 150 }, sky: '#93a29a', fog: '#616a58',
    oreMul: 1.1, rockDensity: 0.55, wet: true, poolMul: 2.2, props: ['deadtree', 'thornbush', 'fungus', 'tuft', 'skull', 'boulder'],
  },
  fungal: {
    id: 'fungal', name: 'The Sporewood', desc: 'An ochre-green forest of fruiting towers.',
    ground: ['#6f6a35', '#8b8040', '#4a4a26'], rock: '#565038', creepTint: '#74303a',
    sun: { color: '#ffe3a8', intensity: 2.7, elev: 26, azim: 125 }, sky: '#a19a6a', fog: '#7f7c52',
    oreMul: 1.15, rockDensity: 0.8, props: ['fungus', 'thornbush', 'tuft', 'deadtree', 'boulder', 'rib'],
  },
  caldera: {
    id: 'caldera', name: 'The Black Caldera', desc: 'Ash fields and sulphur where the world still burns.',
    ground: ['#33302d', '#47423c', '#1f1d1c'], rock: '#262322', creepTint: '#7a2222',
    sun: { color: '#ffa066', intensity: 3.3, elev: 18, azim: 140 }, sky: '#6b4a3e', fog: '#4a3a34',
    oreMul: 1, rockDensity: 1.15, props: ['spire', 'boulder', 'tooth', 'deadtree', 'skull', 'thornbush'],
  },
};
export const BIOME_IDS = Object.keys(BIOMES);
export const PROP_TYPES = ['rib', 'skull', 'thornbush', 'fungus', 'boulder', 'spire', 'deadtree', 'tuft', 'tooth'];
