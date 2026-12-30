// Contact sheets of every card in the game, small: node scripts/cards.mjs [kinds, e.g. plasmid,vial]
import { chromium } from 'playwright';
const kinds = (process.argv[2] || 'boon,plasmid,vial').split(',');
const url = 'http://localhost:5199/dev-art.html?set=none';
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1560, height: 900 } });
let errors = 0;
p.on('console', (m) => { if (m.type() !== 'log' && m.type() !== 'debug') { errors++; console.log(m.type(), m.text().slice(0, 300)); } });
p.on('pageerror', (e) => { errors++; console.log(e.stack.slice(0, 500)); });
await p.goto(url); await p.waitForTimeout(1500);
const sheets = await p.evaluate(async (kinds) => {
  const { plateFor, subjectOf } = await import('/src/ui/genecard.js');
  const { BOONS } = await import('/src/config/boons.js'); const { PLASMIDS, VIALS } = await import('/src/config/plasmids.js');
  const all = [...(Array.isArray(BOONS) ? BOONS : Object.values(BOONS)).map((x) => ['boon', x]), ...PLASMIDS.map((x) => ['plasmid', x]), ...VIALS.map((x) => ['vial', x])].filter(([k]) => kinds.includes(k));
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;background:#0b0508;color:#eee;font:11px sans-serif;display:grid;grid-template-columns:repeat(12,130px);overflow:auto;height:auto';
  const t = performance.now(); let blank = [];
  for (const [k, x] of all) { const src = plateFor(k, x.id); if (!src) blank.push(x.id); const d = document.createElement('div'); d.innerHTML = `<img src="${src}" width=128 height=106><br>${x.name}<br><span style="color:#997">${subjectOf(x).join(' ')}</span>`; document.body.append(d); await 0; }
  return { n: all.length, ms: Math.round(performance.now() - t), blank };
}, kinds);
console.log(JSON.stringify(sheets), 'errors', errors);
await p.waitForTimeout(500);
await p.screenshot({ path: 'shots/cards-all.png', fullPage: true });
await b.close();
