import { describe, it, expect } from 'vitest';
import * as R from '../src/meta/run.js';
import { newRun, battleConfig, costOf, claimReward, ripen, available, enterRegion, completeRegion, SPLICES } from '../src/meta/run.js';
import { EVENTS, FEAST_BONUSES, REST_CHOICES, TALES, TALE_BY_ID } from '../src/config/events.js';
import { deepest, MAX_DEPTH } from '../src/config/depths.js';
import { PLASMIDS, VIALS, PLASMID_BY_ID, VIAL_BY_ID } from '../src/config/plasmids.js';
import { BOONS, BOON_BY_ID, TRAITS, FAMILIES, traitsOf, POWERS } from '../src/config/boons.js';
import { LAWS } from '../src/config/laws.js';
import { newTangle, fewestTurns, prizeOf } from '../src/config/tangle.js';
import { rollBoons, lineages } from '../src/config/boons.js';
import { mulberry32 } from '../src/sim/util.js';
import { World } from '../src/sim/world.js';
import { mul, add } from '../src/sim/mods.js';

const FIGHT = new Set(['battle', 'elite', 'boss']);

describe('the run', () => {
  it('always puts one or two stops between battles, and a market before the end', () => {
    for (let seed = 1; seed < 60; seed++) {
      const run = R.newRun(seed);
      expect(run.nodes.length).toBeLessThan(45);
      const by = (l) => run.nodes.filter((n) => n.layer === l);
      for (let l = 0; l < R.LAYERS; l++) {
        const kinds = by(l).map((n) => FIGHT.has(n.type));
        expect(new Set(kinds).size).toBe(1);
        if (l && kinds[0]) expect(by(l - 1).some((n) => FIGHT.has(n.type))).toBe(false);
      }
      expect(by(R.LAYERS - 1).map((n) => n.type)).toEqual(['boss']);
      expect(by(R.LAYERS - 2).map((n) => n.type)).toEqual(['market']);
      const to = new Set(run.edges.map((e) => e[1])), from = new Set(run.edges.map((e) => e[0]));
      for (const n of run.nodes) {
        if (n.layer) expect(to.has(n.id)).toBe(true);
        if (n.layer < R.LAYERS - 1) expect(from.has(n.id)).toBe(true);
      }
    }
  });

  it('can be walked from birth to the First Hunger with any choices, and never goes broke or stuck', () => {
    for (let seed = 1; seed < 150; seed++) {
      let run = R.newRun(seed, ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted'][seed % 5]);
      let r = seed * 7;
      const rnd = (n) => (r = (r * 48271) % 2147483647) % n;
      let steps = 0;
      while (!run.won && steps++ < 60) {
        run = JSON.parse(JSON.stringify(run));
        if (run.reward) { expect(R.claimReward(run, rnd(run.reward.choices.length))).toBeTruthy(); continue; }
        if (run.splice) {
          const ok = run.boons.filter((id) => R.canSplice(run, run.splice.op, id));
          if (ok.length) expect(R.splice(run, run.splice.op, ok[rnd(ok.length)])).toBeTruthy();
          delete run.splice;
          continue;
        }
        const open = R.available(run);
        expect(open.length).toBeGreaterThan(0);
        const node = open[rnd(open.length)];
        if (FIGHT.has(node.type)) {
          const cfg = R.battleConfig(run, node);
          expect(Object.values(cfg.start).every((v) => v >= 0)).toBe(true);
          R.enterRegion(run, node.id);
          R.completeRegion(run, { boons: [...run.boons, BOONS[rnd(BOONS.length)].id], hungers: 5 });
        } else if (node.type === 'market') {
          const n = R.openMarket(run, node).length;
          for (let i = 0; i < n; i++) R.buy(run, node, i);
          R.restock(run, node);
          expect(R.leaveStop(run, node)).toBe(true);
        } else if (node.type === 'tangle') {
          for (let i = 0; i < 9; i++) R.turnTangle(run, node, rnd(6), rnd(6));
          expect(R.takeTangle(run, node)).toBeTruthy();
        } else if (node.type === 'bed') {
          const had = run.boons.length, two = [...new Set(run.boons)].slice(0, 2);
          if (two.length === 2) { const out = R.crossbreed(run, node, ...two); expect(run.boons.length).toBe(had - 2 + out.gained.length); expect(R.crossbreed(run, node, ...two)).toBe(null); }
          expect(R.leaveStop(run, node)).toBe(true);
        } else if (node.type === 'echoes') {
          const e = R.openEchoes(run, node);
          expect(e.cells.length).toBe(12);
          for (let i = 0; i < 20; i++) R.askEcho(run, node, rnd(12));
          expect(R.leaveStop(run, node)).toBe(true);
        } else if (node.type === 'splice') {
          for (const op of ['excise', 'copy', 'transmute']) if (run.boons.length) R.spliceAt(run, node, op, run.boons[0]);
          expect(R.leaveStop(run, node)).toBe(true);
        } else {
          const ok = node.choices.map((c, i) => i).filter((i) => R.canChoose(run, node.choices[i]).ok);
          expect(ok.length).toBeGreaterThan(0);
          expect(R.resolveEvent(run, node, ok[rnd(ok.length)])).toBeTruthy();
        }
        expect(run.codons).toBeGreaterThanOrEqual(0);
        expect(run.vials.length).toBeLessThanOrEqual(R.MAX_VIALS);
        expect(new Set(run.plasmids).size).toBe(run.plasmids.length);
        expect(run.boons.every((id) => BOON_BY_ID[id])).toBe(true);
      }
      expect(run.won).toBe(true);
      expect(run.front).toBe(6);
    }
  });

  it('has plenty to find: every event always leaves a free way on', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(28);
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length);
    for (const e of EVENTS) expect(e.choices.some((c) => !c.cost && !c.needs)).toBe(true);
    const own = Object.fromEntries(EVENTS.filter((e) => e.strain).map((e) => [e.id, e.strain])), met = new Set();
    for (const strain of ['choir', 'bloomkin', 'silence', 'unwritten', 'grafted']) for (let seed = 1; seed < 40; seed++) {
      for (const n of R.newRun(seed, strain).nodes) if (own[n.event?.id]) { expect(own[n.event.id]).toBe(strain); met.add(n.event.id); }
    }
    expect(met.size).toBe(15);
    for (const e of EVENTS) for (const c of e.choices) if (c.effect.boon && e.strain) expect(BOON_BY_ID[c.effect.boon].strain).toBe(e.strain);
    expect(PLASMIDS.length).toBeGreaterThanOrEqual(26);
    expect(BOONS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(BOONS.map((b) => b.id)).size).toBe(BOONS.length);
    for (const b of BOONS) if (b.power) expect(POWERS[b.power]).toBeTruthy();
  });

  it('a crossing bed shows four real children, keeps its word, and never bears the one ruled out', () => {
    const seen = new Set();
    for (let s = 1; s <= 200; s++) {
      const run = R.newRun(s), node = { seed: s * 7919, id: 'b' };
      run.boons = ['thick_hide', 'caustic', 'fat_roots', 'base_pairs', 'deep_well', 'thick_hide'].slice(s % 3);
      run.codons = 100;
      const [a, b] = [run.boons[0], run.boons[1 + (s % 2)]], four = R.brood(run, node, a, b);
      expect(four.length).toBe(4);
      expect(R.brood(run, node, b, a)).toEqual(four);
      for (const c of four) { expect(c.ids.length).toBe(c.kind === 'plain' ? 2 : 1); for (const id of c.ids) expect(BOON_BY_ID[id]).toBeTruthy(); }
      expect(R.strike(run, node, s % 4)).toBe(true);
      expect(R.strike(run, node, 0)).toBe(false);
      const out = R.crossbreed(run, node, a, b);
      expect(out.child).not.toBe(s % 4);
      expect(out.gained).toEqual(four[out.child].ids);
      seen.add(out.child);
    }
    expect(seen.size).toBe(4);
    expect(R.brood(R.newRun(1), { seed: 1 }, 'caustic', 'caustic')).toBe(null);
  });

  it('a wrapped parcel always holds something real, and never costs you for a thing you cannot carry', () => {
    const kinds = {};
    for (let seed = 1; seed <= 150; seed++) {
      const run = R.newRun(seed), node = run.nodes.find((n) => n.type === 'market');
      if (!node) continue;
      run.codons = 500;
      if (seed % 3 === 0) run.vials = ['vial_glut', 'vial_teeth', 'vial_haste'];
      const i = R.openMarket(run, node).findIndex((x) => x.kind === 'wrapped'), size = () => run.boons.length + run.plasmids.length + run.vials.length, had = size(), out = R.buy(run, node, i);
      expect(out.ok).toBe(true);
      expect((out.inside.kind === 'boon' ? BOON_BY_ID : out.inside.kind === 'plasmid' ? PLASMID_BY_ID : VIAL_BY_ID)[out.inside.id]).toBeTruthy();
      expect(size() - had).toBe(out.back ? 0 : 1);
      expect(run.codons).toBe(out.back ? 500 : 500 - node.stock[i].base);
      expect(R.buy(run, node, i).ok).toBe(false);
      kinds[out.inside.kind] = 1;
    }
    expect(Object.keys(kinds).length).toBe(3);
  });

  it('market sells for Codons, takes them once, and restocks', () => {
    const run = R.newRun(3);
    const node = run.nodes.find((n) => n.type === 'market');
    run.codons = 1000;
    R.openMarket(run, node);
    const i = node.stock.findIndex((x) => x.kind === 'plasmid');
    expect(R.buy(run, node, i).ok).toBe(true);
    expect(run.codons).toBe(1000 - node.stock[i].base);
    expect(R.buy(run, node, i).ok).toBe(false);
    run.codons = 0;
    expect(R.buy(run, node, 0).ok).toBe(false);
    expect(R.restock(run, node)).toBe(false);
  });
});

describe('plasmids, vials and lineages in battle', () => {
  const make = (o) => new World({ seed: 5, size: 96, strains: ['choir', 'rot'], hazards: false, ...o });
  it('every plasmid and vial makes a sound world', () => {
    const w = make({ plasmids: PLASMIDS.map((p) => p.id), vials: VIALS.map((v) => v.id) });
    const mine = [...w.units.values()].filter((u) => u.team === 0);
    expect(mine.filter((u) => u.kind === 'skitter').length).toBe(6);
    expect(mine.filter((u) => u.kind === 'ravager').length).toBe(3);
    expect(w.lists.broodpit.filter((b) => b.team === 0).length).toBe(1);
    expect(w.lists.spine.filter((b) => b.team === 0).length).toBe(3);
    for (let i = 0; i < 200; i++) w.step();
    for (const u of w.units.values()) expect(Number.isFinite(u.x + u.y + u.hp)).toBe(true);
  });
  it('expresses a trait at three of a lineage and another at six', () => {
    for (const f of FAMILIES) {
      const ids = BOONS.filter((b) => b.family === f && !b.strain).map((b) => b.id).filter((id) => id !== 'dominant_allele');
      expect(ids.length).toBeGreaterThanOrEqual(12);
      expect(traitsOf(ids.slice(0, 2)).length).toBe(0);
      expect(traitsOf(ids.slice(0, 3)).map((t) => t.name)).toEqual([TRAITS[f][0].name]);
      expect(traitsOf(ids.slice(0, 6)).length).toBe(2);
    }
    const w = make({ boons: [['deep_well', 'clear_thought', 'foresight'], []] });
    expect(add(w.teams[0], 'psyche.cap')).toBe(16 + 12);
    const p = make({ boons: [['thick_hide', 'polyploidy'], []] });
    expect(mul(p.teams[0], 'unit.hp')).toBeCloseTo(1.156);
  });
  it('survives every evolution at once on both sides', () => {
    const all = BOONS.map((b) => b.id);
    const w = make({ boons: [all, all] });
    for (const id of Object.keys(POWERS)) {
      const h = w.buildings.get(w.teams[1].heartId);
      w.issue(0, { t: 'power', id, x: h.cx, y: h.cy });
    }
    for (let i = 0; i < 1500; i++) w.step();
    for (const u of w.units.values()) expect(Number.isFinite(u.x + u.y + u.hp)).toBe(true);
    expect(w.teams[0].powers.length).toBe(8);
  });
});

describe('chimeras', () => {
  it('there is one for every pair of lineages, offered only when both run deep', () => {
    const all = BOONS.filter((b) => b.cross), pairs = new Set(all.map((b) => [...b.cross].sort().join()));
    expect(pairs.size).toBe(15); expect(all.length).toBe(15);
    const rng = mulberry32(3), seen = (boons) => { const s = new Set(); for (let i = 0; i < 400; i++) for (const id of rollBoons(rng, { boons }, 3)) if (BOON_BY_ID[id].cross) s.add(id); return [...s]; };
    expect(seen(['quick_clutch', 'quick_clutch', 'thick_hide'])).toEqual([]);
    expect(seen(['quick_clutch', 'quick_clutch', 'thick_hide', 'thick_hide'])).toEqual(['chitin_tide']);
    const n = lineages(['chitin_tide']);
    expect([n.swarm, n.carapace]).toEqual([1, 1]);
  });
});

describe('laws of the ground', () => {
  it('are on some regions, never the first, and reach the battle', () => {
    const seen = new Set();
    let free = 0;
    for (let seed = 1; seed < 40; seed++) {
      const run = R.newRun(seed);
      for (const n of run.nodes) {
        if (n.law) { expect(n.type).toBe('battle'); expect(n.front).toBeGreaterThan(0); expect(R.battleConfig(run, n).law).toBe(n.law); seen.add(n.law); } else if (n.type === 'battle') free++;
      }
    }
    const run = R.newRun(8);
    for (let f = 1; f < 6; f++) { const own = run.nodes.filter((n) => n.front === f && n.law).map((n) => n.law); expect(new Set(own).size).toBe(own.length); }
    expect([...seen].sort()).toEqual(LAWS.map((l) => l.id).sort());
    expect(free).toBeGreaterThan(20);
  });
});

describe('tangled strands', () => {
  it('can always be mended in the turns they promise, and pay by the turns spent', () => {
    for (let seed = 1; seed < 40; seed++) for (const front of [0, 2, 4]) {
      const t = newTangle(seed, front);
      expect([...t.order].sort((a, b) => a - b)).toEqual(t.order.map((_, i) => i));
      expect(t.par).toBeGreaterThan(0);
      expect(fewestTurns(t.order, t.par)).toBe(t.par);
    }
    const t = { order: [0, 1, 4, 3, 2, 5], par: 1, turns: 0 }, node = { tangle: t };
    expect(prizeOf(t).effect.codons).toBe(30);
    expect(R.turnTangle({}, node, 4, 2)).toBe(true);
    expect(t.order).toEqual([0, 1, 2, 3, 4, 5]);
    expect(prizeOf(t).effect.pick.rarity).toBe('rare');
    expect(R.turnTangle({}, node, 0, 1)).toBe(false);
  });
});

describe('tales', () => {
  const play = (seed, plant) => {
    const run = newRun(seed, 'choir'), seen = [];
    for (let guard = 0; guard < 60 && !run.won; guard++) {
      if (run.reward) { if (run.reward.id === 'tale') seen.push([run.reward.event.id, run.front, run.layer]); expect(claimReward(run, 0) ?? claimReward(run, 1) ?? claimReward(run, 2)).toBeTruthy(); continue; }
      delete run.splice;
      if (run.layer === plant && !run.planted) { run.planted = true; (run.tales ??= []).push({ id: 'foundling', due: run.front + 1 }); }
      const n = available(run)[0];
      enterRegion(run, n.id);
      completeRegion(run);
    }
    expect(run.won).toBe(true);
    expect(run.tales ?? []).toEqual([]);
    return seen;
  };
  it('every one that is started comes back before the end, chapter by chapter', () => {
    for (let l = 1; l < 13; l++) expect(play(l, l).filter(([id]) => id.startsWith('foundling')).map(([id]) => id), `planted at ${l}`).toEqual(['foundling', 'foundling_grown']);
  });
  it('are all begun by something, and never leave a page with no way on', () => {
    const begun = new Set([...EVENTS, ...TALES].flatMap((e) => e.choices.map((c) => c.effect.tale)).filter(Boolean));
    expect([...begun].sort()).toEqual(Object.keys(TALE_BY_ID).sort());
    for (const t of TALES) expect(t.choices.some((c) => !c.cost && !c.needs), t.id).toBe(true);
  });
  it('take their price', () => {
    const run = newRun(4, 'choir');
    run.tales = [{ id: 'lender', due: 0 }]; run.codons = 10;
    expect(ripen(run)).toBe(true);
    expect(claimReward(run, 0)).toBeNull();
    run.codons = 130;
    expect(claimReward(run, 0)).toBeTruthy();
    expect(run.codons).toBe(10);
  });
});

describe('Depths', () => {
  it('each depth adds to the last, and a win opens the next', () => {
    const at = (d) => newRun(77, 'choir', [], d), first = (r) => battleConfig(r, r.nodes.find((n) => n.layer === 0));
    expect(first(at(1)).boons[1].length).toBe(first(at(0)).boons[1].length + 1);
    expect(first(at(2)).start.biomass).toBe(Math.round(first(at(0)).start.biomass * 0.75));
    expect(costOf(at(3), 100)).toBe(115);
    const elites = (d) => { let n = 0; for (let s = 1; s < 60; s++) n += newRun(s, 'choir', [], d).nodes.filter((x) => x.type === 'elite').length; return n; };
    expect(elites(4)).toBeGreaterThan(elites(3) * 1.4);
    expect(first(at(5)).difficulty).toBeGreaterThan(first(at(4)).difficulty);
    expect(first(at(7)).perks.memory.mods['heart.organhp']).toBeCloseTo(0.8);
    const boss = (d) => at(d).nodes.find((n) => n.type === 'boss');
    expect(boss(8).rivalBoons.length).toBe(boss(7).rivalBoons.length + 2);
    expect(boss(8).affixes.length).toBe(2);
    expect(deepest({ wins: 0 })).toBe(0); expect(deepest({ wins: 2 })).toBe(1); expect(deepest({ wins: 2, depth: 99 })).toBe(MAX_DEPTH);
  });
});

describe('what a choice says', () => {
  it('names only things that exist', () => {
    const verbs = new Set(['common', 'rare', 'apex', 'boon', 'plasmid', 'plasmids', 'vials', 'vialIds', 'pick', 'splice', 'lose', 'swap', 'codons', 'essence', 'bonus', 'rivalBoon', 'difficulty', 'gamble', 'tale', 'slay', 'unlaw', 'vow']);
    const check = (e, at) => {
      for (const k of Object.keys(e)) expect(verbs.has(k), `${at}: ${k}`).toBe(true);
      if (e.splice) expect(SPLICES[e.splice], `${at}: ${e.splice}`).toBeTruthy();
      if (e.tale) expect(TALE_BY_ID[e.tale], `${at}: ${e.tale}`).toBeTruthy();
      for (const x of [e.gamble?.win, e.gamble?.lose]) if (x) check(x, at);
    };
    for (const ev of [...EVENTS, ...TALES]) for (const c of ev.choices) check(c.effect, `${ev.id}: ${c.text}`);
  });
  it('is what it does, to the number', () => {
    const all = [...[...EVENTS, ...TALES].flatMap((e) => e.choices.map((c) => [e.id, c])), ...FEAST_BONUSES.map((c) => ['feast', c]), ...REST_CHOICES.map((c) => ['rest', c])];
    for (const [id, c] of all) {
      const e = c.effect, say = c.text.replace(/−/g, '-'), at = `${id}: ${c.text}`;
      const nums = (x) => [Math.abs(x.codons ?? 0), x.essence, ...Object.values(x.bonus ?? {}).map(Math.abs)].filter(Boolean);
      for (const n of [...nums(e), ...nums(e.gamble?.win ?? {}), ...nums(e.gamble?.lose ?? {}), ]) expect(say.match(/\d+/g) ?? [], at).toContain(String(n));
      if (c.cost) expect(say, `${at} (the price is on the button, after discounts)`).not.toMatch(/pay \d/i);
      for (const x of [e, e.gamble?.win, e.gamble?.lose]) if (x?.codons < 0) expect(say, at).toContain(`lose ${-x.codons} Codons`);
      if (e.difficulty > 0) expect(say, at).toMatch(/fiercer/);
      if (e.difficulty < 0) expect(say, at).toMatch(/weak/);
      if (e.rivalBoon) expect(say, at).toMatch(new RegExp(`rivals gain ${e.rivalBoon} evolution`));
      if (e.slay || e.gamble?.win?.slay) expect(say, at).toMatch(/no champion rises on the next front that has one/i);
      if (e.unlaw) expect(say, at).toMatch(/laws of the next front are lifted/);
      if (e.gamble) expect(say, at).toMatch({ 50: /even odds/i, 34: /one chance in three/i, 60: /three chances in five/i, 65: /two chances in three/i }[Math.round(e.gamble.p * 100)]);
    }
  });
});

describe('echoing halls', () => {
  it('pay for pairs only, and close when the tries are spent', () => {
    let total = 0;
    for (let s = 1; s <= 60; s++) {
      const run = R.newRun(s, 'choir'), node = { seed: s * 977, id: 'e' }, e = R.openEchoes(run, node), seen = new Map(), key = (c) => `${c.kind}${c.id ?? c.n}`;
      expect(R.openEchoes(run, node)).toBe(e);
      const ask = (i) => { const out = R.askEcho(run, node, i); if (out) seen.set(i, key(e.cells[i])); return out; };
      while (!R.echoOver(e)) {
        const free = e.cells.map((c, i) => i).filter((i) => !e.cells[i].found), known = free.filter((i) => seen.has(i)), fresh = free.filter((i) => !seen.has(i));
        const twin = known.find((i) => known.some((j) => j !== i && seen.get(j) === seen.get(i)));
        const a = twin ?? fresh[0];
        ask(a);
        expect(R.askEcho(run, node, a)).toBe(null);
        ask(free.find((j) => j !== a && seen.get(j) === seen.get(a)) ?? fresh.find((j) => j !== a) ?? free.find((j) => j !== a));
      }
      total += e.cells.filter((c) => c.found).length / 2;
      expect(R.askEcho(run, node, e.cells.findIndex((c) => !c.found))).toBe(null);
    }
    console.log('pairs for a perfect memory', (total / 60).toFixed(2));
    expect(total / 60).toBeGreaterThan(2); expect(total / 60).toBeLessThan(5);
  });
});
