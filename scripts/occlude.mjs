// Steps file: puts creatures of both teams among the player's organs, plus an unseen rival Hollow, and captures them.
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => { const w = window.__game?.game?.world; return w && w.time > 301; }, null, { timeout: 50000 });
  const r = await page.evaluate(() => {
    const G = window.__game, g = G.game, w = g.world, h = w.buildings.get(w.teams[0].heartId);
    const ids = [];
    for (let i = 0; i < 14; i++) G.spawn(0, i % 2 ? 'skitter' : 'ravager', h.cx - 6 + i, h.cy - 5 + (i % 3));
    for (let i = 0; i < 3; i++) ids.push(G.spawn(1, 'hollow', h.cx + 9 + i, h.cy + 1));
    g.rig.focus(h.cx, h.cy, true); g.rig.setZoom(26, true);
    return ids;
  });
  await sleep(700); await shot('a');
  console.log(JSON.stringify(await page.evaluate((ids) => ids.map((i) => { const u = window.__game.game.world.units.get?.(i); return u && { k: u.kind, x: u.x, y: u.y, hp: u.hp }; }), r)));
};
