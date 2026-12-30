// A champion on the march: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&champion=ash_king" --steps=scripts/steps-lord.mjs --name=lord
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 0.5, null, { timeout: 60000 });
  await page.evaluate(() => { const w = window.__game.world; w.champion.at = w.time; });
  await sleep(700);
  await page.evaluate(() => {
    const g = window.__game, w = g.world, u = w.champion.unit, r = g.rig ?? g.game.rig, h = w.buildings.get(w.teams[0].heartId);
    const d = Math.hypot(h.cx - 48, h.cy - 48); u.x = u.px = h.cx + (48 - h.cx) / d * 14; u.y = u.py = h.cy + (48 - h.cy) / d * 14;
    for (let i = 0; i < 8; i++) { const k = g.spawn(0, 'ravager', u.x - 4 + i, u.y - 3.5); k.maxHp = k.hp = 3000; }
    r.focus(u.x, u.y, true); r.dist = r.goal = 20;
  });
  await sleep(2600); await shot('fight');
};
