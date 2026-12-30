// When a stand-in player sates each Hunger of a battle: node scripts/hungers.mjs <layer> <seed>
import { World } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';
import { rollBoons } from '../src/config/boons.js';
import { RI } from '../src/config/resources.js';
import { mulberry32 } from '../src/sim/util.js';
import { layerOpts } from './duel.mjs';
const [l = 1, seed = 1] = process.argv.slice(2).map(Number), o = layerOpts(l), rng = mulberry32(seed), mine = { boons: [], strain: 'choir' }, theirs = { boons: [], strain: 'rot' };
for (let i = 0; i < o.boons; i++) mine.boons.push(...rollBoons(rng, mine, 1));
for (let i = 0; i < o.boonsB; i++) theirs.boons.push(...rollBoons(rng, theirs, 1));
const w = new World({ seed, biome: 'dunes', size: o.size, strains: ['choir', 'rot'], aiTeams: [0, 1], difficulty: o.diff, skill: [9, o.diff], boss: o.boss, boons: [mine.boons, theirs.boons], start: { biomass: 220, calcite: 80 },
  aiFactory: (world, id) => createAI(world, id, { difficulty: id ? o.diff : 1, proxy: id === 0 }) });
const at = {}; w.done = () => (w.over ?? w.ended ?? false) || (w.winner ?? -1) >= 0;
while (!w.done() && w.time < 1440) {
  for (let i = 0; i < 100; i++) w.step();
  w.events.length = 0;
  for (const id of w.teams[0].milestones.done) at[id] ??= +(w.time / 60).toFixed(1);
}
console.log(JSON.stringify({ l, seed, end: +(w.time / 60).toFixed(1), at, asked: w.hungers.map((h) => h.id), boons: w.teams.map((t) => t.boons?.length) }));
