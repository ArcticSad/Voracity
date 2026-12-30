// The rival Heart's throes, up close: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4" --steps=scripts/steps-throes.mjs --name=th
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 40000 });
  await page.evaluate(() => {
    const g = window.__game, w = g.world, h = w.buildings.get(w.teams[1].heartId);
    window.__h = h; w.time = 700;
    for (let i = 0; i < 9; i++) g.spawn(0, i % 3 ? 'ravager' : 'behemoth', h.cx - 6 - (i % 3), h.cy - 4 + i);
    (g.rig ?? g.game?.rig).focus(h.cx - 2, h.cy, true);
  });
  await sleep(2500);
  await page.evaluate(() => { window.__h.hp = window.__h.maxHp * 0.6; });
  await sleep(450); await shot('burst');
  await sleep(3500); await shot('after');
};
