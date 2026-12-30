// Vows: sworn at a stop, about the next battle you win. Kept, they pay; broken, they cost.
//   kept(s)  judged on the battle's own record: {time, hatched, hatchedT3, unitsLost, organsKilled, omens, hungers}
//   show(s)  how it stands, while the battle runs. most: the vow is a limit that can still be broken
// The limits come from measured wins (24 of them): each is met by a quarter to a half without trying.
export const VOW_PRICE = 40;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const v = (id, name, say, key, goal, most, prize, effect) => ({
  id, name, say, prize, effect, most, goal,
  kept: (s) => (most ? (s[key] ?? 0) <= goal : (s[key] ?? 0) >= goal),
  show: (s) => (key === 'time' ? `${clock(s.time ?? 0)} of ${clock(goal)}` : `${Math.floor(s[key] ?? 0)} of ${goal}`),
});
export const VOWS = [
  v('haste', 'Vow of Haste', 'Win within 15 minutes', 'time', 900, true, 'a rare evolution', { rare: 1 }),
  v('mercy', 'Vow of Few Graves', 'Lose no more than 500 bodies', 'unitsLost', 500, true, 'a rare evolution', { rare: 1 }),
  v('listening', 'Vow of Listening', 'Claim 2 Omens', 'omens', 2, false, 'a rare plasmid', { plasmids: 'rare' }),
  v('greatness', 'Vow of Great Shapes', 'Hatch 6 bodies of the third tier', 'hatchedT3', 6, false, 'a rare evolution', { rare: 1 }),
  v('ruin', 'Vow of Ruin', 'Tear down 500 organs and veins', 'organsKilled', 500, false, '70 Codons', { codons: 70 }),
  v('hunger', 'Vow of Hunger', 'Sate 9 Hungers', 'hungers', 9, false, 'a common evolution and 2 vials', { common: 1, vials: 2 }),
  v('restraint', 'Vow of Restraint', 'Hatch no more than 600 bodies', 'hatched', 600, true, 'two common evolutions', { common: 2 }),
];
export const VOW_BY_ID = Object.fromEntries(VOWS.map((x) => [x.id, x]));
export const VOW_REFUSE = { text: 'Swear nothing. Gain 25 Codons.', effect: { codons: 25 } };
export const vowChoice = (x) => ({ text: `${x.say}, and gain ${x.prize}. Break it, and lose ${VOW_PRICE} Codons.`, effect: { vow: x.id } });
