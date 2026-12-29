// Steps file: follows the rival Heart as it dies, one frame every ~700 ms.
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => { const w = window.__game?.game?.world; return w && w.time > 361; }, null, { timeout: 50000 });
  await page.evaluate(() => {
    const g = window.__game.game, w = g.world, h = w.buildings.get(w.teams[1].heartId);
    window.__game.reveal(); g.rig.focus(h.cx, h.cy, true); g.rig.setZoom(38, true);
  });
  await sleep(900);
  await page.evaluate(() => window.__game.win());
  for (let i = 0; i < 6; i++) { await sleep(450); await shot(String(i)); }
};
