import { el, btn, text, toggle, width, keyed, show, cap } from './dom.js';
import { SIG } from '../sim/signatures.js';
import { unitStat, has, PAGE } from '../sim/mods.js';
import { strainAllows } from '../config/units.js';
import { BUILDINGS, UNITS, RES, resName, recipeOf, makesOf, costList } from './cfg.js';
import { resIcon } from './icons.js';
import { portraitNode, costNode, recipeNode } from './buildmenu.js';
import { createMeter, needsOf, suppliedTo } from './flow.js';

const short = (list) => list.map(resName).join(' and ').toLowerCase();

/** anything beside a siphon that could take its matter */
function hasOutlet(world, b) {
  return [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => {
    const t = world.buildings.get(world.occ[(b.y + dy) * world.W + b.x + dx]);
    const cat = t && t.team === b.team ? BUILDINGS[t.kind].cat : null;
    return cat === 'refine' || cat === 'hatch' || (cat === 'logistics' && t.kind !== 'siphon' && !(t.kind === 'vein' && t.x + [1, 0, -1, 0][t.rot] === b.x && t.y + [0, 1, 0, -1][t.rot] === b.y));
  });
}

/** Plain-language state of an organ: [text, severity] */
export function organStatus(world, b) {
  const def = BUILDINGS[b.kind], team = world.teams[b.team];
  if (b.progress < 1) return [`Growing: ${Math.round(b.progress * 100)}%`, 'info'];
  const makes = makesOf(b.kind);
  if (def.cat === 'hatch') {
    if (!b.make) return ['Dormant: choose a brood', 'warn'];
    if (b.working) return [`Gestating ${UNITS[b.make].name}`, 'ok'];
    const u = UNITS[b.make];
    if (b.stall === 'blocked') return ['Blocked: no room beside it to hatch', 'warn'];
    if (b.stall === 'psyche' || team.psyche + u.psyche > team.psycheCap) return ['Stalled: psyche is full. Grow a Synapse', 'warn'];
    const lack = costList(u.cost).filter(([r, n]) => (b.inv?.[RES.indexOf(r)] || 0) < n).map((e) => e[0]);
    if (lack.length) return [`Starved: needs ${short(lack)}`, 'bad'];
    return ['Ready to hatch', 'ok'];
  }
  if (def.cat === 'refine') {
    if (b.stall === 'blocked') return ['Backed up: lay a vein to carry its output away', 'warn'];
    if (b.working) return ['Digesting', 'ok'];
    const r = recipeOf(def);
    if (r) {
      const lack = r.in.filter(([id, n]) => (b.inv?.[RES.indexOf(id)] || 0) < n).map((e) => e[0]);
      if (lack.length) return [`Starved: needs ${short(lack)}`, 'bad'];
    }
    return ['Backed up: lay a vein to carry its output away', 'warn'];
  }
  if (def.cat === 'extract') {
    return b.working ? ['Feeding', 'ok'] : ['Backed up: lay a vein from its side', 'warn'];
  }
  if (b.kind === 'siphon') {
    if (!b.res && b.res !== 0) return ['Idle: choose what to draw', 'warn'];
    if (!hasOutlet(world, b)) return ['Blocked: drag a vein out of it', 'warn'];
    const id = typeof b.res === 'number' ? RES[b.res] : b.res;
    if ((team.pool[RES.indexOf(id)] || 0) < 1) return [`Starved: reserves hold no ${resName(id).toLowerCase()}`, 'bad'];
    return [`Drawing ${resName(id).toLowerCase()} from the Heart`, 'ok'];
  }
  if (b.kind === 'valve') return b.res == null ? ['No filter set', 'warn'] : ['Filtering', 'ok'];
  if (def.cat === 'defend') return [b.kind === 'carapace' ? 'Holding' : b.targetId ? 'Striking' : 'Watching', 'ok'];
  return makes ? ['Idle', 'info'] : ['Living', 'ok'];
}

export function createSelection(game) {
  const node = el('section', { class: 'sel panel', hidden: true, 'aria-label': 'Selection' });
  let live = null; // updater for the current layout
  const meter = createMeter();
  let metered = null;
  const issue = (c) => game.issue(c);
  const world = () => game.world;
  const local = () => game.local || 0;
  const thing = (id) => world().units.get(id) || world().buildings.get(id);


  /** a body as its genome has made it: figures an evolution has raised are lit, lowered ones dimmed */
  function bodyLine(o, def) {
    const w = world(), team = w.teams[o.team], wild = team.kind === 'neutral';
    const book = 1 + PAGE * (o.pages ?? 0), prey = has(team, 'selection') ? 1 + 0.04 * Math.min(10, o.kills ?? 0) : 1;
    const now = (k) => (wild ? def[k] : unitStat(w, team, o.kind, k)) ?? 0;
    const row = (name, k, by = 1, digits = 1, less = false, unit = '') => {
      const v = +(now(k) * by).toFixed(digits), base = def[k] ?? 0, up = less ? v < base : v > base;
      return [name, v + unit, v === base ? '' : up ? 'up' : 'down'];
    };
    const s = [];
    if (def.dmg) s.push(row('Damage', 'dmg', book * prey, 0), row('Range', 'range'), row('Cooldown', 'cd', 1, 2, true, 's'));
    if (def.heal) s.push(row('Heals', 'heal', 1, 0, false, '/s'));
    s.push(row('Speed', 'speed'));
    if (now('armor')) s.push(row('Armour', 'armor', 1, 0));
    if (def.rewrites) s.push(['Pages', `${o.pages ?? 0}/${has(team, 'openbook') ? SIG.book.open : SIG.book.pages}`, o.pages ? 'up' : '']);
    else if (o.kills) s.push(['Kills', o.kills, '']);
    return s;
  }

  const rootButton = (units) => btn('act', () => issue({ t: 'root', units }), 'Root / uproot', el('kbd', null, 'G'));

  // one row: who it is, what it is doing, what you can tell it
  function single(t) {
    const isUnit = !!UNITS[t.kind] || t.size === undefined;
    const def = (isUnit ? UNITS[t.kind] : BUILDINGS[t.kind]) || { name: cap(t.kind), desc: '' };
    const mine = t.team === local();
    const cat = def.cat;
    const hpBar = el('i'), hpTxt = el('span', 'num');
    const status = el('div', 'status'), prog = el('i'), progWrap = el('div', 'bar craft', prog);
    const inv = el('div', 'inv'), supply = el('div', 'supply num');
    const acts = el('div', 'sel-act'), figures = el('dl', 'stats num');
    const head = el('div', 'sel-id', portraitNode(game, t.kind, def.name), el('div', 'bar hp', hpBar), hpTxt);
    const desc = mine && (cat === 'hatch' || cat === 'refine') ? '' : el('p', { class: 'desc', title: def.desc || '' }, def.desc || '');
    const body = el('div', 'sel-body',
      el('h2', null, def.name, t.team === 2 ? el('em', 'foe', 'wild') : mine ? '' : el('em', 'foe', 'rival')),
      isUnit ? [desc, figures] : [status, progWrap, supply, desc, inv, mine && cat === 'refine' ? recipeNode(def) || '' : '']);
    if (mine && !isUnit) {
      if (cat === 'hatch') {
        const picks = (makesOf(t.kind) || []).filter((k) => strainAllows(world().teams[local()].strain, k)).map((k) => {
          const u = UNITS[k];
          const b = btn('brood', () => issue({ t: 'make', id: t.id, unit: k }), portraitNode(game, k), el('span', null, u.name), costNode(u.cost));
          b.title = `${u.desc}  (${u.psyche} psyche, ${u.time}s)`;
          b.dataset.k = k;
          return b;
        });
        const stop = btn('brood stop', () => issue({ t: 'make', id: t.id, unit: null }), el('span', null, 'Halt'));
        stop.dataset.k = '';
        acts.append(el('div', 'broods', picks, stop));
      }
      if (t.kind === 'siphon' || t.kind === 'valve') {
        const picks = RES.map((id) => {
          const b = btn('rpick', () => issue({ t: 'config', id: t.id, res: id }), el('span', { html: resIcon(id) }));
          b.title = resName(id); b.setAttribute('aria-label', resName(id)); b.dataset.r = id;
          return b;
        });
        acts.append(el('div', 'lbl', t.kind === 'siphon' ? 'Draw from the Heart' : 'Let straight through'), el('div', 'rpicks', picks));
      }
      const row = el('div', 'extra',
        cat === 'hatch' ? btn('act', () => game.controls?.rally(), 'Set rally', el('kbd', null, 'right-click')) : '',
        t.kind !== 'heart' ? btn('act danger', () => issue({ t: 'demolish', ids: [t.id] }), 'Demolish', el('kbd', null, 'Del')) : '');
      if (row.childElementCount) acts.append(row);
    }
    if (mine && isUnit && def.roots) acts.append(el('div', 'extra', rootButton([t.id])));
    node.replaceChildren(head, body, ...(acts.childElementCount ? [acts] : []));
    node.dataset.mode = 'single';
    live = () => {
      const o = thing(t.id);
      if (!o) return;
      width(hpBar, o.hp / o.maxHp);
      toggle(hpBar, 'low', o.hp / o.maxHp < 0.35);
      text(hpTxt, `${Math.ceil(o.hp)}/${Math.ceil(o.maxHp)}`);
      if (isUnit) {
        const rows = bodyLine(o, def);
        keyed(figures, rows.join(';'), () => rows.map(([k, v, how]) => el('div', how, el('dt', null, k), el('dd', null, v))));
        return;
      }
      const [msg, sev] = organStatus(world(), o);
      text(status, msg);
      status.className = 'status ' + sev;
      show(status, mine);
      const p = o.progress < 1 ? o.progress : o.craft;
      show(progWrap, mine && (o.progress < 1 || ['hatch', 'refine', 'extract'].includes(def.cat)));
      width(prog, p);
      const needs = mine ? needsOf(o) : [];
      const lines = needs.length ? suppliedTo(world(), o) : null;
      const rows = needs.map(([r, n]) => {
        const i = RES.indexOf(r), rate = meter.rate(o, i);
        return [r, n, Math.floor(o.inv[i]), rate === null ? '…' : rate.toFixed(1), lines.has(r)];
      });
      keyed(supply, rows.join(';') + o.make, () => rows.map(([r, n, have, rate, linked]) =>
        el('div', { class: 'need' + (have < n ? ' short' : ''), title: `Needs ${n} ${resName(r).toLowerCase()} per ${o.make && def.cat === 'hatch' ? 'creature' : 'cycle'}. Holds ${have}. ${linked ? `Receiving ${rate} a second.` : 'No vein brings it.'}` },
          el('span', { html: resIcon(r) }), el('span', null, `${n} ${resName(r).toLowerCase()} each · ${have} held · ${linked ? `+${rate}/s` : 'no vein brings it'}`))));
      // machine outputs are the only stock not already listed above
      const held = mine && o.inv && t.kind !== 'heart' ? RES.map((id, i) => [id, Math.floor(o.inv[i])]).filter((e) => e[1] > 0 && !needs.some(([r]) => r === e[0])) : [];
      keyed(inv, held.join(), () => held.map(([id, n]) => el('span', { class: 'c', title: resName(id), html: resIcon(id) }, el('span', 'num', n))));
      for (const b of acts.querySelectorAll('.brood')) toggle(b, 'on', (o.make || '') === b.dataset.k);
      const cur = typeof o.res === 'number' ? RES[o.res] : o.res;
      for (const b of acts.querySelectorAll('.rpick')) toggle(b, 'on', cur === b.dataset.r);
    };
  }

  function multi(list) {
    const groups = new Map();
    for (const t of list) (groups.get(t.kind) || groups.set(t.kind, []).get(t.kind)).push(t.id);
    const cells = [...groups].map(([kind, ids]) => {
      const def = UNITS[kind] || BUILDINGS[kind] || { name: kind };
      const bar = el('i');
      const b = btn('group', (e) => {
        if (e.shiftKey) ids.forEach((id) => game.selection.delete(id));
        else { game.selection.clear(); ids.forEach((id) => game.selection.add(id)); }
      }, portraitNode(game, kind, def.name), el('b', 'num', ids.length), el('span', null, def.name), el('div', 'bar hp thin', bar));
      b.title = `${def.name}: click to keep only these, shift-click to remove`;
      return { b, bar, ids };
    });
    const allUnits = list.every((t) => t.size === undefined);
    node.replaceChildren(
      el('div', 'sel-head', el('h2', null, `${list.length} ${allUnits ? 'creatures' : 'selected'}`),
        allUnits ? el('div', 'orders',
          btn('act', () => game.controls?.attackMove(), 'Attack-move', el('kbd', null, 'A')),
          btn('act', () => issue({ t: 'stop', units: [...game.selection] }), 'Stop', el('kbd', null, 'S')),
          btn('act', () => issue({ t: 'hold', units: [...game.selection] }), 'Hold', el('kbd', null, 'H')),
          list.some((t) => UNITS[t.kind].roots && t.team === local()) ? rootButton(list.filter((t) => UNITS[t.kind].roots).map((t) => t.id)) : '') : ''),
      el('div', 'groups', cells.map((c) => c.b)));
    node.dataset.mode = 'multi';
    live = () => {
      for (const c of cells) {
        let hp = 0, max = 0;
        for (const id of c.ids) { const o = thing(id); if (o) { hp += o.hp; max += o.maxHp; } }
        width(c.bar, max ? hp / max : 0);
      }
    };
  }

  function update() {
    const w = world();
    if (w !== metered) { metered = w; meter.clear(); }
    for (const b of w.buildings.values()) if (b.team === local() && (b.kind in BUILDINGS) && ['hatch', 'refine'].includes(BUILDINGS[b.kind].cat)) meter.sample(b, w.time);
    const list = [];
    for (const id of game.selection) {
      const t = thing(id);
      if (t && !t.dead) list.push(t); else game.selection.delete(id);
    }
    show(node, list.length > 0);
    const sig = list.length ? list.map((t) => t.id).join() : '';
    if (sig !== node._sig) {
      node._sig = sig; live = null;
      if (list.length === 1) single(list[0]); else if (list.length) multi(list);
    }
    live?.();
  }
  return { node, update };
}
