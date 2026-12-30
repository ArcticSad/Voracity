// A vow: sworn, carried into battle, and settled: node scripts/play.mjs "http://localhost:5199/" --steps=scripts/steps-vow.mjs --name=vow
export default async ({ page, shot, sleep }) => {
  await page.waitForSelector('.menu .day', { timeout: 60000 }); await page.click('.menu .day'); await sleep(1200);
  await page.evaluate(async () => {
    const g = window.__game.game, { VOWS, VOW_REFUSE, vowChoice } = await import('/src/config/vows.js');
    g.run.reward = { id: 'tale', name: 'The Listening Stone', label: 'A vow', event: { id: 'vow', art: 'eye', title: 'The Old Witness', text: 'It has no use for you, but it likes to be told things and then watch. Say what you will do in the next battle you win.' }, choices: [vowChoice(VOWS[2]), vowChoice(VOWS[0]), vowChoice(VOWS[4]), VOW_REFUSE] };
    g.ui.show(...g.nextPage());
  });
  await sleep(1500); await shot('page'); await page.click('.choice >> nth=0'); await sleep(900);
  console.log('sworn', await page.evaluate(() => window.__game.game.run.vow));
  await page.evaluate(() => { const g = window.__game.game, n = g.run.nodes.find((x) => x.layer === 0); (g.enterRegion ?? g.enter ?? g.descend).call(g, n.id); });
  await page.waitForFunction(() => window.__game?.game?.world?.time > 1, null, { timeout: 60000 }); await sleep(800); await shot('battle');
  await page.evaluate(() => { const g = window.__game.game, w = g.world; w.teams[0].stats.omens = 2; }); await sleep(900); await shot('kept');
  await page.evaluate(() => { const w = window.__game.game.world, h = w.buildings.get(w.teams[1].heartId); w.over = true; w.winner = 0; });
  await sleep(6000); await shot('result');
  console.log('result', await page.evaluate(() => JSON.stringify([window.__game.game.run.sworn, window.__game.game.run.vow ?? null])));
};
