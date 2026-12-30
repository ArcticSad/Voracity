import { VOW_BY_ID } from '../config/vows.js';
import { LAW_BY_ID } from '../config/laws.js';
import { OMEN_BY_ID, OMEN_TIMING } from '../config/omens.js';
import { STRAINS } from './cfg.js';
import { goalOf } from '../sim/milestones.js';
import { lineageRow } from './genecard.js';
import { PLASMID_BY_ID, VIAL_BY_ID } from '../config/plasmids.js';
import { el, btn, text, toggle, show, width, keyed, fmtTime } from './dom.js';
import { RES, resName, BOONS, POWERS } from './cfg.js';
import { markText, RULE } from './wither.js';
import { resIcon, glyph } from './icons.js';
import { readPref, writePref } from './prefs.js';

export function createHud(game, api) {
  const res = RES.map((id) => {
    const amt = el('b', 'num'), rate = el('span', 'rate num');
    const node = el('div', { class: 'res', title: resName(id), html: resIcon(id) },
      el('div', 'res-t', el('span', 'res-n', resName(id)), el('div', 'res-v', amt, rate)));
    return { node, amt, rate };
  });
  const psy = el('b', 'num'), psyBar = el('i');
  const clock = el('b', 'clock num');
  const quick = el('span', { class: 'quickening', hidden: true, title: `The Quickening: Hearts no longer mend, organs soften, broods hatch faster. ${RULE}` }, 'Quickening');
  const speedBtns = [[0, 'pause', 'Pause (P)'], [1, 'play', 'Normal speed'], [2, 'fast', 'Double speed']].map(([v, g, label]) =>
    btn('icb', () => { if (v === 0) game.setPaused(true); else { game.setSpeed(v); game.setPaused(false); } }, el('span', { html: glyph(g) })));
  speedBtns.forEach((b, i) => { b.title = ['Pause (P)', 'Normal speed', 'Double speed'][i]; b.setAttribute('aria-label', b.title); });
  const menuBtn = btn('icb', () => api.openPause(), el('span', { html: glyph('menu') }));
  menuBtn.title = 'Menu (Esc)'; menuBtn.setAttribute('aria-label', 'Menu');

  const topbar = el('header', 'topbar',
    el('div', 'res-row', res.map((r) => r.node)),
    el('div', 'top-right',
      el('div', { class: 'psyche', title: 'Psyche: how many creatures your mind can hold. Grow Synapses for more.', html: glyph('psyche') },
        el('div', null, el('div', null, el('span', 'lbl', 'Psyche '), psy), el('div', 'bar thin', psyBar))),
      quick, clock, el('div', 'speed', speedBtns), menuBtn));

  const msList = el('ol', 'ms-list');
  const msCount = el('span', 'num dim'), msFold = el('span', 'fold');
  const fold = (on) => { msList.hidden = on; msFold.textContent = on ? '▸' : '▾'; };
  const msHead = btn('ms-head', () => { const on = !msList.hidden; fold(on); writePref('hud', { ...readPref('hud'), ms: on }); msHead.setAttribute('aria-expanded', !on); },
    el('h3', null, 'Hungers ', msCount, msFold));
  fold(!!readPref('hud').ms);
  const evoList = el('div', { class: 'evo-list', hidden: true });
  const evoBtn = btn('evo-btn', () => api.toggleEvo());
  const evo = el('div', 'evo', evoBtn, evoList);
  const powers = el('div', { class: 'powers', hidden: true });
  // the Omen, while there is one: what it is, what it gives, whose it is becoming
  const omName = el('b'), omGift = el('small'), omState = el('span', 'num dim'), omBar = el('i');
  const omen = btn('omen panel', () => { const a = game.world?.omens?.active; if (a) game.rig?.focus(a.x, a.y); }, el('span', 'om-h', omName, omState), omGift, el('span', 'bar thin', omBar));
  omen.hidden = true;
  omen.title = 'Look at it. Bodies standing in the circle claim it.';
  const raceMine = el('span', 'pips'), raceFoe = el('span', 'pips'), race = el('div', { class: 'race panel', hidden: true, title: LAW_BY_ID.oracle.desc }, el('b', null, LAW_BY_ID.oracle.name), el('div', null, el('span', null, 'You'), raceMine), el('div', null, el('span', null, 'Rival'), raceFoe));
  // what was sworn for this battle, and how it stands
  const vowName = el('b'), vowSay = el('small'), vowState = el('span', 'num'), vowBox = el('div', { class: 'vow panel', hidden: true }, el('span', 'om-h', vowName, vowState), vowSay);
  function updateVow(world) {
    const vow = VOW_BY_ID[game.run?.vow];
    show(vowBox, !!vow);
    if (!vow) return;
    const t = world.teams[game.local || 0], s = { ...t.stats, time: world.time, hungers: t.milestones.done.size }, ok = vow.kept(s);
    text(vowName, vow.name); text(vowSay, vow.say); text(vowState, vow.most && !ok ? 'broken' : !vow.most && ok ? 'kept' : vow.show(s));
    toggle(vowBox, 'broken', vow.most && !ok); toggle(vowBox, 'kept', !vow.most && ok);
  }
  function updateRace(world) {
    const goal = LAW_BY_ID[world.law]?.omens?.race;
    show(race, !!goal);
    if (!goal) return;
    const me = game.local || 0;
    for (const [node, t] of [[raceMine, me], [raceFoe, 1 - me]]) {
      const n = world.teams[t].stats.omens ?? 0;
      node.style.setProperty('--pip', STRAINS[world.teams[t].strain]?.accent ?? '#fff');
      keyed(node, `${n}/${goal}`, () => Array.from({ length: goal }, (_, i) => el('i', i < n ? 'on' : '')));
    }
  }
  function updateOmen(world) {
    updateRace(world);
    updateVow(world);
    const a = world.omens?.active;
    show(omen, !!a);
    if (!a) return;
    const def = OMEN_BY_ID[a.id], me = game.local || 0, open = a.phase === 'open';
    omen.style.setProperty('--omen', def.color);
    text(omName, def.name);
    text(omGift, def.gift);
    text(omState, !open ? `opens in ${Math.ceil(a.left)}s` : a.contested ? 'contested' : a.claim > 0 && a.by === me ? 'yours soon' : a.claim > 0 ? 'the rival\'s soon' : a.left > 0 ? `${Math.ceil(a.left)}s` : 'closing');
    toggle(omen, 'fight', a.contested);
    width(omBar, open ? a.claim : 1 - a.left / OMEN_TIMING.warn);
    omBar.style.background = open && a.by >= 0 ? STRAINS[world.teams[a.by].strain]?.color ?? def.color : def.color;
  }
  const left = el('aside', 'leftcol', race, vowBox, omen,
    el('section', 'panel ms', msHead, msList), powers, evo);

  // ---- net rate: pool delta over a 5 s window of sim time ----
  let hist = [], histWorld = null;
  function rates(world, pool) {
    if (histWorld !== world) { histWorld = world; hist = []; }
    const t = world.time;
    const last = hist[hist.length - 1];
    if (!last || t - last.t >= 0.5) hist.push({ t, p: Array.from(pool) });
    while (hist.length > 2 && t - hist[0].t > 5.2) hist.shift();
    const a = hist[0], dt = t - a.t;
    return dt > 0.9 ? Array.from(pool, (v, i) => (v - a.p[i]) / dt) : null;
  }

  function update() {
    const world = game.world, team = world.teams[game.local || 0];
    const rt = rates(world, team.pool);
    for (let i = 0; i < res.length; i++) {
      const v = team.pool[i], r = rt ? rt[i] : 0;
      text(res[i].amt, Math.floor(v));
      text(res[i].rate, Math.abs(r) < 0.05 ? '·' : (r > 0 ? '+' : '−') + Math.abs(r).toFixed(Math.abs(r) >= 10 ? 0 : 1));
      toggle(res[i].rate, 'neg', r <= -0.05);
      toggle(res[i].rate, 'pos', r >= 0.05);
      toggle(res[i].node, 'empty', v < 1 && Math.abs(r) < 0.05);
    }
    text(psy, `${Math.round(team.psyche)}/${Math.round(team.psycheCap)}`);
    width(psyBar, team.psyche / team.psycheCap);
    toggle(psy, 'warn', team.psyche >= team.psycheCap - 0.5);
    text(clock, fmtTime(world.time));
    show(quick, !!world.quickening);
    if (world.quickening) text(quick, markText(world, game.local || 0));
    const sp = game.paused ? 0 : game.speed > 1 ? 2 : 1;
    speedBtns.forEach((b, i) => { toggle(b, 'on', i === sp); b.setAttribute('aria-pressed', i === sp); });

    // milestones: three nearest to completion
    const done = team.milestones.done, prog = team.milestones.progress || {};
    const all = world.hungers ?? [];
    const open = all.filter((m) => !done.has(m.id)).map((m) => {
      const goal = goalOf(team, m);
      const raw = team.stats?.[m.stat];
      // stats are exact; progress[id] is the same thing as a 0..1 fraction
      const cur = (m.res ? raw?.[RES.indexOf(m.res)] : raw) ?? (prog[m.id] ?? 0) * goal;
      return { m, goal, cur: Math.min(cur, goal), f: Math.min(1, cur / goal) };
    }).sort((a, b) => b.f - a.f).slice(0, 3);
    text(msCount, `${done.size}/${all.length}`);
    keyed(msList, open.map((o) => o.m.id).join(), () => open.map((o) =>
      el('li', { title: o.m.desc || '' }, el('div', 'ms-h', el('span', null, o.m.name), el('span', 'num dim')), el('small', null, o.m.desc || ''), el('div', 'bar thin', el('i')))));
    open.forEach((o, i) => {
      const li = msList.children[i];
      text(li.querySelector('.num'), o.goal > 1 ? `${Math.floor(o.cur)}/${o.goal}` : '');
      width(li.querySelector('i'), o.f);
    });

    updateOmen(world);

    // powers
    const ps = team.powers || [];
    show(powers, ps.length > 0);
    keyed(powers, ps.map((p) => p.id).join(), () => ps.map((p, i) => {
      const b = btn('power', () => game.controls?.power(p.id), el('i', 'cool'), el('span', 'pname', powerName(p.id)), el('kbd', null, ['Z', 'X', 'C', 'F'][i] || ''));
      b.title = POWERS[p.id]?.desc || '';
      return b;
    }));
    ps.forEach((p, i) => {
      const b = powers.children[i]; if (!b) return;
      const left = powerCooldown(p);
      toggle(b, 'ready', left <= 0);
      width(b.firstChild, left > 0 ? left / (POWERS[p.id]?.cd || left) : 0);
      text(b.children[1], left > 0 ? `${powerName(p.id)} ${Math.ceil(left)}s` : powerName(p.id));
    });

    const own = team.boons || [];
    const items = [...(team.plasmids ?? []).map((id) => [PLASMID_BY_ID[id], 'ring']), ...(team.vials ?? []).map((id) => [VIAL_BY_ID[id], 'vial'])].filter(([x]) => x);
    show(evo, own.length + items.length > 0);
    text(evoBtn, `Evolutions ${own.length}  ·  Tab`);
    keyed(evoList, own.join() + items.length, () => {
      const count = {};
      own.forEach((id) => (count[id] = (count[id] || 0) + 1));
      return [lineageRow(own), ...items.map(([it, cls]) => el('div', `evo-row k-${cls}`, el('b', null, it.name), el('small', null, it.desc))), ...Object.entries(count).map(([id, n]) => {
        const b = BOONS[id] || { name: id, desc: '' };
        return el('div', `evo-row fam-${b.family}${b.cross ? ` x-${b.cross[1]}` : ''}`, el('b', null, b.name + (n > 1 ? ` ×${n}` : '')), el('small', null, b.desc));
      })];
    });
  }
  const toggleEvo = () => { evoList.hidden = !evoList.hidden; };
  return { nodes: [topbar, left], left, update, toggleEvo };
}

export const powerName = (id) => POWERS[id]?.name || id;
export const powerCooldown = (p) => (p.ready === true ? 0 : Math.max(0, p.cd || 0));
