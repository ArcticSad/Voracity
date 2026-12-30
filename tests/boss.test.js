import { describe, it, expect } from 'vitest';
import { flatWorld, run } from './helpers.js';
import { spawnUnit } from '../src/sim/units.js';
import { AFFIXES, AFFIX_BY_ID } from '../src/config/affixes.js';
import { BUILDINGS } from '../src/config/buildings.js';
import { BOSS } from '../src/sim/boss.js';
import { FACES, MIRROR, HEARTS } from '../src/config/faces.js';
import { damageBuilding, damageUnit } from '../src/sim/combat.js';
import { killBuilding, canPlace } from '../src/sim/build.js';
import { newRun, battleConfig, completeRegion, claimReward } from '../src/meta/run.js';
import { BOON_BY_ID } from '../src/config/boons.js';

const bossWorld = () => flatWorld({ boss: true, strains: ['choir', 'hunger'], hazards: false });
const heartOf = (w, t) => w.buildings.get(w.teams[t].heartId);
const units = (w, t) => [...w.units.values()].filter((u) => u.team === t);

describe('the First Hunger', () => {
  it('starts with a bigger Heart, creep, defences and an escort', () => {
    const w = bossWorld(), heart = heartOf(w, 1);
    expect(heart.maxHp).toBeCloseTo(BUILDINGS.heart.hp * FACES.maw.heart);
    expect(w.lists.spine.filter((b) => b.team === 1).length).toBe(3); // two of its own and the guard every Heart starts with
    expect(w.lists.mortar.filter((b) => b.team === 1).length).toBe(1);
    expect(w.lists.polyp.filter((b) => b.team === 1).length).toBeGreaterThanOrEqual(2);
    expect(units(w, 1).length).toBeGreaterThanOrEqual(10);
    w.grantBoon(1, 'quick_clutch');
    expect(heart.maxHp).toBeCloseTo(BUILDINGS.heart.hp * FACES.maw.heart);
  });

  it('roars, quakes and spawns at each threshold, then grows tendrils that wither', () => {
    const w = bossWorld(), heart = heartOf(w, 1);
    const near = spawnUnit(w, 0, 'behemoth', heart.cx - 8, heart.cy - 2);
    near.stunT = 999;
    const log = [];
    const go = (s) => { for (let i = 0; i < s * 20; i++) { near.hp = Math.max(near.hp, 900); w.step(); log.push(...w.events.filter((e) => e.type === 'boss')); w.events.length = 0; } };
    const boons = w.teams[1].boons.length;
    heart.hp = heart.maxHp * 0.69;
    go(1);
    expect(log.map((e) => e.phase)).toContain('roar');
    expect(log.map((e) => e.phase)).not.toContain('quake');
    expect(w.teams[1].boons.length).toBe(boons + 1);
    const before = units(w, 1).length;
    go(BOSS.quakeDelay);
    expect(log.map((e) => e.phase)).toContain('quake');
    expect(units(w, 1).length).toBeGreaterThan(before);
    go(20);
    expect(log.map((e) => e.phase)).toContain('tendril-warn');
    expect(log.map((e) => e.phase)).toContain('tendril');
    const id = w.boss.tendrils[0]?.id;
    expect(id).toBeDefined();
    heart.hp = heart.maxHp * 0.3;
    go(BOSS.quakeDelay + 1);
    expect(w.boss.phase).toBe(2);
    go(BOSS.tendrilLife + 2);
    expect(w.buildings.has(id)).toBe(false);
  });
});

describe('elite affixes', () => {
  it('has eighteen, each applies to the rival only and survives a new evolution', () => {
    expect(AFFIXES.length).toBe(18);
    for (const a of AFFIXES) {
      const base = flatWorld({ hazards: false });
      const w = flatWorld({ hazards: false, affixes: [a.id] });
      w.grantBoon(1, 'quick_clutch');
      for (const f of a.flags) expect(w.teams[1].flags.has(f)).toBe(true);
      for (const k of Object.keys(a.mods)) expect(w.teams[1].mods.mul[k]).toBeDefined();
      for (const [kind, n] of Object.entries(a.organs)) expect(w.lists[kind].filter((b) => b.team === 1).length).toBe(n + (kind === 'spine' ? 1 : 0));
      if (Object.keys(a.units).length) expect(units(w, 1).length).toBeGreaterThan(units(base, 1).length);
      expect([...w.teams[0].flags]).toEqual([...base.teams[0].flags]);
    }
  });

  it('venomous ground bleeds the player', () => {
    const w = flatWorld({ hazards: false, affixes: ['venom_ground'] });
    const h = heartOf(w, 1);
    const u = spawnUnit(w, 0, 'ravager', h.cx - 6, h.cy);
    u.stunT = 99;
    for (const b of w.lists.heart) b.cd = 999;
    run(w, 2);
    expect(u.hp).toBeLessThan(u.maxHp - 4);
  });

  it('elite nodes carry affixes and pay out a rare-or-better pick', () => {
    let run_, node;
    for (let seed = 1; !node; seed++) { run_ = newRun(seed); node = run_.nodes.find((n) => n.type === 'elite'); }
    expect(node.affixes.length).toBeGreaterThan(0);
    expect(AFFIX_BY_ID[node.affixes[0]]).toBeDefined();
    expect(battleConfig(run_, node).affixes).toEqual(node.affixes);
    run_.pending = node.id;
    completeRegion(run_, { boons: [] });
    expect(run_.reward.choices.length).toBe(3);
    for (const c of run_.reward.choices) if (c.effect.boon) expect(BOON_BY_ID[c.effect.boon].rarity).not.toBe('common');
    expect(run_.reward.choices.filter((c) => c.effect.plasmid).length).toBe(1);
    claimReward(run_, 1);
    expect(run_.boons.length).toBe(1);
    expect(run_.reward).toBeUndefined();
    const boss = run_.nodes.find((n) => n.type === 'boss');
    expect(battleConfig(run_, boss).boss).toBe(true);
  });
});

describe('the other faces', () => {
  const world = (face, boons = []) => flatWorld({ boss: true, face, strains: ['choir', 'hunger'], hazards: false, omens: false, boons: [boons, []] });
  const step = (w, s) => { const out = []; for (let i = 0; i < s * 20; i++) { w.step(); out.push(...w.events.filter((e) => e.type === 'boss')); w.events.length = 0; } return out; };

  it('the Many-Hearted cannot be hurt until its three Lesser Hearts are gone', () => {
    const w = world('hearts'), heart = heartOf(w, 1), src = { team: 0, kind: 'behemoth' };
    expect(w.lists.lesser.length).toBe(3);
    const hearts = [...w.lists.lesser];
    for (const a of hearts) for (const b of hearts) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cy - b.cy)).toBeGreaterThan(9);
    const full = heart.hp;
    damageBuilding(w, heart, 500, src);
    expect(heart.hp).toBe(full);
    for (const [i, l] of hearts.entries()) {
      killBuilding(w, l, 0);
      const log = step(w, 0.2);
      expect(log.find((e) => e.phase === 'seal')?.left).toBe(2 - i);
      expect(w.over).toBe(false);
    }
    damageBuilding(w, heart, 500, src);
    expect(heart.hp).toBeLessThan(full);
    expect(canPlace(w, 0, 'lesser', 30, 30).ok).toBe(false);
  });

  it('Lesser Hearts send out bodies while they beat', () => {
    const w = world('hearts');
    w.time = HEARTS.from;
    const before = units(w, 1).length, log = step(w, 0.2);
    expect(log.some((e) => e.phase === 'beat')).toBe(true);
    expect(units(w, 1).length).toBe(before + 9);
  });

  it('the Mirror wears your evolutions and raises your dead', () => {
    const mine = ['quick_clutch', 'honed_quills', 'thickened_hide', 'potent_venom', 'clear_thought'].filter((id) => BOON_BY_ID[id]), w = world('mirror', mine);
    expect(w.teams[1].boons.length).toBe(3);
    expect(w.teams[1].boons.every((id) => mine.includes(id))).toBe(true);
    const heart = heartOf(w, 1), lost = spawnUnit(w, 0, 'behemoth', 20, 90);
    step(w, 1);
    damageUnit(w, lost, 1e6, { team: 1, kind: 'x' });
    w.time = MIRROR.from;
    const log = step(w, 1);
    expect(log.some((e) => e.phase === 'rise')).toBe(true);
    expect(units(w, 1).filter((u) => u.kind === 'behemoth').length).toBe(1);
    spawnUnit(w, 0, 'mindreaver', 20, 90);
    heart.hp = heart.maxHp * 0.6;
    step(w, BOSS.quakeDelay + 0.5);
    expect(w.teams[1].boons.length).toBe(4);
    expect(units(w, 1).some((u) => u.kind === 'mindreaver')).toBe(true);
  });

  it('every face turns up, and is named on the map', () => {
    const seen = new Set();
    for (let s = 1; s < 40; s++) { const run = newRun(s, 'choir'), boss = run.nodes.find((n) => n.type === 'boss'); expect(FACES[boss.face].place).toBe(boss.name); expect(battleConfig(run, boss).face).toBe(boss.face); seen.add(boss.face); }
    expect(seen.size).toBe(3);
  });
});
