// Stitchers among the fallen: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&strain=grafted" --steps=scripts/steps-stitch.mjs --name=st
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 0.5, null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__game, w = g.world, r = g.rig ?? g.game.rig, h = w.buildings.get(w.teams[0].heartId), x = h.cx + 9, y = h.cy + 6; for (let i = 0; i < 3; i++) g.spawn(0, 'stitcher', x + i * 1.9, y - i * 0.6); g.spawn(0, 'ravager', x - 2, y + 1); r.focus(x + 1.5, y, true); r.dist = r.goal = 11; });
  await sleep(2200); await shot('near');
};
