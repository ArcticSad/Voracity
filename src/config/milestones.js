// stat/res refer to team.stats. Array stats (delivered, produced) use `res`.
export const MILESTONES = [
  { id: 'first_feeding', name: 'First Feeding', desc: 'Deliver 200 biomass to the Heart.', stat: 'delivered', res: 'biomass', goal: 200 },
  { id: 'first_blood', name: 'First Blood', desc: 'Make 10 kills.', stat: 'kills', goal: 10 },
  { id: 'bone_and_shell', name: 'Bone and Shell', desc: 'Make 40 chitin.', stat: 'produced', res: 'chitin', goal: 40 },
  { id: 'spreading_stain', name: 'Spreading Stain', desc: 'Cover 1100 tiles in creep.', stat: 'creepTiles', goal: 1100 },
  { id: 'deep_thirst', name: 'Deep Thirst', desc: 'Deliver 80 ichor.', stat: 'delivered', res: 'ichor', goal: 80 },
  { id: 'swarm_wakes', name: 'The Swarm Wakes', desc: 'Hatch 40 units.', stat: 'hatched', goal: 40 },
  { id: 'burning_gut', name: 'Burning Gut', desc: 'Make 40 bile.', stat: 'produced', res: 'acid', goal: 40 },
  { id: 'crown_eater', name: 'Crown Eater', desc: 'Kill an Alpha.', stat: 'alphaKills', goal: 1 },
  { id: 'slaughter', name: 'Slaughter', desc: 'Make 60 kills.', stat: 'kills', goal: 60 },
  { id: 'trespasser', name: 'Trespasser', desc: 'Destroy 5 rival organs.', stat: 'organsKilled', goal: 5 },
  { id: 'apex', name: 'Apex', desc: 'Hatch a tier-3 predator.', stat: 'hatchedT3', goal: 1 },
  { id: 'extinction', name: 'Extinction', desc: 'Make 180 kills.', stat: 'kills', goal: 180 },
];
export const MILESTONE_BY_ID = Object.fromEntries(MILESTONES.map((m) => [m.id, m]));
