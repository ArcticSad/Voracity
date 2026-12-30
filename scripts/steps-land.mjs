// The middle of a map with the fog lifted, then its hazard: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&biome=reef" --steps=scripts/steps-land.mjs --name=reef
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 0.5, null, { timeout: 60000 });
  const spot = await page.evaluate(() => {
    const g = window.__game, w = g.world, r = g.rig ?? g.game.rig, count = (x, y) => w.map.props.filter((p) => /coil|cocoon|fan/.test(p.type) && Math.hypot(p.x - x, p.y - y) < 9).length;
    const best = [...w.map.props].filter((p) => Math.hypot(p.x - 48, p.y - 48) < 30).sort((a, b) => count(b.x, b.y) - count(a.x, a.y))[0];
    window.__best = best; for (let i = 0; i < 6; i++) { const u = g.spawn(0, i % 2 ? 'stinger' : 'ravager', best.x - 5 + i * 2, best.y + 3); }
    for (const u of w.units.values()) if (u.team === 0) u.maxHp = u.hp = 5000;
    r.focus(best.x, best.y, true); r.dist = r.goal = 22; return { ...best, n: count(best.x, best.y) };
  });
  console.log(JSON.stringify(spot)); await sleep(2500); await shot('land');
  await page.evaluate(() => { const g = window.__game, w = g.world; w.hazards.next = w.time; });
  await sleep(500);
  await page.evaluate(() => { const g = window.__game, w = g.world, c = w.hazards.active?.circles?.[0], r = g.rig ?? g.game.rig; if (c) { r.focus(c.x, c.y, true); for (let i = 0; i < 5; i++) { const u = g.spawn(0, 'ravager', c.x - 2 + i, c.y); } } });
  await sleep(3300); await shot('hazard');
};
