// Two broods wearing their lineages: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4" --steps=scripts/steps-marks.mjs --name=marks
export default async ({ page, shot }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  await page.evaluate(async () => {
    const { BOONS } = await import('/src/config/boons.js'), g = window.__game, w = g.world, h = w.buildings.get(w.teams[0].heartId);
    for (let j = 0; j < 6; j++) g.spawn(0, j % 2 ? 'ravager' : 'quill', h.cx + 5 + j * 1.3, h.cy + 1 + (j % 3));
    BOONS.filter((b) => b.family === 'bloom' && !b.cross).slice(0, 3).forEach((b) => w.teams[0].boons.push(b.id));
    const r = g.rig ?? g.game.rig; r.focus(h.cx + 7, h.cy + 1, true); r.dist = r.goal = 15;
  });
  await page.waitForTimeout(700); await shot('change');
  await page.evaluate(async () => {
    const { BOONS } = await import('/src/config/boons.js'), g = window.__game, w = g.world;
    const take = (t, f, n) => BOONS.filter((b) => b.family === f && !b.cross).slice(0, n).forEach((b) => w.teams[t].boons.push(b.id));
    w.teams[0].boons.length = 0; take(0, 'carapace', 6); take(0, 'helix', 3); take(1, 'venom', 6); take(1, 'mind', 3);
    const h = w.buildings.get(w.teams[0].heartId);
    ['ravager', 'skitter', 'behemoth', 'quill', 'weaver', 'stinger', 'bombard', 'mindreaver'].forEach((k, i) => { for (const t of [0, 1]) for (let j = 0; j < (k === 'skitter' ? 4 : 2); j++) g.spawn(t, k, h.cx + 6 + i * 1.6, h.cy - 5 + t * 6 + j * 1.3); });
    for (const u of w.units.values()) u.maxHp = u.hp = 9999;
    const r = g.rig ?? g.game.rig; r.focus(h.cx + 12, h.cy, true); r.dist = r.goal = 24;
  });
  await page.waitForTimeout(2500); await shot('field');
  await page.evaluate(() => { const g = window.__game, r = g.rig ?? g.game.rig; r.dist = r.goal = 13; }); await page.waitForTimeout(900); await shot('near');
};
