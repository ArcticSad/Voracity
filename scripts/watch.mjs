// Whole battles, drawn in a real browser at eight times speed with an AI on both sides; errors and evolutions noted.
//   node scripts/watch.mjs <name> <query> [seconds]   e.g. node scripts/watch.mjs a "seed=5&law=giants&rival=pale" 55
import { chromium } from 'playwright';
const [name = 'w', query = 'seed=5', secs = '55'] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } }), errors = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 300)));
page.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 500)));
await page.goto(`http://localhost:5199/?quick=1&auto=1&${query}`);
await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 40000 });
const said = new Set(), end = Date.now() + secs * 1000;
let last = {};
while (Date.now() < end) {
  last = await page.evaluate(() => { const g = window.__game.game, w = g.world; g.setSpeed(8); const v = document.querySelector('.voice:not([hidden]) q')?.textContent; return { t: +(w.time / 60).toFixed(1), over: w.over, winner: w.winner, by: w.endedBy, bodies: w.units.size, evolved: w.teams.slice(0, 2).map((t) => t.boons.length), hearts: w.teams.slice(0, 2).map((t) => Math.round(w.buildings.get(t.heartId)?.hp ?? 0)), throes: w.teams.slice(0, 2).map((t) => w.buildings.get(t.heartId)?.throes ?? 0), voice: v, screen: g.state }; });
  if (last.voice) said.add(last.voice);
  if (last.over) { await page.waitForTimeout(4500); break; }
  await page.waitForTimeout(700);
}
await page.screenshot({ path: `shots/watch-${name}.png` });
console.log(name, JSON.stringify(last), '\n  said:', [...said].join(' | '), '\n  errors', errors.length, [...new Set(errors)].slice(0, 4).join('\n'));
await b.close();
