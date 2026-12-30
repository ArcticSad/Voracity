// How a battle opens: node scripts/play.mjs "http://localhost:5199/?quick=1&face=hearts" --steps=scripts/steps-open.mjs --name=open
export default async ({ page, shot, sleep }) => { await page.waitForFunction(() => window.__game?.world?.time > 0.5, null, { timeout: 60000 }); await sleep(1500); await shot('start'); };
