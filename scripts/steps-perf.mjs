// Frame times in a crowded fight, before, during and after a last brood: node scripts/play.mjs "http://localhost:5199/?quick=1&seed=4" --steps=scripts/steps-perf.mjs --name=perf
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 40000 });
  const measure = (label, ms) => page.evaluate(([label, ms]) => new Promise((done) => {
    const t = []; let last = performance.now(); const end = last + ms;
    const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done(`${label}: median ${t[t.length >> 1].toFixed(1)} p95 ${t[Math.floor(t.length * 0.95)].toFixed(1)} worst ${t.at(-1).toFixed(0)} ms over ${t.length} frames, ${window.__game.world.units.size} bodies`); } };
    requestAnimationFrame(f);
  }), [label, ms]);
  console.log(await measure('quiet', 3000));
  await page.evaluate(() => {
    const g = window.__game, w = g.world, h = w.buildings.get(w.teams[1].heartId), kinds = ['ravager', 'skitter', 'quill', 'skitter', 'behemoth', 'quill', 'skitter', 'stinger'];
    window.__h = h; w.time = 800; h.hp = h.maxHp;
    for (let i = 0; i < 90; i++) g.spawn(0, kinds[i % 8], h.cx - 7 - (i % 9), h.cy - 5 + Math.floor(i / 9));
    for (let i = 0; i < 50; i++) g.spawn(1, kinds[i % 8], h.cx - 3 + (i % 9) * 0.7, h.cy - 5 + Math.floor(i / 9));
    (g.rig ?? g.game?.rig).focus(h.cx - 4, h.cy, true);
  });
  console.log(await measure('fight', 5000));
  await page.evaluate(() => { window.__h.hp = window.__h.maxHp * 0.6; });
  console.log(await measure('throes', 5000));
  await shot('fight');
};
