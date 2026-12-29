// Frame sequence as a contact sheet: node scripts/shot-models.mjs <url> <out.png> [frames] [intervalMs] [cols]
import { chromium } from 'playwright';

const [url, out, frames = '6', gap = '200', cols = '2'] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 800)); });
  page.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await page.goto(url);
  await page.waitForFunction('window.__ready', null, { timeout: 30000 });
  const shots = [];
  for (let i = 0; i < +frames; i++) {
    shots.push((await page.screenshot()).toString('base64'));
    await page.waitForTimeout(+gap);
  }
  const sheet = await browser.newPage({ viewport: { width: 800 * +cols, height: 450 * Math.ceil(shots.length / +cols) } });
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},800px)">${shots.map(s => `<img style="outline:2px solid #000" src="data:image/png;base64,${s}">`).join('')}</body>`);
  await sheet.screenshot({ path: out });
} finally {
  await browser.close();
}
