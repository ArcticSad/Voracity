// Some evolution cards as a choice: node scripts/play.mjs "http://localhost:5199/?cards=a,b,c" --steps=scripts/steps-cards.mjs --name=cards
export default async ({ page, shot, sleep }) => {
  await page.waitForSelector('.menu .day', { timeout: 60000 }); await page.click('.menu .day'); await sleep(1200);
  const ids = (await page.evaluate(() => new URLSearchParams(location.search).get('cards'))).split(',');
  for (let i = 0; i < ids.length; i += 4) {
    await page.evaluate((four) => { const g = window.__game.game; delete g.run.reward; g.run.boons = four; g.run.splice = { op: 'excise', uses: 1 }; g.ui.show(...g.nextPage()); }, ids.slice(i, i + 4));
    await sleep(1800); await shot('c' + i / 4);
  }
};
