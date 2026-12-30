// Every lineage mark on some creatures: node scripts/marks.mjs <kind,kind> <mark,mark> [dist] -> shots/marks.png
import { chromium } from 'playwright';
const [kinds, marks, dist = '5'] = process.argv.slice(2), K = kinds.split(','), M = marks.split(',');
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 320, height: 240 } }), shots = {};
await Promise.all(K.map(async (k) => { const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(k, String(e.stack).slice(0, 400))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  for (const m of M) { await p.goto(`http://localhost:5199/dev-models.html?set=marks&kind=${k}&dist=${['behemoth', 'mindreaver'].includes(k) ? dist * 2.1 : dist}&mark=${m === '-' ? '' : encodeURIComponent(m)}`); await p.waitForFunction('window.__ready', null, { timeout: 30000 }); shots[k + m] = (await p.screenshot()).toString('base64'); } }));
const s = await b.newPage({ viewport: { width: 320 * M.length, height: 240 * K.length } });
await s.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${M.length},320px)">${K.flatMap((k) => M.map((m) => `<img src="data:image/png;base64,${shots[k + m]}">`)).join('')}`);
await s.screenshot({ path: 'shots/marks.png' }); await b.close();
