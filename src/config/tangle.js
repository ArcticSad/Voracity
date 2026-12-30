// The Tangled Strand: a gene whose segments are out of order. A turn takes a stretch of it and puts it back the
// other way round, as chromosomes do. The fewest turns that can mend it is the par.
import { mulberry32 } from '../sim/util.js';

/** `order` with everything from i to j the other way round. */
export const turned = (order, i, j) => {
  const [a, b] = i < j ? [i, j] : [j, i];
  return [...order.slice(0, a), ...order.slice(a, b + 1).reverse(), ...order.slice(b + 1)];
};
export const mended = (order) => order.every((g, i) => g === i);

/** The fewest turns that mend `order`, looking no further than `limit`. */
export function fewestTurns(order, limit = 4) {
  if (mended(order)) return 0;
  let edge = [order];
  const seen = new Set([order.join('')]);
  for (let d = 1; d <= limit; d++) {
    const next = [];
    for (const o of edge) for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) {
      const t = turned(o, i, j), k = t.join('');
      if (seen.has(k)) continue;
      if (mended(t)) return d;
      seen.add(k); next.push(t);
    }
    edge = next;
  }
  return limit + 1;
}

/** A tangle for this seed: longer and worse the farther the run has come. */
export function newTangle(seed, front = 0) {
  const rng = mulberry32((seed ^ 0x54414e47) >>> 0), size = [6, 6, 7, 7, 8, 8][front] ?? 8, want = [2, 2, 3, 3, 3, 3][front] ?? 3;
  for (let tries = 0; ; tries++) {
    let order = Array.from({ length: size }, (_, i) => i);
    for (let k = 0; k < want; k++) {
      const i = Math.floor(rng() * size), span = 1 + Math.floor(rng() * (size - 2));
      order = turned(order, i, (i + span) % size);
    }
    const par = fewestTurns(order, want);
    if (par === want || (tries > 40 && par > 0)) return { order, par, turns: 0 };
  }
}
export const SPARE = 2;

/** What a mended strand is worth, best first: `over` is the turns spent beyond the par. */
export const TANGLE_PRIZES = [
  { over: 0, text: 'Choose one of three rare evolutions', effect: { pick: { what: 'boon', rarity: 'rare' } } },
  { over: 1, text: 'Choose one of three evolutions', effect: { pick: { what: 'boon' } } },
  { over: 2, text: 'A random common evolution', effect: { common: 1 } },
];
export const TANGLE_SCRAP = { text: '30 Codons of loose letters', effect: { codons: 30 } };
/** The prize a tangle stands at now, if it were mended on the next possible turn (or has been). */
export const prizeOf = (t) => (mended(t.order) ? TANGLE_PRIZES[Math.max(0, t.turns - t.par)] ?? TANGLE_SCRAP : TANGLE_SCRAP);
export const spent = (t) => mended(t.order) || t.turns >= t.par + SPARE;
