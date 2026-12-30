// Today's Strand from the title: node scripts/play.mjs "http://localhost:5199/" --steps=scripts/steps-daily.mjs --name=day
export default async ({ page, shot, sleep }) => {
  await page.waitForSelector('.menu .day', { timeout: 60000 });
  await page.click('.menu .day'); await sleep(2500);
  console.log('run', JSON.stringify(await page.evaluate(() => { const r = window.__game.game.run; return { daily: r.daily, strain: r.strain, seed: r.seed, memory: r.memory }; })));
  await shot('planet');
};
