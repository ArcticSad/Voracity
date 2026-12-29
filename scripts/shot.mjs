// node scripts/shot.mjs <url> <out.png> [waitMs] [js-to-eval]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [url, out, waitMs = '4000', js] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node scripts/shot.mjs <url> <out.png> [waitMs] [js-to-eval]');
  process.exit(2);
}
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  let errors = 0;
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') { errors++; console.log(`[${m.type()}] ${m.text().slice(0, 1500)}`); }
  });
  page.on('pageerror', (e) => { errors++; console.log(`[pageerror] ${e.message}`); });
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(Number(waitMs));
  if (js) {
    const r = await page.evaluate(js);
    if (r !== undefined) console.log('eval:', JSON.stringify(r));
    await page.waitForTimeout(500);
  }
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out });
  console.log(`saved ${out} (${errors} console errors/warnings)`);
} finally {
  await browser.close();
}
