// The built file, opened with no server: node scripts/play.mjs "file:///<project>/dist/index.html?quick=1&seed=4&law=oracle" --steps=scripts/steps-built.mjs --name=built
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 3, null, { timeout: 45000 });
  await sleep(500); await shot('battle');
  console.log('battle runs from', new URL(page.url()).protocol, await page.evaluate(() => window.__game.world.law));
};
