// Steps file: finds the densest clash between teams 0 and 1, zooms in and shoots a few frames.
export default async ({ page, shot, sleep }) => {
  const find = () => page.evaluate(() => {
    const g = window.__game, w = g.world || g.game.world, r = g.rig || g.game.rig;
    let best = null, n = -1;
    for (const u of w.units.values()) {
      if (u.team > 1) continue;
      let own = 0, foe = 0;
      for (const v of w.units.values()) if (v.team < 2 && Math.hypot(u.x - v.x, u.y - v.y) < 7) v.team === u.team ? own++ : foe++;
      const s = Math.min(own, foe) * 10 + own + foe;
      if (s > n) { n = s; best = u; }
    }
    if (best) { r.focus(best.x, best.y); }
    return n;
  });
  await page.waitForFunction(() => { const g = window.__game; const w = g?.world || g?.game?.world; return w && w.time > 60; }, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.reveal());
  let n = 0;
  for (let i = 0; i < 25 && n < 60; i++) { n = await find(); await sleep(700); }
  console.log('clash score', n);
  await page.mouse.move(800, 450);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240); await sleep(120); }
  await sleep(900); await find(); await sleep(700);
  await shot('a'); await sleep(900); await shot('b');
  console.log(JSON.stringify(await page.evaluate(() => window.__game.stats())));
};
