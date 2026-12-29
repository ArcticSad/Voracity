// An honest playthrough with mouse and keyboard only, in resumable chunks.
//   node scripts/campaign.mjs serve [url]   keeps a browser open (run it in the background)
//   node scripts/campaign.mjs play [sec]    lets the player (play-bot.mjs) play, then pauses
//   node scripts/campaign.mjs call <name>   one scripted move from play-bot.mjs (begin, next, ...)
//   node scripts/campaign.mjs stop
import { createServer } from 'node:http';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PORT = 5333;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [cmd = 'play', arg] = process.argv.slice(2);

if (cmd !== 'serve') {
  const r = await fetch(`http://127.0.0.1:${PORT}/${cmd === 'call' ? arg : cmd}?arg=${encodeURIComponent((cmd === 'call' ? process.argv[4] : arg) ?? '')}`).catch((e) => ({ text: async () => `no player running: ${e.message}` }));
  console.log(await r.text());
} else {
  const { chromium } = await import('playwright');
  const shots = resolve(root, 'shots');
  mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e.message).slice(0, 600)));
  // others keep editing the project: a hot reload must not throw the battle away
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(arg || 'http://localhost:5210/', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__game?.game.state === 'title' && window.__game.game.session && !window.__game.game.loading, null, { timeout: 90000 });

  const mem = {};
  let lines = [], shotNo = 0, busy = false;
  const ctx = {
    page, mem,
    log: (s) => lines.push(s),
    async shot(label) { const path = resolve(shots, `c-${String(++shotNo).padStart(2, '0')}-${label}.png`); await page.screenshot({ path }); lines.push('shot ' + path); },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const name = url.pathname.slice(1), a = url.searchParams.get('arg');
    if (name === 'stop') { res.end('stopped'); await browser.close(); server.close(); return; }
    if (busy) { res.end('busy'); return; }
    busy = true;
    lines = [];
    try {
      const file = resolve(root, 'scripts/play-bot.mjs');
      const bot = await import(`${pathToFileURL(file).href}?v=${statSync(file).mtimeMs}`);
      if (name === 'play') await bot.play(ctx, Number(a) || 45);
      else if (name === 'eval') lines.push(JSON.stringify(await page.evaluate(a)));
      else await bot[name](ctx, a);
    } catch (e) { lines.push('bot: ' + (e.stack || e.message)); }
    if (errors.length) lines.push('page errors: ' + [...new Set(errors)].splice(0, 8).join(' | '));
    errors.length = 0;
    busy = false;
    res.end(lines.join('\n'));
  });
  server.listen(PORT, '127.0.0.1', () => console.log('player ready'));
}
