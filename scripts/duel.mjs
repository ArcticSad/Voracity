// Headless bot-vs-bot battles: the balance harness.
// node scripts/duel.mjs --seeds 1-4 --biome dunes --size 112 --a choir --b rot --diff 1 --minutes 20 [--json]
// --diffA / --diffB give one side its own difficulty.
// --boons N / --boonsB N give side A / B random evolutions; --layer L picks all of a run layer's settings.
// --proxy makes side A a stand-in for a mid-skill human (slow, no scouting or flanking); --boons N
// gives it N random evolutions; --boss makes side B the boss fight.
// --rush makes side A a scripted early rusher: tier 1 only, everything at the Heart from 3:30.
import { CHAMPIONS } from '../src/config/champions.js';
import { fileURLToPath } from 'node:url';
import { World, DT } from '../src/sim/world.js';
import { createAI } from '../src/sim/ai/ai.js';
import { rollBoons } from '../src/config/boons.js';
import { mulberry32 } from '../src/sim/util.js';

function parseArgs(argv) {
  const o = { seeds: '1', biome: 'dunes', size: 112, a: 'choir', b: 'rot', diff: 1, diffA: 0, diffB: 0, minutes: 20, json: false, rush: false, proxy: false, boss: false, boons: 0, boonsB: 0, layer: -1 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    if (k === 'json' || k === 'rush' || k === 'proxy' || k === 'boss') o[k] = true;
    else if (k in o) o[k] = typeof o[k] === 'number' ? Number(argv[++i]) : argv[++i];
  }
  const [lo, hi] = String(o.seeds).split('-').map(Number);
  o.list = Array.from({ length: (hi ?? lo) - lo + 1 }, (_, i) => lo + i);
  return o;
}

// --layer 0..5 sets what a real run would: difficulty, map size, evolutions on both sides, the boss.
export const LAYER = { diff: [0.7, 0.85, 1.05, 1.25, 1.5, 1.9], size: [96, 96, 104, 112, 120, 128], boons: [0, 8, 16, 24, 33, 41], rival: [0, 3, 7, 11, 16, 20] };
export const layerOpts = (l) => ({ diff: LAYER.diff[l], size: LAYER.size[l], boons: LAYER.boons[l], boonsB: LAYER.rival[l], boss: l === 5 });

export function duel({ seed = 1, biome = 'dunes', size = 112, a = 'choir', b = 'rot', diff = 1, diffA = 0, diffB = 0, minutes = 20, rush = false, proxy = false, boss = false, boons = 0, boonsB = 0, face } = {}) {
  // a stand-in human is as good in the first region as in the last
  const skill = [diffA || (proxy ? 1 : diff), diffB || diff];
  // one at a time, so stacking and prerequisites work as in a run
  const evolve = (s, strain, n) => {
    const rng = mulberry32(s), team = { boons: [], strain };
    for (let i = 0; i < n; i++) team.boons.push(...rollBoons(rng, team, 1));
    return team.boons;
  };
  const ais = [];
  const aiFactory = (world, id) => { const ai = createAI(world, id, { difficulty: skill[id], rush: rush && id === 0 ? 210 : 0, proxy: proxy && id === 0 }); ais[id] = ai; return ai; };
  const world = new World({ seed, biome, size, strains: [a, b], aiTeams: [0, 1], difficulty: skill[1], skill: proxy ? [9, skill[1]] : skill, aiFactory, law: process.argv.includes('--law') ? process.argv[process.argv.indexOf('--law') + 1] : null, champion: process.argv.includes('--lords') && !boss ? { id: CHAMPIONS[seed % CHAMPIONS.length].id, front: Number(process.argv[process.argv.indexOf('--layer') + 1]) || 1 } : null, boss, face: face ?? ['maw', 'mirror', 'hearts'][seed % 3],
    boons: [evolve(seed * 31 + 5, a, boons), evolve(seed * 53 + 11, b, boonsB)], start: { biomass: 220, calcite: 80 } });

  // time each AI without touching the sim
  const aiMs = [0, 0];
  let aiMax = 0, slow = 0;
  const tier3 = [null, null];
  let psy9 = null, at7 = null;
  const hearts = [Infinity, Infinity];
  for (const [i, ai] of ais.entries()) {
    const step = ai.step;
    ai.step = (dt) => {
      const t = performance.now();
      step(dt);
      const d = performance.now() - t;
      aiMs[i] += d;
      if (d > aiMax) aiMax = d;
      if (d > 4) slow++;
    };
  }

  const made = [{}, {}], lost = [{}, {}], organsLost = [{}, {}];
  const marks = [{}, {}], series = [];
  let rejects = 0;
  const mmss = () => Math.round(world.time);
  const t0 = performance.now();
  const limit = Math.round((minutes * 60) / DT);

  const snapshot = () => {
    series.push({
      t: mmss(),
      teams: [0, 1].map((id) => {
        const team = world.teams[id];
        const organs = {};
        for (const x of world.buildings.values()) if (x.team === id) organs[x.kind] = (organs[x.kind] ?? 0) + 1;
        const army = {};
        for (const u of world.units.values()) if (u.team === id) army[u.kind] = (army[u.kind] ?? 0) + 1;
        return {
          psyche: team.psyche, cap: team.psycheCap, army, organs,
          pool: Array.from(team.pool, Math.round),
          delivered: team.stats.delivered.map(Math.round),
          creep: team.stats.creepTiles,
          heartHp: Math.round(world.buildings.get(team.heartId)?.hp ?? 0),
        };
      }),
    });
  };

  while (!world.over && world.tick < limit) {
    world.step();
    for (const e of world.events) {
      if (e.team !== 0 && e.team !== 1) continue;
      const m = marks[e.team];
      if (e.type === 'hatch' && (e.kind === 'behemoth' || e.kind === 'mindreaver')) tier3[e.team] ??= mmss();
      if (e.type === 'hatch') made[e.team][e.kind] = (made[e.team][e.kind] ?? 0) + 1;
      else if (e.type === 'death') lost[e.team][e.kind] = (lost[e.team][e.kind] ?? 0) + 1;
      else if (e.type === 'destroyed') organsLost[e.team][e.kind] = (organsLost[e.team][e.kind] ?? 0) + 1;
      else if (e.type === 'grown') {
        m[e.kind] ??= mmss();
      } else if (e.type === 'reject') rejects++;
    }
    world.events.length = 0;
    if (world.tick % 20 === 0) for (const id of [0, 1]) hearts[id] = Math.min(hearts[id], world.buildings.get(world.teams[id].heartId)?.hp ?? 0);
    if (world.tick === Math.round(420 / DT)) at7 = [0, 1].map((id) => Object.values(organsLost[id]).reduce((a, b) => a + b, 0));
    if (world.tick === Math.round(540 / DT)) psy9 = [0, 1].map((id) => +(world.teams[id].psyche / world.teams[id].psycheCap).toFixed(2));
    if (world.tick % Math.round(120 / DT) === 0) snapshot();
  }
  if (world.over || world.tick % Math.round(120 / DT) !== 0) snapshot();

  return {
    seed, biome, a, b,
    lord: world.champion?.phase, face: world.boss?.face, winner: world.winner,
    withered: world.endedBy === 'wither',
    winnerStrain: world.winner < 0 ? 'draw' : [a, b][world.winner],
    duration: +(world.time / 60).toFixed(1),
    firstWave: ais.map((x) => x.debug.army.log.firstWave && Math.round(x.debug.army.log.firstWave)),
    waves: ais.map((x) => x.debug.army.waves),
    tier3, omens: [0, 1].map((t) => world.teams[t].stats.omens ?? 0), psy9, slow,
    heartLow: hearts.map((v) => Math.round(v)), organsAt7: at7, marks, made, lost, organsLost, series, rejects,
    tickMs: +((performance.now() - t0) / world.tick).toFixed(3),
    aiMs: aiMs.map((v) => +(v / world.tick).toFixed(3)),
    aiMaxMs: +aiMax.toFixed(1),
    wallS: +((performance.now() - t0) / 1000).toFixed(1),
  };
}

const clock = (s) => (s == null ? '-' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const list = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || '-';

function print(r) {
  console.log(`\n=== seed ${r.seed} ${r.biome} ${r.a} vs ${r.b}: winner ${r.winnerStrain} at ${r.duration} min (sim ${r.wallS}s, ${r.tickMs} ms/tick, ai ${r.aiMs.join('/')} ms/tick, ai max ${r.aiMaxMs} ms, rejects ${r.rejects})`);
  for (const s of r.series) {
    console.log(`  ${clock(s.t)}`);
    s.teams.forEach((t, i) => {
      const [bio, cal, ich, bri, chi, acid, gel, strand] = t.pool;
      console.log(`    ${[r.a, r.b][i].padEnd(8)} psy ${t.psyche}/${t.cap} creep ${t.creep} heart ${t.heartHp} | army ${list(t.army)}`);
      console.log(`             pool bio ${bio} cal ${cal} ich ${ich} bri ${bri} chi ${chi} acid ${acid} gel ${gel} str ${strand} | delivered ${t.delivered.join('/')}`);
      console.log(`             organs ${list(Object.fromEntries(Object.entries(t.organs).filter(([k]) => !['vein', 'crossvein', 'heart'].includes(k))))} veins ${t.organs.vein ?? 0}`);
    });
  }
  [0, 1].forEach((i) => {
    const m = r.marks[i];
    console.log(`  ${[r.a, r.b][i]}: gizzard ${clock(m.gizzard)} warden ${clock(m.warden)} cortex ${clock(m.cortex)} bilevat ${clock(m.bilevat)} helix ${clock(m.helix)} crucible ${clock(m.crucible)} firstWave ${clock(r.firstWave[i])} waves ${r.waves[i]}`);
    console.log(`     made ${list(r.made[i])} | lost ${list(r.lost[i])} | organs lost ${list(r.organsLost[i])}`);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const o = parseArgs(process.argv.slice(2));
  const results = o.list.map((seed) => duel({ ...o, ...(o.layer >= 0 ? layerOpts(o.layer) : {}), seed }));
  if (o.json) console.log(JSON.stringify(results.length === 1 ? results[0] : results));
  else results.forEach(print);
}
