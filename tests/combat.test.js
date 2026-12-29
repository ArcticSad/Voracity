import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/sim/build.js', () => ({
  killBuilding(world, b) {
    b.dead = true;
    world.buildings.delete(b.id);
    for (let i = 0; i < world.occ.length; i++) if (world.occ[i] === b.id) world.occ[i] = 0;
  },
}));
import { fakeWorld, organ, run, spawn } from './fakeWorld.js';
import { handleUnitCommand, damageUnit, damageBuilding, killUnit } from '../src/sim/units.js';
import { usePower, stepPowers } from '../src/sim/powers.js';

const still = (u) => { u.order = { t: 'hold' }; return u; };
const world = (...flags) => fakeWorld({ flags: [flags, flags] });

describe('combat', () => {
  it('melee kills and counts', () => {
    const w = world();
    const a = spawn(w, 0, 'ravager', 10, 10);
    spawn(w, 1, 'skitter', 14, 10);
    run(w, 8);
    expect(w.units.size).toBe(1);
    expect(w.teams[0].stats.kills).toBe(1);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(w.events.some((e) => e.type === 'death')).toBe(true);
  });

  it('ranged units stop at range', () => {
    const w = world();
    const q = spawn(w, 0, 'quill', 10, 10);
    const t = still(spawn(w, 1, 'behemoth', 25, 10));
    t.stunT = 99;
    handleUnitCommand(w, 0, { t: 'attack', units: [q.id], target: t.id });
    run(w, 8);
    const gap = Math.hypot(t.x - q.x, t.y - q.y) - 1.1 - 0.33;
    expect(gap).toBeGreaterThan(5);
    expect(gap).toBeLessThan(5.6);
    expect(t.hp).toBeLessThan(t.maxHp);
  });

  it('bile splashes on arrival', () => {
    const w = world();
    spawn(w, 0, 'bombard', 10, 10);
    const a = still(spawn(w, 1, 'ravager', 17, 10));
    const b = still(spawn(w, 1, 'ravager', 17, 11.2));
    a.stunT = b.stunT = 99;
    run(w, 3);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(w.events.some((e) => e.type === 'explode' && e.kind === 'bile')).toBe(true);
  });

  it('idle units give up at the leash and go home', () => {
    const w = world();
    const g = spawn(w, 2, 'prowler', 10, 10);
    g.nest = { x: 10, y: 10 };
    const bait = spawn(w, 0, 'stinger', 14, 10);
    bait.hp = bait.maxHp = 9999;
    const h = spawn(w, 2, 'prowler', 10, 12);
    const prey = spawn(w, 0, 'skitter', 15, 12);
    prey.hp = prey.maxHp = 9999;
    handleUnitCommand(w, 0, { t: 'move', units: [prey.id], x: 45, y: 12 });
    let far = 0;
    for (let i = 0; i < 300; i++) { run(w, 0.05); far = Math.max(far, h.x - 10); }
    expect(far).toBeGreaterThan(3);
    expect(far).toBeLessThan(16);
    expect(Math.hypot(h.x - 10, h.y - 12)).toBeLessThan(3);
  });

  it('cannot target what it does not see', () => {
    const w = world();
    w.vis = [new Uint8Array(w.W * w.H), new Uint8Array(w.W * w.H)];
    const a = spawn(w, 0, 'quill', 10, 10);
    const t = still(spawn(w, 1, 'skitter', 14, 10));
    t.stunT = 99;
    run(w, 2);
    expect(t.hp).toBe(t.maxHp);
    expect(a.targetId).toBe(null);
  });

  it('turrets shoot, organs alert, heart reports', () => {
    const w = world();
    const heart = organ(w, 0, 'heart', 10, 10, 5, 3500);
    const t = still(spawn(w, 1, 'skitter', 19, 12));
    t.stunT = 99;
    run(w, 2);
    expect(t.hp).toBeLessThan(t.maxHp);
    damageBuilding(w, heart, 10, { team: 1 });
    expect(w.events.some((e) => e.type === 'alert')).toBe(true);
    expect(w.events.some((e) => e.type === 'heartHit')).toBe(true);
  });

  it('mindreaver arcs chain', () => {
    const w = world();
    spawn(w, 0, 'mindreaver', 10, 10);
    const ts = [0, 1, 2].map((i) => still(spawn(w, 1, 'ravager', 16, 9 + i * 1.5)));
    ts.forEach((t) => { t.stunT = 99; });
    run(w, 0.5);
    expect(ts.every((t) => t.hp < t.maxHp)).toBe(true);
    expect(w.events.some((e) => e.type === 'arc')).toBe(true);
  });

  it('flags: volatile, splitter, cannibal, bloodtithe, corrosive, thorns, regrowth, lifesteal, longspine, weaver', () => {
    const w = world('volatile', 'splitter', 'cannibal', 'bloodtithe', 'thorns', 'regrowth');
    const k = still(spawn(w, 0, 'ravager', 10, 10));
    const s = still(spawn(w, 1, 'skitter', 11, 10));
    k.hp = 100;
    damageUnit(w, s, 999, k);
    expect(w.events.some((e) => e.type === 'explode' && e.kind === 'volatile')).toBe(true);
    expect(k.hp).toBeGreaterThan(100);
    expect(w.teams[0].pool[0]).toBe(2);
    const r = still(spawn(w, 1, 'ravager', 30, 30));
    killUnit(w, r, { team: 0 });
    expect([...w.units.values()].filter((u) => u.team === 1 && u.kind === 'skitter').length).toBe(2);
    const wall = organ(w, 1, 'carapace', 20, 20, 1, 300);
    const m = still(spawn(w, 0, 'ravager', 19.2, 20.5));
    damageBuilding(w, wall, 10, m);
    expect(m.hp).toBeLessThan(m.maxHp);
    const g = still(spawn(w, 0, 'ravager', 40, 40));
    g.hp = 100;
    run(w, 1);
    expect(g.hp).toBeGreaterThan(100);
  });

  it('ranged flags', () => {
    const w = world('corrosive', 'lifesteal', 'longspine');
    const st = still(spawn(w, 0, 'stinger', 10, 10));
    st.hp = 40;
    const a = still(spawn(w, 1, 'ravager', 12.5, 10));
    a.stunT = 99;
    run(w, 1);
    expect(st.hp).toBeGreaterThan(40);
    expect(a.dot).toBeGreaterThan(0);
    still(spawn(w, 0, 'quill', 30, 30));
    const b = still(spawn(w, 1, 'ravager', 34, 30));
    const c = still(spawn(w, 1, 'ravager', 35.2, 30));
    b.stunT = c.stunT = 99;
    run(w, 1);
    expect(c.hp).toBeLessThan(c.maxHp);
  });

  it('weaver heals', () => {
    const w = world();
    spawn(w, 0, 'weaver', 10, 10);
    const a = still(spawn(w, 0, 'ravager', 12, 10));
    a.hp = 100;
    run(w, 2);
    expect(a.hp).toBeGreaterThan(110);
  });

  it('powers', () => {
    const w = world();
    w.teams[0].powers = ['rage', 'miasma', 'quake', 'spawnrain'].map((id) => ({ id, cd: 0, ready: true }));
    const e = still(spawn(w, 1, 'behemoth', 20, 20));
    for (const id of ['rage', 'miasma', 'quake', 'spawnrain']) expect(usePower(w, 0, { id, x: 20, y: 20 })).toBe(true);
    expect(usePower(w, 0, { id: 'quake', x: 20, y: 20 })).toBe(false);
    expect(e.stunT).toBeGreaterThan(0);
    const after = e.hp;
    stepPowers(w, 0.05);
    run(w, 1);
    expect(e.hp).toBeLessThan(after);
    expect([...w.units.values()].filter((u) => u.team === 0).length).toBe(8);
  });
});
