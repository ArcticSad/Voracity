// The last word on a long battle: in the end the weaker Heart withers. Which one that is, as the sim reads it.
import { fmtTime } from './dom.js';

export const warnAt = (world) => world.witherAt - 60;
export const RULE = 'The weaker Heart is the one with the smaller share of its health left. On a tie, the rival\'s.';

/** {mine, weak, you, them} with health in whole percent, or null while a Heart is missing */
export function weaker(world, me) {
  const [a, b] = [me, 1 - me].map((t) => world.buildings.get(world.teams[t].heartId));
  if (!a || !b) return null;
  // the sim lets team 0 wither only when strictly lower: ties go against team 1
  const h = [a.hp / a.maxHp, b.hp / b.maxHp];
  const mine = me === 0 ? h[0] < h[1] : h[0] <= h[1];
  return { mine, you: Math.ceil(h[0] * 100), them: Math.ceil(h[1] * 100) };
}

export const whose = (w) => (w.mine ? 'yours' : "the rival's");

export function markText(world, me) {
  const w = weaker(world, me);
  if (!w || world.time < world.quickenAt) return 'Quickening';
  const when = world.time >= world.witherAt ? 'Withering' : `Withers ${fmtTime(world.witherAt)}`;
  return `${when}: ${whose(w)} (you ${w.you}%, rival ${w.them}%)`;
}
