import { el, btn, text, toggle, keyed, cap } from './dom.js';
import { strainAllows } from '../config/units.js';
import { BUILDINGS, UNITS, RES, costList, recipeOf, makesOf, resName, mul } from './cfg.js';
import { resIcon, glyph, sigil } from './icons.js';

export const CATEGORIES = [
  ['Feed', ['extract']], ['Refine', ['refine']], ['Hatch', ['hatch']],
  ['Defend', ['defend']], ['Spread', ['spread']], ['Veins', ['logistics']],
];
export const buildKinds = (cats) => Object.keys(BUILDINGS).filter((k) => cats.includes(BUILDINGS[k].cat));
const catOf = (kind) => CATEGORIES.findIndex(([, c]) => c.includes(BUILDINGS[kind].cat));

export function portraitNode(game, kind, name) {
  const url = game.portrait?.(kind);
  if (url) return el('img', { class: 'portrait', src: url, alt: '' });
  return el('span', { class: 'portrait', html: sigil(name || BUILDINGS[kind]?.name || UNITS[kind]?.name) });
}
export function costNode(cost, pool) {
  return el('span', 'cost', costList(cost).map(([r, n]) =>
    el('span', { class: 'c' + (pool && pool[RES.indexOf(r)] < n ? ' short' : ''), title: resName(r), html: resIcon(r) }, el('span', 'num', Math.round(n)))));
}
export function recipeNode(def) {
  const r = recipeOf(def);
  if (!r) return null;
  const part = ([id, n]) => el('span', { class: 'c', html: resIcon(id) }, el('span', 'num', `${n} ${resName(id)}`));
  return el('div', 'recipe', r.in.map(part), el('span', 'arrow', '→'), r.out.map(part), el('span', 'num dim', ` / ${r.time}s`));
}

export function createBuildMenu(game) {
  let tab = 0, armed = false;
  const tabs = CATEGORIES.map(([name], i) => {
    const b = btn('tab', () => { tab = i; update(); }, el('span', { html: glyph('cat_' + name) }), el('span', null, name));
    b.setAttribute('role', 'tab');
    return b;
  });
  const grid = el('div', 'bgrid');
  const hint = el('div', 'bhint');
  const tip = el('div', { class: 'tip panel', hidden: true, role: 'tooltip' });
  const node = el('nav', { class: 'build panel', 'aria-label': 'Build organs' }, grid, hint, el('div', { class: 'tabs', role: 'tablist' }, tabs), tip);
  let tipKind = null;

  const freeLeft = (kind) => game.world.teams[game.local || 0].free?.[kind] || 0;
  const scaledCost = (def, kind) => {
    if (freeLeft(kind) > 0) return [];
    const m = mul(game.world.teams[game.local || 0], 'build.cost');
    return costList(def.cost).map(([r, n]) => [r, Math.ceil(n * m - 1e-9)]);
  };
  const lockedBy = (def) => {
    const need = [def.requires || []].flat();
    if (!need.length) return null;
    const own = new Set([...game.world.buildings.values()].filter((b) => b.team === (game.local || 0) && b.progress >= 1).map((b) => b.kind));
    const missing = need.find((k) => !own.has(k));
    return missing ? `Needs a ${BUILDINGS[missing]?.name || missing}` : null;
  };

  function choose(kind) {
    if (lockedBy(BUILDINGS[kind])) { game.audio?.ui('deny'); return; }
    tab = catOf(kind); armed = false;
    game.audio?.ui('click');
    if (kind === 'vein' && game.controls) game.controls.veinTool();
    else if (game.controls) game.controls.place(kind);
    else game.placement = { kind, rot: 0, res: null };
    update();
  }

  function showTip(kind) {
    tipKind = kind;
    const d = BUILDINGS[kind], pool = game.world.teams[game.local || 0].pool;
    const makes = makesOf(kind);
    tip.replaceChildren(
      el('h4', null, d.name, el('kbd', null, (d.hotkey || '').toUpperCase())),
      el('p', null, d.desc || ''),
      recipeNode(d) || '',
      makes ? el('p', 'dim', 'Hatches: ' + makes.filter((u) => strainAllows(game.world?.teams[game.local || 0].strain, u)).map((u) => UNITS[u]?.name || u).join(', ')) : '',
      el('div', 'stats num', el('span', null, `${d.hp} hp`), el('span', null, `${d.size}×${d.size}`), d.time ? el('span', null, `grows ${d.time}s`) : '', d.needsCreep ? el('span', null, 'needs creep') : ''),
      freeLeft(kind) ? el('p', null, `Remembered: the next ${freeLeft(kind)} cost nothing.`) : costNode(Object.fromEntries(scaledCost(d, kind)), pool),
      lockedBy(d) ? el('p', 'warn', lockedBy(d)) : '',
    );
    tip.hidden = false;
  }
  function hideTip() { tipKind = null; tip.hidden = true; }

  function update() {
    const world = game.world, team = world.teams[game.local || 0];
    tabs.forEach((t, i) => { toggle(t, 'on', i === tab); t.setAttribute('aria-selected', i === tab); });
    const kinds = buildKinds(CATEGORIES[tab][1]);
    keyed(grid, kinds.join(), () => kinds.map((kind) => {
      const d = BUILDINGS[kind];
      const b = btn('organ', () => choose(kind), el('kbd', null, (d.hotkey || '').toUpperCase()), portraitNode(game, kind), el('span', 'oname', d.name), el('span', 'ocost'));
      b.dataset.kind = kind;
      b.addEventListener('mouseenter', () => showTip(kind));
      b.addEventListener('focus', () => showTip(kind));
      b.addEventListener('mouseleave', hideTip);
      b.addEventListener('blur', hideTip);
      return b;
    }));
    toggle(grid, 'many', kinds.length > 6);
    for (const b of grid.children) {
      const kind = b.dataset.kind, d = BUILDINGS[kind], cost = scaledCost(d, kind), free = freeLeft(kind);
      const short = cost.some(([r, n]) => team.pool[RES.indexOf(r)] < n);
      const locked = !!lockedBy(d);
      toggle(b, 'short', short); toggle(b, 'locked', locked);
      toggle(b, 'on', game.placement?.kind === kind || (kind === 'vein' && game.controls?.mode === 'vein'));
      b.setAttribute('aria-label', `${d.name}${short ? ', cannot afford' : ''}${locked ? ', locked' : ''}`);
      const oc = b.lastChild;
      keyed(oc, free ? `free${free}` : cost.map(([r, n]) => `${r}${n}${team.pool[RES.indexOf(r)] < n}`).join(), () => (free ? el('span', 'num', 'free') : costNode(Object.fromEntries(cost), team.pool)));
    }
    const mode = game.controls?.mode;
    text(hint, armed ? 'Press an organ key · Esc cancels'
      : mode === 'vein' ? 'Drag: the vein follows your hand · Shift straightens · drag back to undo · right-click stops'
      : game.placement ? `Placing ${BUILDINGS[game.placement.kind]?.name} · R rotate · Shift repeat · right-click cancel`
      : 'B then a letter · V draws veins');
    toggle(node, 'armed', armed);
    if (tipKind && !kinds.includes(tipKind)) hideTip();
  }

  /** hotkey handling while build mode is armed. returns true if consumed */
  function key(k) {
    if (!armed) return false;
    const kind = Object.keys(BUILDINGS).find((id) => (BUILDINGS[id].hotkey || '').toLowerCase() === k);
    if (!kind) return false;
    choose(kind);
    return true;
  }
  return {
    node, update, key,
    arm(on = true) { armed = on; update(); },
    get armed() { return armed; },
  };
}
export { cap };
