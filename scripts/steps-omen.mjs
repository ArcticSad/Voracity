// every Omen, up close: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4" --steps=scripts/steps-omen.mjs --name=om
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  for (const id of ['bloom', 'carcass', 'geyser', 'strays', 'salve', 'cyst', 'rain', 'egg']) {
    await page.evaluate((id) => {
      const w = __game.world, o = w.omens; o.active = null; const a = __game.omen(id);
      a.phase = 'open'; a.left = 95; __game.rig?.focus?.(a.x, a.y, true);
      if (id === 'carcass' || id === 'strays') { a.claim = 0.55; a.by = id === 'carcass' ? 0 : 1; for (let i = 0; i < 5; i++) __game.spawn(i % 2, 'skitter', a.x + 2 + i * 0.4, a.y + 1); }
      window.__at = a;
    }, id);
    await sleep(3300);
    await page.evaluate(() => { const g = window.__game; (g.rig ?? g.game?.rig)?.focus(window.__at.x, window.__at.y, true); });
    await sleep(500);
    await shot(id);
  }
};
