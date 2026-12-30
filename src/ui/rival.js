// What is known of the rival mind: a small left-column panel, the boss's health bar, and wave warnings.
import { el, btn, text, toggle, show, width, keyed } from './dom.js';
import { BUILDINGS, UNITS, BOONS, STRAINS } from './cfg.js';
import { FACES } from '../config/faces.js';
import { findWave, compass } from './advice.js';
import { sigil } from './icons.js';
import { readPref, writePref } from './prefs.js';

export function createRival(game) {
  const mark = el('span', 'r-mark'), title = el('b'), sub = el('small', 'num'), body = el('div', 'r-body');
  let open = !!readPref('hud').rival;
  const head = btn('r-head', () => { open = !open; writePref('hud', { ...readPref('hud'), rival: open }); update(); }, mark, el('span', 'r-name', title, sub));
  const node = el('section', 'rival panel', head, body);

  const bossFill = el('i'), bossBar = el('div', 'boss-hp', bossFill), bossName = el('b', null, 'The First Hunger'), bossSeal = el('span', 'seals');
  const bossNode = el('div', { class: 'bossbar', hidden: true, role: 'status' }, bossName, bossBar, bossSeal);

  let world = null, known, scanAt = -1, warnAt = -99, wave = null, bossSeen = false;
  const me = () => game.local || 0;

  function reset(w) {
    world = w;
    known = { organs: new Set(), units: new Set() };
    scanAt = -1; warnAt = -99; wave = null; bossSeen = false;
    if (w?.boss) {
      text(bossName, FACES[w.boss.face].name);
      bossBar.replaceChildren(bossFill, ...w.boss.marks.map((t) => el('s', { style: `left:${t * 100}%` })));
    }
    node._strain = null; body._sig = null;
  }

  /** screen axes in world space, so "south" means the bottom of the screen and map */
  function axes() {
    const rig = game.rig;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    const c = rig?.screenToGround(cx, cy), u = rig?.screenToGround(cx, cy - 120), r = rig?.screenToGround(cx + 120, cy);
    if (!c || !u || !r) return { up: { x: 0, y: -1 }, right: { x: 1, y: 0 } };
    const unit = (p) => { const x = p.x - c.x, y = (p.z ?? p.y) - (c.z ?? c.y), l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
    return { up: unit(u), right: unit(r) };
  }

  function scan(warn) {
    const vis = world.vis[me()], seen = (x, y, min) => vis[Math.floor(y) * world.W + Math.floor(x)] >= min;
    for (const b of world.buildings.values()) if (b.team === 1 && BUILDINGS[b.kind].cat !== 'logistics' && seen(b.cx, b.cy, 2)) known.organs.add(b.kind);
    for (const u of world.units.values()) if (u.team === 1 && !u.hidden && seen(u.x, u.y, 2)) known.units.add(u.kind);
    const found = findWave(world, me());
    if (!found) { if (world.time - warnAt > 12) wave = null; return; }
    const heart = world.buildings.get(world.teams[me()].heartId);
    if (!heart) return;
    const { up, right } = axes();
    wave = { ...found, from: compass(found.x - heart.cx, found.y - heart.cy, up, right) };
    if (world.time - warnAt > 45) { warnAt = world.time; warn(wave); }
  }

  function update(warn = () => {}) {
    const w = game.world;
    if (!w) return;
    if (w !== world) reset(w);
    if (w.time - scanAt >= 1) { scanAt = w.time; scan(warn); }
    const team = w.teams[1];
    const strain = STRAINS[team.strain?.id || team.strain] || { name: 'Rival', color: '#7c9a2e' };
    if (node._strain !== strain) {
      node._strain = strain;
      mark.innerHTML = sigil(strain.name.replace(/^The /, ''), strain.color);
      text(title, strain.name);
      node.style.setProperty('--rival', strain.color);
    }
    const boons = team.boons || [];
    text(sub, `${boons.length} evolution${boons.length === 1 ? '' : 's'} known  ${open ? '▾' : '▸'}`);
    show(body, open);
    if (open) {
      const list = (set, table) => [...set].map((k) => table[k]?.name || k).join(', ') || 'nothing yet';
      keyed(body, [boons.join(), [...known.organs].join(), [...known.units].join()].join('/'), () => [
        el('p', 'dim', strain.desc || ''),
        el('p', null, el('span', 'lbl', 'Creatures seen '), list(known.units, UNITS)),
        el('p', null, el('span', 'lbl', 'Organs seen '), list(known.organs, BUILDINGS)),
        ...boons.map((id) => el('div', 'evo-row', el('b', null, BOONS[id]?.name || id), el('small', null, BOONS[id]?.desc || ''))),
      ]);
    }
    const heart = w.buildings.get(team.heartId);
    if (w.boss && heart) bossSeen ||= w.boss.sealed > 0 || w.vis[me()][Math.floor(heart.cy) * w.W + Math.floor(heart.cx)] >= 1;
    const lord = w.champion?.phase === 'here' && !w.champion.unit.dead ? w.champion.unit : null;
    if (lord && !w.boss) {
      text(bossName, w.champion.def.name); text(bossSeal, w.champion.def.desc);
      show(bossNode, true); toggle(document.body, 'has-boss', true);
      width(bossFill, lord.hp / lord.maxHp);
      return;
    }
    const boss = !!w.boss && bossSeen;
    show(bossNode, boss);
    toggle(document.body, 'has-boss', boss);
    if (boss) { bossNode.classList.toggle('sealed', !!w.boss.sealed); text(bossSeal, w.boss.sealed ? `Sealed: ${w.boss.sealed} Lesser Heart${w.boss.sealed === 1 ? '' : 's'} still beat${w.boss.sealed === 1 ? 's' : ''}` : ''); }
    if (boss) width(bossFill, heart ? heart.hp / heart.maxHp : 0);
  }

  return { node, bossNode, update, get wave() { return wave; } };
}
