// Hungers. A battle asks nine things of a brood, one from each course, roughly in the order they can be
// answered: the first within two minutes, the last near the end. Which of a course it asks is the region's own.
// stat/res refer to team.stats. Array stats (delivered, produced) use `res`.
import { mulberry32 } from '../sim/util.js';
const m = (course, id, name, desc, stat, goal, res) => ({ course, id, name, desc, stat, goal, ...(res && { res }) });

export const MILESTONES = [
  m(0, 'first_feeding', 'First Feeding', 'Deliver 200 biomass to the Heart.', 'delivered', 200, 'biomass'),

  m(1, 'bone_and_shell', 'Bone and Shell', 'Make 40 chitin.', 'produced', 40, 'chitin'),
  m(1, 'stone_hunger', 'Stone Hunger', 'Deliver 500 calcite.', 'delivered', 500, 'calcite'),

  m(2, 'spreading_stain', 'Spreading Stain', 'Cover 1100 tiles in creep.', 'creepTiles', 1100),
  m(2, 'deep_thirst', 'Deep Thirst', 'Deliver 80 ichor.', 'delivered', 80, 'ichor'),
  m(2, 'first_thought', 'First Thought', 'Make 30 neurogel.', 'produced', 30, 'neurogel'),

  m(3, 'first_blood', 'First Blood', 'Make 40 kills.', 'kills', 40),
  m(3, 'crown_eater', 'Crown Eater', 'Kill an Alpha.', 'alphaKills', 1),

  m(4, 'swarm_wakes', 'The Swarm Wakes', 'Hatch 180 bodies.', 'hatched', 180),
  m(4, 'the_long_table', 'The Long Table', 'Deliver 3500 biomass to the Heart.', 'delivered', 3500, 'biomass'),

  m(5, 'trespasser', 'Trespasser', 'Destroy 40 rival organs.', 'organsKilled', 40),
  m(5, 'drinking_deep', 'Drinking Deep', 'Deliver 320 ichor.', 'delivered', 320, 'ichor'),

  m(6, 'burning_gut', 'Burning Gut', 'Make 60 bile.', 'produced', 60, 'acid'),
  m(6, 'the_long_thought', 'The Long Thought', 'Make 180 neurogel.', 'produced', 180, 'neurogel'),
  m(6, 'plate_on_plate', 'Plate upon Plate', 'Make 700 chitin.', 'produced', 700, 'chitin'),
  m(6, 'answered_sign', 'The Answered Sign', 'Claim an Omen.', 'omens', 1),

  m(7, 'apex', 'Apex', 'Hatch a tier III predator.', 'hatchedT3', 1),

  m(8, 'extinction', 'Extinction', 'Make 500 kills.', 'kills', 500),
  m(8, 'pantheon', 'Pantheon', 'Hatch 4 tier III predators.', 'hatchedT3', 4),
  m(8, 'the_spiral', 'The Spiral', 'Spin 30 Apex Strand.', 'produced', 30, 'strand'),
];
export const COURSES = 9;
export const MILESTONE_BY_ID = Object.fromEntries(MILESTONES.map((x) => [x.id, x]));

/** The nine Hungers of one region. */
export function hungersFor(seed) {
  const rng = mulberry32((seed ^ 0x48554e47) >>> 0);
  return Array.from({ length: COURSES }, (_, c) => {
    const list = MILESTONES.filter((x) => x.course === c);
    return list[Math.floor(rng() * list.length)];
  });
}
