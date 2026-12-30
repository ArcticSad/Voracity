// Why (or whether) the apex road works: node scripts/apex.mjs <layer> <seed> — a line a minute for each side.
import { World } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';
import { layerOpts } from './duel.mjs';
import { rollBoons } from '../src/config/boons.js';
import { mulberry32 } from '../src/sim/util.js';
import { RES } from '../src/config/resources.js';
const [l = 4, seed = 401] = process.argv.slice(2).map(Number), o = layerOpts(l);
const evolve = (s, strain, n) => { const rng = mulberry32(s), t = { boons: [], strain }; for (let i = 0; i < n; i++) t.boons.push(...rollBoons(rng, t, 1)); return t.boons; };
const mine = ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'][seed % 4], his = l === 5 ? 'hunger' : ['rot', 'glass', 'pale'][(seed + l) % 3], biome = ['dunes', 'fungal', 'caldera', 'redmarsh', 'boneflats'][(seed + l) % 5];
const w = new World({ seed, biome, size: o.size, strains: [mine, his], aiTeams: [0, 1], difficulty: o.diff, skill: [9, o.diff], boss: o.boss, boons: [evolve(seed * 31 + 5, mine, o.boons), evolve(seed * 53 + 11, his, o.boonsB)], start: { biomass: 220, calcite: 80 },
  aiFactory: (world, id) => createAI(world, id, { difficulty: id ? o.diff : 1, proxy: id === 0 }) });
console.log(mine, his, biome);
let step = 0;
while (!w.over && w.time < 1800) {
  w.step(); w.events.length = 0; step++;
  if (step % 1200 === 0 && w.time > 300) for (const t of [0, 1]) {
    const T = w.teams[t], n = {}, u = {};
    for (const b of w.buildings.values()) if (b.team === t && !b.dead && ['gizzard', 'cortex', 'bilevat', 'helix', 'crucible', 'warden', 'broodpit'].includes(b.kind)) (n[b.kind] ??= []).push(b.progress >= 1 ? (b.kind === 'crucible' || b.kind === 'helix' ? JSON.stringify([b.make ?? b.recipe ?? '', [...(b.store ?? b.buf ?? b.inv ?? [])].map((x) => +(+x).toFixed(0)), b.paused ? 'P' : '']) : 1) : 0);
    for (const x of w.units.values()) if (x.team === t) u[x.kind] = (u[x.kind] ?? 0) + 1;
    console.log(Math.round(w.time / 60), t, 'pool', RES.map((r, i) => r.slice(0, 3) + Math.round(T.pool[i])).join(' '), '|', Object.entries(n).map(([k, v]) => k.slice(0, 5) + (['helix', 'crucible'].includes(k) ? v.join() : v.length)).join(' '), '|', Object.entries(u).map(([k, v]) => k.slice(0, 5) + v).join(' '), '| heart', Math.round([...w.buildings.values()].find((b) => b.kind === 'heart' && b.team === t)?.hp ?? 0));
  }
}
for (const b of w.buildings.values()) if (['bilevat','cortex','siphon','ventricle'].includes(b.kind) && b.team === 0) console.log(b.kind, b.x, b.y, 'rot', b.rot, 'res', b.res ?? '', 'store', JSON.stringify([...(b.store ?? b.buf ?? b.inv ?? [])]), 'state', b.state ?? b.status ?? '', 'hp', Math.round(b.hp), Object.keys(b).slice(0, 40).join());
console.log('winner', w.winner, w.time / 60);
