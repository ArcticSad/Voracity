// Mends a tangled strand with real clicks: node scripts/play.mjs http://localhost:5199/ --steps=scripts/steps-tangle.mjs --name=tg
export default async ({ page, shot, sleep }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForFunction(() => window.__game?.game?.ui, null, { timeout: 40000 });
  await page.evaluate(async () => {
    const m = await import('/src/config/tangle.js'), g = window.__game.game;
    const node = { id: 't9', name: 'The Knotted Gene', type: 'tangle', seed: 9, tangle: { order: [0, 3, 2, 1, 5, 4], par: m.fewestTurns([0, 3, 2, 1, 5, 4]), turns: 0 } };
    g.tangle = (n, i, j) => { if (i == null) return null; n.tangle.order = m.turned(n.tangle.order, i, j); n.tangle.turns++; return true; };
    window.__node = node; g.ui.show('tangle', node);
  });
  await sleep(1200);
  const seg = await page.$$('.tangle .seg');
  await seg[3].click(); await seg[1].hover(); await sleep(150); await shot('held');
  await seg[1].click(); await sleep(700);
  await seg[5].click(); await seg[4].click(); await sleep(700);
  console.log('state', await page.evaluate(() => JSON.stringify(window.__node.tangle)), await page.textContent('.tangle .turns'));
  await shot('mended');
};
