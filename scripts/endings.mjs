// How each battle ends: when armies are lopsided, when the losing Heart is first hurt, and when it dies.
//   node scripts/endings.mjs <layer> <fromSeed> <games> [law]
import { World } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';
import { rollBoons } from '../src/config/boons.js';
import { UNITS } from '../src/config/units.js';
import { mulberry32 } from '../src/sim/util.js';
import { layerOpts } from './duel.mjs';
const law = process.argv[5]; const [l = 1, from = 1, games = 2] = process.argv.slice(2, 5).map(Number), o = layerOpts(l), MINE = ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'];
for (let seed = from; seed < from + games; seed++) {
  const rng = mulberry32(seed), me = MINE[seed % 4], mine = { boons: [], strain: me }, theirs = { boons: [], strain: 'rot' };
  for (let i = 0; i < o.boons; i++) mine.boons.push(...rollBoons(rng, mine, 1));
  for (let i = 0; i < o.boonsB; i++) theirs.boons.push(...rollBoons(rng, theirs, 1));
  const w = new World({ seed, biome: 'dunes', size: o.size, strains: [me, 'rot'], aiTeams: [0, 1], difficulty: o.diff, skill: [9, o.diff], boss: o.boss, law, boons: [mine.boons, theirs.boons], start: { biomass: 220, calcite: 80 },
    aiFactory: (world, id) => createAI(world, id, { difficulty: id ? o.diff : 1, proxy: id === 0 }) });
  const hearts = [0, 1].map((t) => w.buildings.get(w.teams[t].heartId)), max = hearts.map((h) => h.maxHp), rows = [];
  while ((w.winner ?? -1) < 0 && w.time < 1800) {
    for (let i = 0; i < 600; i++) { w.step(); if ((w.winner ?? -1) >= 0) break; }
    w.events.length = 0;
    const army = [0, 0], big = [0, 0];
    for (const u of w.units.values()) if (u.team < 2) { army[u.team] += UNITS[u.kind].psyche; big[u.team] += UNITS[u.kind].tier === 3; }
    rows.push({ m: +(w.time / 60).toFixed(1), army, big, hp: hearts.map((h, i) => Math.round(100 * Math.max(0, h.hp) / max[i])) });
  }
  const loser = 1 - w.winner, hurt = (k) => rows.find((r) => r.hp[loser] <= k)?.m;
  console.log(`${law ? law + (w.endedBy ? '*' : '') + ' ' + w.teams.slice(0, 2).map((t) => t.stats.omens ?? 0).join('-') + ' ' : ''}L${l} s${seed} win ${w.winner} end ${(w.time / 60).toFixed(1)} heart<95 ${hurt(95)} <60 ${hurt(60)} | army ${rows.slice(-12).map((r) => `${r.m}:${r.army.join('/')}(${r.big.join('/')})${r.hp[loser]}%`).join(' ')}`);
}
