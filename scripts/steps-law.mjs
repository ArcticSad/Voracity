// The race for Omens on the Listening Ground: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&law=oracle" --steps=scripts/steps-law.mjs --name=law
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 40000 });
  await page.evaluate(() => { const g = window.__game, w = g.world; w.teams[0].stats.omens = 2; w.teams[1].stats.omens = 1; const a = g.omen('bloom'); a.phase = 'open'; a.left = 95; for (let i = 0; i < 5; i++) g.spawn(0, 'ravager', a.x + i * 0.7 - 1.4, a.y); (g.rig ?? g.game?.rig).focus(a.x, a.y, true); });
  await sleep(4500); await shot('race');
  await sleep(7000); await shot('won');
};
