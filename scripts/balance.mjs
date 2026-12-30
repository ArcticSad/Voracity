// Win rates and pacing per front: node scripts/balance.mjs --layers 0,2,5 --games 6 --from 1 [--procs 6]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { UNITS } from '../src/config/units.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const layers = String(arg('layers', '0,1,2,3,4,5')).split(',').map(Number), games = +arg('games', 4), from = +arg('from', 1), procs = +arg('procs', 6);
const script = fileURLToPath(new URL('./duel.mjs', import.meta.url));
const mine = String(arg('strains', 'choir,bloomkin,silence,unwritten,grafted')).split(','), theirs = String(arg('rivals', 'rot,glass,pale,errant')).split(','), biomes = String(arg('biomes', 'dunes,fungal,caldera,redmarsh,boneflats,reef,archive')).split(',');
const jobs = layers.flatMap((l) => Array.from({ length: games }, (_, i) => ({ l, seed: from + i + l * 100, i })));
const out = [];
const one = (j) => new Promise((ok) => {
  const p = spawn(process.execPath, [script, '--seeds', j.seed, '--layer', j.l, ...(arg('law', '') ? ['--law', arg('law', '')] : []), ...(process.argv.includes('--lords') ? ['--lords'] : []), '--proxy', '--json', '--minutes', arg('minutes', 36), '--a', mine[j.i % mine.length], '--b', j.l === 5 ? 'hunger' : theirs[(j.i + j.l + (j.i >> 2)) % theirs.length], '--biome', biomes[(j.i + j.l) % 5]].map(String));
  let s = '', err = '';
  p.stdout.on('data', (d) => (s += d)); p.stderr.on('data', (d) => (err += d));
  p.on('close', () => { try { out.push({ l: j.l, ...JSON.parse(s) }); } catch { console.log('failed', j, err.slice(0, 300)); } ok(); });
});
await Promise.all(Array.from({ length: procs }, async () => { while (jobs.length) await one(jobs.shift()); }));
const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const min = (s) => (s == null ? '-' : (s / 60).toFixed(1));
if (layers.includes(5)) for (const f of ['maw', 'mirror', 'hearts']) {
  const g = out.filter((r) => r.l === 5 && r.face === f), d = g.map((r) => +(r.duration / (r.duration > 90 ? 60 : 1)).toFixed(1)).sort((a, b) => a - b);
  if (g.length) console.log(`  face ${f}: win ${g.filter((r) => r.winner === 0).length} of ${g.length}, minutes ${d.join(' ')}`);
}
if (process.argv.includes('--lords')) console.log('  champions', JSON.stringify(out.reduce((o, r) => ((o[r.lord] = (o[r.lord] ?? 0) + 1), o), {})));
for (const l of layers) {
  const g = out.filter((r) => r.l === l);
  if (!g.length) continue;
  const n = (f) => g.filter(f).length, d = g.map((r) => r.duration).sort((a, b) => a - b);
  const t2 = (i) => med(g.map((r) => { const m = r.made[i], w = (k) => m[k] * UNITS[k].psyche, all = Object.keys(m).reduce((a, k) => a + w(k), 0) || 1; return 100 * (all - (m.skitter ?? 0) - (m.quill ?? 0)) / all; }));
  const org = (i, k) => min(med(g.map((r) => r.marks[i][k])));
  console.log(`L${l} n${g.length} win ${n((r) => r.winner === 0)} loss ${n((r) => r.winner === 1)} wither ${n((r) => r.withered)} | min ${d[0]} med ${med(d)} max ${d.at(-1)} | T3 by ${min(med(g.map((r) => r.tier3[0])))}(${n((r) => r.tier3[0])})/${min(med(g.map((r) => r.tier3[1])))}(${n((r) => r.tier3[1])}) | evolved bodies ${Math.round(t2(0))}%/${Math.round(t2(1))}% | den ${org(0, 'warden')} cortex ${org(0, 'cortex')} helix ${org(0, 'helix')} | heartLow ${med(g.map((r) => r.heartLow[0]))}/${med(g.map((r) => r.heartLow[1]))} waves ${med(g.map((r) => r.waves[1]))} omens ${(g.reduce((a, r) => a + r.omens[0], 0) / g.length).toFixed(1)}/${(g.reduce((a, r) => a + r.omens[1], 0) / g.length).toFixed(1)}`);
}
