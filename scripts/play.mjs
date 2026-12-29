// Headless playtest driver.
//   node scripts/play.mjs [url] [--at=2,8] [--eval="5:window.__game.win()"] [--steps=file.mjs] [--name=run]
// A steps file exports `default async ({ page, shot, sleep }) => {}` for real mouse and keyboard input.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k) => args.filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3));
const url = args.find((a) => !a.startsWith('--')) || 'http://localhost:5199/';
const name = opt('name')[0] || 'play';
const shots = resolve(root, 'shots');
mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 500)}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.stack || e.message).slice(0, 900)}`));

const shot = async (label) => {
  const path = resolve(shots, `${name}-${label}.png`);
  await page.screenshot({ path });
  console.log('shot', path);
};

try {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  const start = Date.now();
  const timeline = [
    ...opt('at').flatMap((s) => s.split(',')).map((t) => ({ t: +t, run: () => shot(`${t}s`) })),
    ...opt('eval').map((s) => {
      const i = s.indexOf(':');
      return { t: +s.slice(0, i), run: async () => console.log('eval', JSON.stringify(await page.evaluate(s.slice(i + 1)))) };
    }),
  ].sort((a, b) => a.t - b.t);
  for (const step of timeline) {
    await sleep(Math.max(0, step.t * 1000 - (Date.now() - start)));
    await step.run();
  }
  for (const file of opt('steps')) {
    const mod = await import(pathToFileURL(resolve(file)).href);
    await mod.default({ page, shot, sleep });
  }
} catch (e) {
  errors.push(`driver: ${e.stack || e.message}`);
  await shot('failure').catch(() => {});
} finally {
  console.log(`--- ${errors.length} console errors/warnings ---`);
  for (const e of [...new Set(errors)].slice(0, 30)) console.log(e);
  await browser.close();
}
