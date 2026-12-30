// Deeds: things worth remembering, each paid for once in essence. Looked for after every battle.
//   test(d)  d = { won, type, law, endedBy, time, stats, hungers, throes (times your own Heart convulsed), run }
import { BOON_BY_ID, lineages } from './boons.js';

const deed = (id, name, desc, essence, family, art, test) => ({ id, name, desc, essence, family, art, test });
const of = (run, rarity) => run.boons.filter((id) => BOON_BY_ID[id]?.rarity === rarity).length;
const deepest = (run) => Math.max(0, ...Object.values(lineages(run.boons)));
const digested = (d) => d.won && d.type === 'boss';

export const DEEDS = [
  deed('first_meal', 'First Meal', 'Take a region.', 1, 'swarm', ['gnawer', 1], (d) => d.won),
  deed('entrenched', 'Dug Out', 'Defeat an entrenched rival.', 2, 'carapace', ['spine', 3], (d) => d.won && d.type === 'elite'),
  deed('quick_meal', 'Eaten Standing', 'Take a region in under 12 minutes.', 3, 'swarm', ['skitter', 5], (d) => d.won && d.time < 720),
  deed('long_meal', 'The Long Dinner', 'Take a region after 28 minutes or more.', 2, 'bloom', ['mender', 1], (d) => d.won && d.time >= 1680),
  deed('no_waste', 'Nothing Wasted', 'Take a region and lose fewer than 30 bodies.', 3, 'mind', ['weaver', 2], (d) => d.won && d.stats.unitsLost < 30),
  deed('six_giants', 'A Room Full of Giants', 'Hatch 6 Behemoths or Mindreavers in one battle.', 2, 'carapace', ['behemoth', 3], (d) => d.stats.hatchedT3 >= 6),
  deed('slaughter', 'Three Hundred Mouths Closed', 'Kill 300 bodies in one battle.', 2, 'venom', ['ravager', 3], (d) => d.stats.kills >= 300),
  deed('unmaker', 'Unmaker', 'Destroy 80 rival organs and veins in one battle.', 2, 'venom', ['bombard', 2], (d) => d.stats.organsKilled >= 80),
  deed('alpha', 'Only One Alpha', 'Kill a nest\'s Alpha and take the region.', 1, 'swarm', ['alpha', 1], (d) => d.won && d.stats.alphaKills > 0),
  deed('listener', 'It Listened to You', 'Win on the Listening Ground by claiming Omens.', 3, 'mind', ['synapse', 1], (d) => d.won && d.endedBy === 'omens'),
  deed('four_signs', 'Four Signs', 'Claim 4 Omens in one battle.', 2, 'mind', ['cantor', 1], (d) => (d.stats.omens ?? 0) >= 4),
  deed('second_wind', 'It Beats Again', 'Take a region after your own Heart convulsed.', 3, 'bloom', ['heart', 1], (d) => d.won && d.throes > 0),
  deed('last_beat', 'The Last Beat', 'Take a region after your own Heart convulsed twice.', 5, 'bloom', ['heart', 1], (d) => d.won && d.throes > 1),
  deed('sated', 'Sated', 'Sate 9 Hungers in one battle.', 3, 'swarm', ['gizzard', 1], (d) => d.hungers >= 9),
  deed('pure_line', 'Pure Line', 'Carry six evolutions of one lineage.', 2, 'helix', ['helix', 1], (d) => deepest(d.run) >= 6),
  deed('ten_deep', 'Ten Deep', 'Carry ten evolutions of one lineage.', 4, 'helix', ['helix', 2], (d) => deepest(d.run) >= 10),
  deed('all_six', 'One of Everything', 'Carry all six lineages at once.', 1, 'bloom', ['polyp', 3], (d) => Object.keys(lineages(d.run.boons)).length >= 6),
  deed('menagerie', 'Neither One nor the Other', 'Carry 3 Chimeras.', 3, 'helix', ['mindreaver', 1], (d) => of(d.run, 'chimera') >= 3),
  deed('crowned', 'Crowned Thrice', 'Carry 3 apex evolutions.', 3, 'carapace', ['behemoth', 1], (d) => of(d.run, 'apex') >= 3),
  deed('ring_bearer', 'Rings on Every Finger', 'Carry 7 plasmids.', 3, 'mind', ['~orb', 1], (d) => (d.run.plasmids ?? []).length >= 7),
  deed('hoarder', 'Loose Letters', 'Hold 400 Codons.', 2, 'carapace', ['ventricle', 1], (d) => (d.run.codons ?? 0) >= 400),
  deed('oath', 'As Good as Its Word', 'Keep a vow.', 2, 'mind', ['~orb', 1], (d) => d.won && !!d.run.sworn?.kept),
  deed('today', 'Before Anyone Else Woke', 'Devour the planet of the day.', 4, 'bloom', ['helix', 1], (d) => digested(d) && !!d.run.daily),
  deed('champion', 'Second in Command', 'Kill a rival\'s champion.', 2, 'venom', ['ravager', 1], (d) => d.won && d.stats.champions > 0),
  deed('devoured', 'Voracity', 'Digest the First Hunger.', 4, 'swarm', ['behemoth', 3], digested),
  deed('as_choir', 'Sung to Sleep', 'Digest it as the Choir.', 3, 'swarm', ['cantor', 1], (d) => digested(d) && d.run.strain === 'choir'),
  deed('as_bloomkin', 'Overgrown', 'Digest it as the Bloomkin.', 3, 'carapace', ['sower', 1], (d) => digested(d) && d.run.strain === 'bloomkin'),
  deed('as_silence', 'Without a Sound', 'Digest it as the Silence.', 3, 'mind', ['hollow', 1], (d) => digested(d) && d.run.strain === 'silence'),
  deed('as_unwritten', 'Rewritten', 'Digest it as the Unwritten.', 3, 'bloom', ['changeling', 1], (d) => digested(d) && d.run.strain === 'unwritten'),
  deed('as_grafted', 'Whose Hands Are These', 'Digest it as the Grafted.', 3, 'mind', ['stitcher', 1], (d) => digested(d) && d.run.strain === 'grafted'),
  deed('face_mirror', 'Know Thyself', 'Digest the Mirror.', 4, 'helix', ['changeling', 1], (d) => digested(d) && d.face === 'mirror'),
  deed('face_hearts', 'Four Hearts Stilled', 'Digest the Many-Hearted.', 4, 'bloom', ['heart', 3], (d) => digested(d) && d.face === 'hearts'),
  deed('bare_handed', 'Bare Handed', 'Digest it carrying no more than 2 plasmids.', 4, 'venom', ['skitter', 1], (d) => digested(d) && (d.run.plasmids ?? []).length <= 2),
  deed('depth_three', 'Pressure', 'Digest it at Depth 3 or deeper.', 5, 'helix', ['mindreaver', 2], (d) => digested(d) && (d.run.depth ?? 0) >= 3),
  deed('depth_eight', 'The Floor of the World', 'Digest it at Depth 8.', 12, 'helix', ['heart', 1], (d) => digested(d) && (d.run.depth ?? 0) >= 8),
];
export const DEED_BY_ID = Object.fromEntries(DEEDS.map((d) => [d.id, d]));
/** Deeds done in this battle that were not done before. */
export const newDeeds = (done, d) => DEEDS.filter((x) => !done.includes(x.id) && x.test(d));
