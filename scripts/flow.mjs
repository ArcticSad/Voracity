// Clicks through whole runs in a real browser: every page of a run by mouse, battles won by the debug switch.
//   node scripts/flow.mjs [url] [seed-ish label]
import { chromium } from 'playwright';
const [url = 'http://localhost:5199/', label = 'a'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [], seen = {}, t0 = Date.now(), log = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 600)));
await page.addInitScript(() => localStorage.getItem('voracity.meta') || localStorage.setItem('voracity.meta', JSON.stringify({ runs: 3, wins: 0, regions: 9, bestLayer: 5, essence: 24, memory: ['bloomkin', 'silence', 'birthright', 'reroll1', 'banish'] })));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('.screen.title'), null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.click('.title button.primary');
await page.waitForSelector('.strain'); await page.click('.strain:not(.locked)');
const state = () => page.evaluate(() => ({ s: window.__game.game.state, k: document.querySelector('.screens > .screen')?.className ?? '', layer: window.__game.game.run?.layer, front: window.__game.game.run?.front, codons: window.__game.game.run?.codons, boons: window.__game.game.run?.boons.length, picking: !!document.querySelector('.boons .gene'), battle: !!window.__game.game.session && !!window.__game.world && !document.querySelector('.screens > .screen'), loading: window.__game.game.loading }));
let last = '', stuck = 0, bought = 0;
while (Date.now() - t0 < 100000) {
  const st = await state(), k = st.k.replace('screen', '').trim().split(' ')[0] || 'battle';
  const sig = JSON.stringify([k, st.layer, st.codons, st.boons]);
  if (sig === last) { if (++stuck > 60) { log.push('STUCK ' + sig); await page.screenshot({ path: `shots/flow-${label}-stuck.png` }); break; } } else { stuck = 0; if (!seen[k]) await page.waitForTimeout(500).then(() => page.screenshot({ path: `shots/flow-${label}-${k}.png` })); seen[k] = (seen[k] || 0) + 1; }
  last = sig;
  if (st.loading) { await page.waitForTimeout(200); continue; }
  try {
    if (k === 'planet') { await page.waitForTimeout(250); await page.click('button.node.open', { timeout: 3000, force: true }); await page.waitForTimeout(500); }
    else if (k === 'event') await page.click('.choice:not(.cannot), .event .gene', { timeout: 2000 });
    else if (k === 'market') {
      const can = await page.$('.market .gene:not([aria-disabled])');
      if (can && bought++ < 4) await can.click(); else { bought = 0; await page.click('.market .act.primary'); }
    } else if (k === 'tangle') {
      const seg = await page.$$('.tangle .seg:not([disabled])');
      if (seg.length && !seen.turned) { seen.turned = 1; await seg[1].click(); await seg[4].click(); await page.waitForTimeout(600); } else { delete seen.turned; await page.click('.tangle .act.primary'); }
    } else if (k === 'bed') {
      const mates = await page.$$('.bed .mate:not(.on)'), go = await page.$('.bed .act.primary:not([disabled])');
      if (!go && mates.length > 1) { await mates[0].click(); await page.click('.bed .mate:not(.on)'); } else if (go) await go.click(); else await page.click('.bed .stall-row .act:not(.primary)');
    } else if (k === 'echoes') {
      const cell = await page.$$('.echoes .cell:not([disabled]):not(.up)');
      if (cell.length > 1) { await cell[0].click(); await cell[1].click(); await page.waitForTimeout(1300); } else await page.click('.echoes .act.primary');
    } else if (k === 'splice') {
      const can = !seen.cut && await page.$('.splice .gene:not([aria-disabled])');
      if (can) { seen.cut = 1; await can.click(); } else { delete seen.cut; await page.click('.splice .act.primary'); }
    } else if (k === 'result') await page.click('.result button.primary', { timeout: 2000 });
    else if (/runEnd|run-end|end|victory/i.test(k)) { log.push('END ' + st.k); break; }
    else if (k === 'title') { log.push('back at title'); break; }
    else if (k === 'battle') {
      if (st.battle) { await page.waitForTimeout(500); if (st.picking) await page.keyboard.press('1'); else await page.evaluate(() => window.__game.win()); await page.waitForTimeout(500); }
      else await page.waitForTimeout(200);
    } else { log.push('unknown page ' + k); await page.click('button.primary', { timeout: 1000 }); }
  } catch (e) { log.push(`${k}: ${e.message.split('\n')[0].slice(0, 160)}`); await page.waitForTimeout(200); }
}
await page.screenshot({ path: `shots/flow-${label}-last.png` });
console.log(label, JSON.stringify(seen), JSON.stringify(await state()), '\n', [...new Set(log)].slice(0, 12).join('\n '), '\nerrors', errors.length, [...new Set(errors)].slice(0, 5).join('\n'));
await browser.close();
