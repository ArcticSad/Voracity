// real mouse: draw a crooked vein, a Shift-straight one and one dragged back; then check what was laid
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.give(3000));
  const n = () => page.evaluate(() => [...__game.world.buildings.values()].filter((b) => b.team === 0 && b.kind === 'vein').length);
  await page.keyboard.press('v'); await sleep(200);
  const drag = async (pts) => { await page.mouse.move(...pts[0]); await page.mouse.down(); for (const p of pts.slice(1)) await page.mouse.move(p[0], p[1], { steps: 12 }); };
  const before = await n();
  await drag([[560, 620], [700, 640], [760, 560], [900, 640]]); await sleep(200); await shot('drag'); await page.mouse.up(); await sleep(900);
  const crooked = await n();
  await page.keyboard.down('Shift'); await drag([[560, 700], [720, 760], [900, 720]]); await sleep(150); await shot('shift'); await page.mouse.up(); await page.keyboard.up('Shift'); await sleep(900);
  const straight = await n();
  await drag([[1000, 500], [1100, 560], [1000, 500]]); await sleep(150); await shot('undo'); await page.mouse.up(); await sleep(900);
  await shot('laid');
  console.log(JSON.stringify({ before, crooked, straight, undone: await n() }));
};
