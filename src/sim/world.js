// The simulation root. Owns state and the tick order; subsystems do the work.
import { initOmens, stepOmens } from './omens.js';
import { BUILDINGS } from '../config/buildings.js';
import { RES, RI } from '../config/resources.js';
import { LAW_BY_ID } from '../config/laws.js';
import { STRAINS } from '../config/strains.js';
import { rivalMight } from '../config/units.js';
import { mulberry32, emit } from './util.js';
import { generateMap } from './mapgen.js';
import { recompute, applyBoon } from './mods.js';
import { initUnits, stepUnits, handleUnitCommand } from './units.js';
import { initProjectiles, stepProjectiles } from './projectiles.js';
import { stepTurrets } from './combat.js';
import { usePower, stepPowers } from './powers.js';
import { initHazards, stepHazards } from './hazards.js';
import { initChampion, stepChampion } from './champion.js';
import { initBoss, applyAffixes, unpackItems, stepBoss } from './boss.js';
import { stepThroes } from './throes.js';
import * as build from './build.js';
import { killBuilding } from './build.js';
import { initLogistics, stepLogistics } from './logistics.js';
import { initProduction, stepProduction, stepPsyche } from './production.js';
import { initCreep, stepCreep } from './creep.js';
import { stepSignatures } from './signatures.js';
import { initFog, stepFog } from './fog.js';
import { initMilestones, stepMilestones, pickBoon, rerollOffer, banishOffer } from './milestones.js';

export const DT = 1 / 20;
export const EVENT_CAP = 4000;
const DEFAULT_START = { biomass: 220, calcite: 80 };
/** The stalemate breaker: from `at` the Hearts stop mending, organs soften and hatcheries quicken. */
export const QUICKENING = {
  organDamage: 0.12, hatchRate: 1.25, witherAfter: 5 * 60, wither: 0.008,
  // [up to this difficulty, seconds into the battle]: early regions are cut short soonest
  at: [[0.9, 17 * 60], [1.4, 21 * 60], [Infinity, 23 * 60]],
};
export const quickeningAt = (difficulty) => QUICKENING.at.find(([d]) => difficulty <= d)[1];
/** A rival in the first regions has a thinner Heart and weaker organ guns; whole from 1.05. */
function frailty(d) {
  const f = Math.max(0, Math.min(1, (d - 0.85) / 0.2));
  return { heart: 0.85 + 0.15 * f, turret: 0.75 + 0.25 * f };
}

function makeTeam(id, kind, strain) {
  return {
    id, kind, strain, pool: new Float64Array(RES.length), boons: [], mods: { mul: {}, add: {} }, flags: new Set(),
    psyche: 0, psycheCap: 30, heartId: 0, picks: [], powers: [], phoenixUsed: false,
    stats: {
      delivered: new Array(RES.length).fill(0), produced: new Array(RES.length).fill(0),
      kills: 0, hatched: 0, hatchedT3: 0, organsKilled: 0, alphaKills: 0, creepTiles: 0, organsLost: 0, unitsLost: 0,
    },
    milestones: { done: new Set(), progress: {} },
  };
}

export class World {
  constructor(opts = {}) {
    const {
      seed = 1, biome = 'dunes', size = 112, strains = ['choir', 'rot'], boons = [[], []],
      aiTeams = [1], difficulty = 1, start, aiFactory,
    } = opts;
    this.seed = seed;
    this.biome = biome;
    this.difficulty = difficulty;
    this.law = LAW_BY_ID[opts.law] ? opts.law : null;
    this.quickenAt = quickeningAt(difficulty);
    this.witherAt = this.quickenAt + QUICKENING.witherAfter;
    this.tick = 0;
    this.time = 0;
    this.over = false;
    this.winner = -1;
    this.rng = mulberry32(seed);
    this.map = opts.map ?? generateMap({ seed, size, biome, rng: mulberry32(seed ^ 0x9e3779b9) });
    this.W = opts.map?.W ?? size;
    this.H = opts.map?.H ?? size;
    const n = this.W * this.H;
    this.teams = [
      makeTeam(0, aiTeams.includes(0) ? 'ai' : 'player', strains[0]),
      makeTeam(1, aiTeams.includes(1) ? 'ai' : 'player', strains[1]),
      makeTeam(2, 'neutral', null),
    ];
    this.buildings = new Map();
    this.units = new Map();
    this.projectiles = [];
    this.occ = new Int32Array(n);
    this.creep = new Uint8Array(n);
    this.creepAmt = new Float32Array(n);
    this.creepSeeds = [];
    this.vis = [new Uint8Array(n), new Uint8Array(n)];
    this.events = [];
    this.cmds = [];
    this.ais = [];
    this.nextId = 1;
    this.topo = 0;
    this.lists = Object.fromEntries(Object.keys(BUILDINGS).map((k) => [k, []]));

    for (const team of this.teams) {
      if (team.kind === 'neutral') continue;
      team.strain = STRAINS[team.strain] ? team.strain : team.id === 0 ? 'choir' : 'rot';
      team.boons = [...(boons[team.id] ?? [])];
      team.affixes = team.id === 1 ? [...(opts.affixes ?? [])] : [];
      team.plasmids = team.id === 0 ? [...(opts.plasmids ?? [])] : [];
      team.vials = team.id === 0 ? [...(opts.vials ?? [])] : [];
      const skill = opts.skill?.[team.id] ?? difficulty;
      team.soft = team.kind === 'ai' ? Math.max(0.65, Math.min(1, 0.67 + (skill - 0.8) * 0.65)) : 1; // 0.8 at difficulty 1, whole from 1.3
      team.might = team.kind === 'ai' && team.id === 1 ? rivalMight(skill) : 1;
      team.frail = team.kind === 'ai' && team.id === 1 ? frailty(skill) : null;
      // Ancestral Memory: rerolls, banishes, free organs and unlocked shapes belong to the local player
      if (team.id === 0 && opts.perks) Object.assign(team, structuredClone(opts.perks));
      recompute(this, team.id);
      const pool = team.id === 0 && start ? start : DEFAULT_START;
      for (const [k, v] of Object.entries(pool)) team.pool[RI[k]] = v;
      for (const [k, v] of Object.entries(LAW_BY_ID[this.law]?.start ?? {})) team.pool[RI[k]] += v;
    }
    initLogistics(this);
    initProduction(this);
    for (const team of this.teams) {
      const s = this.map.starts[team.id];
      if (team.kind === 'neutral' || !s) continue;
      const half = BUILDINGS.heart.size >> 1;
      const heart = build.addBuilding(this, team.id, 'heart', Math.floor(s.x) - half, Math.floor(s.y) - half, { done: true });
      team.heartId = heart.id;
    }
    this.plantGuards();
    initCreep(this);
    initUnits(this);
    if (this.teams[0].heartId) unpackItems(this, 0);
    if (this.teams[1].heartId) {
      applyAffixes(this);
      if (opts.boss) initBoss(this, opts.face);
      if (opts.champion) initChampion(this, opts.champion);
    }
    if (opts.hazards !== false) initHazards(this);
    if (opts.omens !== false) initOmens(this);
    initProjectiles(this);
    initMilestones(this);
    stepPsyche(this);
    stepFog(this);
    if (aiFactory) for (const id of aiTeams) this.ais.push(aiFactory(this, id));
  }

  /** Every Heart starts with one Spine Cluster on the side that faces the enemy. */
  plantGuards() {
    const { W, H, map, occ } = this, size = BUILDINGS.spine.size;
    for (const id of [0, 1]) {
      const heart = this.buildings.get(this.teams[id].heartId), foe = map.starts[1 - id];
      if (!heart || !foe) continue;
      const d = Math.hypot(foe.x - heart.cx, foe.y - heart.cy) || 1;
      const tx = heart.cx + ((foe.x - heart.cx) / d) * 5.5 - size / 2, ty = heart.cy + ((foe.y - heart.cy) / d) * 5.5 - size / 2;
      let best = null, bd = Infinity;
      for (let y = Math.floor(ty) - 4; y <= ty + 4; y++) {
        for (let x = Math.floor(tx) - 4; x <= tx + 4; x++) {
          let free = x >= 0 && y >= 0 && x + size <= W && y + size <= H;
          for (let k = 0; free && k < size * size; k++) {
            const i = (y + ((k / size) | 0)) * W + x + (k % size);
            free = map.tile[i] === 0 && !map.ore[i] && !occ[i];
          }
          // leave the Heart's rim to the siphons
          if (!free || (x < heart.x + heart.size + 1 && x + size > heart.x - 1 && y < heart.y + heart.size + 1 && y + size > heart.y - 1)) continue;
          const off = Math.hypot(x - tx, y - ty);
          if (off < bd) { bd = off; best = { x, y }; }
        }
      }
      if (best) build.addBuilding(this, id, 'spine', best.x, best.y, { done: true });
    }
  }

  issue(teamId, cmd) { this.cmds.push([teamId, cmd]); }

  canPlace(teamId, kind, x, y, rot = 0) { return build.canPlace(this, teamId, kind, x, y, rot); }

  runCommand(teamId, cmd) {
    if ((teamId !== 0 && teamId !== 1) || !cmd) return; // neutrals and unknown teams take no orders
    switch (cmd.t) {
      case 'build': build.place(this, teamId, cmd.kind, cmd.x, cmd.y, cmd.rot ?? 0, cmd.res); break;
      case 'veinPath': build.veinPath(this, teamId, cmd.cells, cmd.exact === true); break;
      case 'aim': build.reaim(this, teamId, cmd.id, cmd.rot); break;
      case 'demolish': build.demolish(this, teamId, cmd.ids); break;
      case 'rally': build.setRally(this, teamId, cmd.ids, cmd.x, cmd.y); break;
      case 'make': build.setMake(this, teamId, cmd.id, cmd.unit); break;
      case 'config': build.setConfig(this, teamId, cmd.id, cmd.res); break;
      case 'pick': pickBoon(this, teamId, cmd.boon); break;
      case 'reroll': rerollOffer(this, teamId); break;
      case 'banish': banishOffer(this, teamId, cmd.boon); break;
      case 'power': usePower(this, teamId, cmd); break;
      case 'move': case 'amove': case 'attack': case 'stop': case 'hold': case 'root':
        handleUnitCommand(this, teamId, cmd); break;
    }
  }

  /** Grant a boon directly (run setup, tests). */
  grantBoon(teamId, boonId) { return applyBoon(this, teamId, boonId); }

  step() {
    if (this.over) return;
    this.tick++;
    this.time += DT;
    for (const ai of this.ais) ai.step(DT);
    const cmds = this.cmds;
    this.cmds = [];
    for (const [teamId, cmd] of cmds) this.runCommand(teamId, cmd);
    if (!this.quickening && this.time >= this.quickenAt) this.quicken();
    if (this.time >= this.witherAt) this.wither(DT);
    build.stepGrowth(this, DT);
    stepPsyche(this);
    stepProduction(this, DT);
    stepLogistics(this, DT);
    stepSignatures(this, DT);
    stepUnits(this, DT);
    stepTurrets(this, DT);
    stepPowers(this, DT);
    stepHazards(this, DT);
    stepBoss(this, DT);
    stepChampion(this, DT);
    stepThroes(this);
    stepOmens(this, DT);
    stepProjectiles(this, DT);
    if (this.tick % 4 === 0) stepCreep(this, DT * 4);
    if (this.tick % 5 === 0) stepFog(this);
    if (this.tick % 10 === 0) stepMilestones(this);
    this.checkWin();
    if (this.events.length > EVENT_CAP) this.events.splice(0, this.events.length - EVENT_CAP);
  }

  quicken() {
    this.quickening = true;
    emit(this, 'quickening', {});
    emit(this, 'alert', { msg: 'The Quickening: Hearts no longer mend, organs soften, broods hurry', team: 0 });
  }

  /** No battle lasts for ever: the Heart with less of its strength left withers (on a tie, the rival's). */
  wither(dt) {
    const [a, b] = [0, 1].map((id) => this.buildings.get(this.teams[id].heartId));
    if (!a || !b) return;
    if (!this.withering) {
      this.withering = true;
      emit(this, 'alert', { msg: 'The weaker Heart begins to wither', team: 0 });
    }
    const weak = a.hp / a.maxHp < b.hp / b.maxHp ? a : b;
    weak.hp -= weak.maxHp * QUICKENING.wither * dt;
    if (weak.hp <= 0) { weak.hp = 0; killBuilding(this, weak, 1 - weak.team); if (this.over) this.endedBy = 'wither'; }
  }

  checkWin() {
    if (this.over) return;
    for (const id of [0, 1]) {
      const t = this.teams[id];
      if (t.heartId && !this.buildings.has(t.heartId)) return this.endGame(1 - id);
    }
  }

  endGame(winner) {
    if (this.over) return;
    this.over = true;
    this.winner = winner;
    emit(this, 'gameover', { winner });
  }
}
