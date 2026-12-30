// Champions: one named, oversized body that some rivals raise and send for your Heart. Known before you descend.
//   kind  whose shape it wears     gift  what it does besides (see sim/champion.js)
const ch = (id, name, kind, gift, line, desc) => ({ id, name, kind, gift, line, desc });

export const CHAMPIONS = [
  ch('ninth_wall', 'The Ninth Wall', 'ravager', 'plated', 'The other eight are behind it.', 'Takes 30% less damage.'),
  ch('mother_ninety', 'Mother of Ninety', 'behemoth', 'mother', 'She is still counting.', 'Drops 2 Skitters every 9 seconds.'),
  ch('slow_fire', 'The Slow Fire', 'bombard', 'burning', 'It has never once been in a hurry.', 'Your bodies within 3 tiles burn for 7 health a second.'),
  ch('unfinished', 'The Unfinished One', 'ravager', 'mending', 'Whatever you take off, it was going to replace.', 'Regrows 1% of its health a second.'),
  ch('kind_word', 'A Kind Word', 'mindreaver', 'hush', 'It says it to each of you separately.', 'Your bodies within 5 tiles move 40% slower.'),
  ch('the_question', 'The Question', 'quill', 'mother', 'There is only one, and it keeps asking.', 'Drops 2 Skitters every 9 seconds.'),
  ch('ash_king', 'King of the Ash', 'behemoth', 'burning', 'Nobody crowned it. Nobody was left.', 'Your bodies within 3 tiles burn for 7 health a second.'),
  ch('old_patience', 'Old Patience', 'spitjaw', 'mending', 'It was here before the rival was. It chose a side.', 'Regrows 1% of its health a second.'),
];
export const CHAMPION_BY_ID = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]));
/** size: how much larger it stands. dmg: how much harder it hits. at/jitter: when it rises. prize: Codons for killing it. */
export const CHAMPION = { size: { ravager: 2.3, quill: 3, spitjaw: 2.3, bombard: 2.1, mindreaver: 1.8, behemoth: 1.6 }, dmg: 1.6, at: 500, jitter: 100, hp: 1100, hpFront: 380, prize: 40, plated: 0.7, burn: 7, burnR: 3, hushR: 5, mend: 0.01, litter: 9 };
