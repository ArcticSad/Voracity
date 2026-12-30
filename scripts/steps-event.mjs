// One encounter, opened and its first choice taken: node scripts/play.mjs "http://localhost:5199/" --steps=scripts/steps-event.mjs --name=ev
export default async ({ page, shot, sleep }) => {
  await page.waitForSelector('.menu .day', { timeout: 60000 }); await page.click('.menu .day'); await sleep(1500);
  for (const id of ['rehearsal', 'errata', 'dare', 'collector', 'quiet_ground']) {
    await page.evaluate(async (id) => {
      const g = window.__game.game, { EVENT_BY_ID } = await import('/src/config/events.js'), ev = EVENT_BY_ID[id];
      delete g.run.splice; g.run.codons = 200; if (!g.run.boons.length) g.run.boons.push('thick_hide');
      g.run.reward = { id: 'tale', event: { id, art: ev.art, title: ev.title, text: ev.text }, choices: ev.choices }; g.ui.show(...g.nextPage());
    }, id);
    await sleep(1500); await shot(id);
    await page.click('.screen button:not([aria-disabled]) >> nth=0', { timeout: 3000 }).catch((e) => console.log('click', id, e.message.slice(0, 80)));
    await sleep(1200); await shot(id + '-after');
  }
};
