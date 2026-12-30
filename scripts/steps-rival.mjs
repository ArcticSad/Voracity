// The rival at home, after some growing: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&rival=errant&skip=9" --steps=scripts/steps-rival.mjs --name=home
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 0.5, null, { timeout: 90000 });
  await page.evaluate(() => { const g = window.__game, w = g.world, r = g.rig ?? g.game.rig, h = w.buildings.get(w.teams[1].heartId); for (const [x, y] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) { const u = g.spawn(0, 'stinger', h.cx + x, h.cy + y); u.maxHp = u.hp = 1e6; } r.focus(h.cx, h.cy, true); r.dist = r.goal = 24; });
  await sleep(2500); await shot('home');
};
