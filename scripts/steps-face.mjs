// The end of a run, by its face: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4&face=hearts" --steps=scripts/steps-face.mjs --name=hearts
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game, w = g.world, h = w.buildings.get(w.teams[1].heartId), t = w.lists.lesser[0] ?? h, r = g.rig ?? g.game.rig;
    window.__t = t;
    ['ravager', 'ravager', 'quill', 'behemoth', 'mindreaver', 'behemoth', 'quill', 'stinger'].forEach((k, i) => { const u = g.spawn(0, k, t.cx - 6 + (i % 4) * 0.4, t.cy - 4 + i); });
    for (const u of w.units.values()) if (u.team === 0) u.maxHp = u.hp = 5000;
    r.focus(t.cx, t.cy, true); r.dist = r.goal = 26; w.time = 268;
  });
  await sleep(3500); await shot('near');
  await page.evaluate(() => { const w = window.__game.world, h = w.buildings.get(w.teams[1].heartId); let n = 0; for (const u of w.units.values()) if (u.team === 0 && n++ < 3) u.hp = u.maxHp = 1; if (w.lists.lesser.length) w.lists.lesser[0].hp = 1; else h.hp = h.maxHp * 0.65; w.boss.riseAt &&= w.time + 2; });
  await sleep(4200); await shot('then');
};
