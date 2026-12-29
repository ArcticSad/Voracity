// Steps file: title -> new run -> planet, then one battle won and back to the planet.
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.game?.state || window.__game, null, { timeout: 30000 });
  await sleep(5000);
  await page.evaluate(() => window.__game.game.startRun('choir')); await sleep(4000); await shot('0');
  await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(520, 470, { steps: 8 }); await page.mouse.up(); await sleep(1200); await shot('1');
};
