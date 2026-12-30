// world genetics close-ups: the strains' own colours in the creep, the strands on organs, the bands on backs
export default async ({ page, shot, sleep }) => {
  await page.waitForFunction(() => window.__game?.world?.time > 1, null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__game; g.reveal(); g.skipTo?.(6); });
  await sleep(2000);
  for (const t of [0, 1]) {
    await page.evaluate((team) => { const w = __game.world, h = [...w.buildings.values()].find((b) => b.kind === 'heart' && b.team === team); let i = 0; const s = h.cx < w.w / 2 ? 1 : 1; for (const k of ['skitter', 'quill', 'ravager', 'stinger', 'prowler', 'behemoth', 'warden', 'bombard']) for (let n = 0; n < 2; n++) { try { __game.spawn(team, k, h.cx + 3 + (i % 5) * 1.5, h.cy + 5 + Math.floor(i / 5) * 1.6); } catch { /* not a body of this strain */ } i++; } (__game.rig || __game.game.rig).focus(h.cx + 5, h.cy + 5); }, t);
    await sleep(1300); await shot(`mid${t}`);
    await page.mouse.move(800, 450);
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -240); await sleep(100); }
    await sleep(1000); await shot(`near${t}`);
    for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 240); await sleep(60); }
  }
};
