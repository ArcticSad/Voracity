// The memory page and a market with something to sell: node scripts/play.mjs "http://localhost:5199/" --steps=scripts/steps-road.mjs --name=road
export default async ({ page, shot, sleep }) => {
  await page.waitForSelector('.menu .mem', { timeout: 60000 }); await page.click('.menu .mem'); await sleep(2200); await shot('memory');
  await page.evaluate(() => window.__game.game.ui.show('title')); await sleep(600); await page.click('.menu .day'); await sleep(1200);
  await page.evaluate(() => { const g = window.__game.game; g.run.plasmids = ['amber_bead', 'old_tooth', 'marrow_key']; g.run.codons = 300; g.ui.show('market', { id: 'x', type: 'market', name: 'The Barter Pool', seed: 9 }); });
  await sleep(1500); await page.evaluate(() => document.querySelector('.s-sell')?.scrollIntoView({ block: 'end' })); await sleep(500); await shot('sell');
  await page.click('.sell >> nth=1'); await sleep(500); await shot('sold');
  console.log(await page.evaluate(() => JSON.stringify([window.__game.game.run.plasmids, window.__game.game.run.codons])));
};
