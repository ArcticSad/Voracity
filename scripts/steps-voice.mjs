// The rival speaks, and the guide explains the throes: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&rival=glass" --steps=scripts/steps-voice.mjs --name=vo
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 6, null, { timeout: 45000 });
  await shot('arrive');
  await page.evaluate(() => { const g = window.__game, w = g.world, h = w.buildings.get(w.teams[1].heartId); for (let i = 0; i < 6; i++) g.spawn(0, 'ravager', h.cx - 6, h.cy - 3 + i); g.spawn(0, 'behemoth', h.cx + 6, h.cy); (g.rig ?? g.game?.rig).focus(h.cx, h.cy, true); h.hp = h.maxHp * 0.6; });
  await sleep(1500); await shot('throes');
  await page.evaluate(() => window.__game.win()); await sleep(3500); await shot('end');
};
