// Steps file: triggers the biome hazard and follows it. For the worm, tracks a point on its line.
export default async ({ page, shot, sleep }) => {
  const W = 'const g=window.__game,w=g.world||g.game.world,r=g.rig||g.game.rig;';
  await page.waitForFunction(() => { const g = window.__game; const w = g?.world || g?.game?.world; return w && w.time > 241; }, null, { timeout: 60000 });
  const look = (s) => page.evaluate(`(()=>{${W}const a=w.hazards.active;if(!a)return null;const l=a.line,c=a.circles?.[0]||a.clouds?.[0];
    if(l)r.focus(l.x0+(l.x1-l.x0)*${s},l.y0+(l.y1-l.y0)*${s});else if(c)r.focus(c.x,c.y);return {phase:a.phase,t:a.t,def:{warn:a.def.warn,strike:a.def.strike}}})()`);
  await page.evaluate(() => { window.__game.reveal(); window.__game.hazard(); });
  await look(0.35); await sleep(2200); await shot('warn');
  for (let i = 0; i < 40; i++) { const a = await look(0.35); if (!a || a.phase === 'strike') break; await sleep(250); }
  for (let i = 0; i < 6; i++) { console.log(JSON.stringify(await look(0.35))); await shot('s' + i); await sleep(500); }
};
