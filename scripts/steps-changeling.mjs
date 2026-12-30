// Changelings with 0, 5 and 10 pages among their kin: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&strain=unwritten" --steps=scripts/steps-changeling.mjs --name=ch
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game, w = g.world, h = w.buildings.get(w.teams[0].heartId), x = h.cx + 7, y = h.cy;
    window.__ids = [0, 5, 10].map((n, i) => { const id = g.spawn(0, 'changeling', x + i * 1.9, y - 1 + i * 0.5), u = w.units.get(id?.id ?? id); if (n && u) u.pages = n; return u?.id; });
    g.spawn(0, 'ravager', x + 1, y + 2.4); g.spawn(0, 'skitter', x + 3, y + 2.6);
    window.__at = { x: x + 2, y };
  });
  await sleep(2600);
  await page.evaluate(() => { const g = window.__game, r = g.rig ?? g.game?.rig; r.focus(window.__at.x, window.__at.y, true); if (r.dist) r.dist = r.goal = 16; const s = (g.game ?? g).selection; s.clear(); s.add(window.__ids[2]); });
  await sleep(900);
  await shot('kin');
};
