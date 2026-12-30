// What a run earns and can buy: walks many random runs. node scripts/economy.mjs [runs] [hungers sated per battle]
import * as R from '../src/meta/run.js';
import { mulberry32 } from '../src/sim/util.js';
const [N = 300, H = 4] = process.argv.slice(2).map(Number);
const at = {}, types = {}; let markets = 0, bought = 0, purse = [], stops = 0, left = [], plas = 0, spentable = [];
for (let s = 1; s <= N; s++) {
  const rng = mulberry32(s), run = R.newRun('choir', s);
  for (let guard = 0; guard < 60 && !run.won; guard++) {
    if (run.reward) { R.claimReward(run, Math.floor(rng() * run.reward.choices.length)); continue; }
    if (run.splice) { delete run.splice; continue; }
    const open = R.available(run); if (!open.length) break;
    const pick = open[Math.floor(rng() * open.length)], n = run.nodes.find((x) => x.id === (pick.id ?? pick));
    types[n.type] = (types[n.type] || 0) + 1;
    R.enterRegion(run, n.id);
    if (R.isFight(n.type)) { R.completeRegion(run, { boons: [...run.boons, ...['quick_clutch', 'pack_gene', 'deep_well'].slice(0, 2)], stats: null, hungers: H }); continue; }
    stops++;
    if (n.type === 'market') {
      markets++; purse.push(run.codons); const stock = R.openMarket(run, n); let b = 0;
      spentable.push(stock.reduce((a, i) => a + R.costOf(run, i.base), 0));
      for (const [i] of stock.entries()) if (R.buy(run, n, i).ok) b++;
      bought += b; left.push(run.codons); R.leaveStop(run, n);
    } else if (n.type === 'tangle') { if (rng() < 0.6) { n.tangle.order.sort((a, b) => a - b); n.tangle.turns = n.tangle.par + Math.floor(rng() * 2); } R.takeTangle(run, n); }
    else if (n.type === 'splice') R.leaveStop(run, n);
    else { const ok = n.choices.map((c, i) => (R.canChoose(run, c).ok ? i : -1)).filter((i) => i >= 0); R.resolveEvent(run, n, ok[Math.floor(rng() * ok.length)]); }
  }
  plas += run.plasmids.length;
}
const avg = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
console.log({ perRun: Object.fromEntries(Object.entries(types).map(([k, v]) => [k, +(v / N).toFixed(2)])), stops: +(stops / N).toFixed(1), marketsPerRun: +(markets / N).toFixed(1), purseAtMarket: avg(purse), wholeStock: avg(spentable), boughtPerMarket: +(bought / markets).toFixed(1), plasmidsAtEnd: +(plas / N).toFixed(1) });
