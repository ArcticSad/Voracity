// createUI(game): the DOM layer. HUD diffs at ~10 Hz; pages are built when shown.
import { CHAMPION, CHAMPION_BY_ID } from '../config/champions.js';
import { FACES } from '../config/faces.js';
import { traitsOf } from '../config/boons.js';
import { MARK_TEXT } from './genecard.js';
import { GENE } from '../render/geneart.js';
import { createVoice } from './voice.js';
import { OMEN_BY_ID } from '../config/omens.js';
import './styles.css';
import './genome.css';
import { el, show, toggle } from './dom.js';
import { BUILDINGS, BOONS, STRAINS, MILESTONES } from './cfg.js';
import { createHud } from './hud.js';
import { createSelection } from './selection.js';
import { createBuildMenu } from './buildmenu.js';
import { createMinimap } from './minimap.js';
import { createBoonScreen } from './boons.js';
import { createOnboarding } from './onboarding.js';
import { createScreens } from './screens.js';
import { createOverlay } from './overlay.js';
import { createRival } from './rival.js';
import { weaker, whose, warnAt } from './wither.js';
import { loadSettings } from '../meta/save.js';

/** grows with the window so 1440p and 4K keep the 900p proportions; narrow windows hold it back */
export const autoScale = () => Math.round(Math.max(1, Math.min(innerHeight / 1000, innerWidth / 1600)) * 100) / 100;

export function createUI(game) {
  let screen = 'title', overlay = null, pausedBefore = false, last = 0, battleWorld = null;
  let organHp = new Map(), rivalSeen = 0, alertAt = -99, warned = null;
  let traitsSeen = new Set();

  const api = { openPause: () => ui.openPause(), toggleEvo: () => hud.toggleEvo() };
  const hud = createHud(game, api);
  const selection = createSelection(game);
  const build = createBuildMenu(game);
  const minimap = createMinimap(game);
  const boons = createBoonScreen(game);
  const guide = createOnboarding(game);
  const overlay_ = createOverlay(game);

  const rival = createRival(game);
  hud.left.append(rival.node);
  const hudRoot = el('div', 'hud', hud.nodes, rival.bossNode, minimap.node, selection.node, build.node, guide.node);
  const screenRoot = el('div', 'screens');
  const overlayRoot = el('div', 'overlays');
  const voice = createVoice(game);
  const toasts = el('div', { class: 'toasts', 'aria-live': 'polite' });
  const worldRoot = el('div', 'world', overlay_.node, overlay_.chooser);
  hudRoot.append(voice.node);
  const root = el('div#vui', null, worldRoot, hudRoot, screenRoot, boons.node, overlayRoot, toasts);
  document.body.append(root);
  hudRoot.addEventListener('contextmenu', (e) => e.preventDefault());
  // clicking a HUD button must not leave focus that swallows Space
  hudRoot.addEventListener('click', (e) => e.target.closest?.('button')?.blur());

  let scaleSetting = 'auto';
  const rescale = () => root.style.setProperty('--ui', scaleSetting === 'auto' ? autoScale() : scaleSetting);
  function applySetting(k, v) {
    if (k === 'uiScale') { scaleSetting = v; rescale(); }
  }
  applySetting('uiScale', (game.settings || loadSettings()).uiScale || 'auto');
  addEventListener('resize', rescale);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const setReduced = () => document.body.classList.toggle('reduced', reduced.matches);
  reduced.addEventListener?.('change', setReduced);
  setReduced();

  const screens = createScreens(game, {
    show: (n, d) => ui.show(n, d),
    toast: (m) => ui.toast(m),
    closePause: () => ui.closePause(),
    applySetting,
    resetGuide: () => guide.reset(),
    back(to) {
      if (to === 'pause') setOverlay('pause');
      else if (overlay) setOverlay(null);
      else ui.show(to || 'title');
    },
  });

  function setOverlay(name, data) {
    overlay = name;
    overlayRoot.replaceChildren();
    if (name) {
      overlayRoot.append(screens[name](data));
      overlayRoot.querySelector('button')?.focus({ preventScroll: true });
    }
  }

  /** at most two on screen, short-lived; rival evolutions share one line */
  function toast(msg, cls = '') {
    let t = [...toasts.children].find((c) => (cls === 'rival' ? c.classList.contains('rival') : c.dataset.msg === msg));
    if (t && cls === 'rival') {
      t._names.push(msg);
      t.textContent = `The rival evolves: ${t._names.join(', ')}`;
    } else if (t) return;
    else {
      t = el('div', 'toast ' + cls, cls === 'rival' ? `The rival evolves: ${msg}` : msg);
      t.dataset.msg = msg;
      t._names = [msg];
      toasts.append(t);
      while (toasts.children.length > 2) (toasts.querySelector('.toast:not(.trait):not(.face)') ?? toasts.firstChild).remove();
    }
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.remove(), cls === 'rival' ? 3500 : cls === 'alarm epoch' ? 6000 : cls === 'trait' ? 7000 : cls === 'face' ? 14000 : cls === 'alarm' ? 3000 : 2200);
  }

  function alert(x, y, msg) {
    const now = performance.now() / 1000;
    game.lastAlert = { x, y };
    minimap.ping(x, y);
    if (now - alertAt > 9) {
      alertAt = now;
      toast(`${msg}  ·  Space to look`, 'alarm');
      game.audio?.ui('alert');
    }
  }

  function waveWarning(w) {
    game.lastAlert = { x: w.x, y: w.y };
    minimap.ping(w.x, w.y);
    toast(`A wave approaches from the ${w.from}  ·  Space to look`, 'alarm');
    game.audio?.ui('alert');
  }

  function watch(world) {
    const me = game.local || 0;
    const next = new Map();
    for (const b of world.buildings.values()) {
      if (b.team !== me) continue;
      next.set(b.id, b.hp);
      const was = organHp.get(b.id);
      if (was !== undefined && b.hp < was - 0.5) alert(b.cx, b.cy, b.kind === 'heart' ? 'Your Heart is under attack' : `Your ${BUILDINGS[b.kind]?.name || 'organ'} is being torn apart`);
    }
    organHp = next;
    const rival = world.teams[1];
    if (rival?.boons.length > rivalSeen) {
      for (const id of rival.boons.slice(rivalSeen)) {
        if (BOONS[id]) toast(BOONS[id].name, 'rival');
      }
      rivalSeen = rival.boons.length;
    }
    readTraits(world);
  }

  /** A lineage that comes to expression: say what it does, and what it did to the bodies. */
  function readTraits(world, silent) {
    for (const t of [0, 1]) {
      const all = traitsOf(world.teams[t]?.boons ?? []);
      for (const x of all) {
        const key = `${t}${x.family}${x.tier}`;
        if (traitsSeen.has(key)) continue;
        traitsSeen.add(key);
        if (silent) continue;
        const mine = t === (game.local || 0);
        toast(mine ? `${x.name}. ${x.desc} ${MARK_TEXT[x.family][x.tier - 1]}` : `The rival is ${x.name} now: ${x.desc}`, 'trait');
        const n = toasts.lastElementChild; n?.style.setProperty('--gene', GENE[x.family][0]);
      }
    }
  }

  function newBattle(world) {
    battleWorld = world;
    organHp = new Map();
    rivalSeen = world.teams[1]?.boons.length || 0;
    traitsSeen = new Set(); readTraits(world, true);
    toasts.replaceChildren();
    const face = FACES[world.boss?.face];
    if (face) toast(`${face.name}. ${face.desc}`, 'face');
    overlay_.reset();
    boons.close();
    selection.node._sig = null;
    game.lastAlert = null;
    game.controls?.reset?.();
  }

  const ui = {
    show(name, data) {
      if (name === 'pause') { ui.openPause(); return; }
      // codex and settings opened from the pause menu float over the battle
      if ((name === 'codex' || name === 'settings') && screen === 'battle') { setOverlay(name, data); return; }
      setOverlay(null);
      screen = name;
      const inBattle = name === 'battle';
      // battle news does not follow the player onto the result and planet screens
      if (!inBattle) toasts.replaceChildren();
      show(hudRoot, inBattle);
      show(worldRoot, inBattle);
      screenRoot.replaceChildren();
      if (!inBattle) {
        boons.close();
        game.controls?.cancel?.();
        const make = screens[name] || screens.title;
        screenRoot.append(make(data));
        const first = ['button.primary', 'button.node.open', 'button:not([aria-disabled])'].map((s) => screenRoot.querySelector(s)).find(Boolean);
        first?.focus({ preventScroll: true });
      } else {
        document.activeElement?.blur?.();
        if (game.world) { if (game.world !== battleWorld) newBattle(game.world); last = 0; ui.update(); }
      }
    },
    update() {
      const world = game.world;
      // a living diorama may be playing behind the title: let it show through
      if (screen === 'title') toggle(screenRoot.firstChild, 'live', !!game.session && !game.loading);
      if (screen !== 'battle' || !world) return;
      if (world !== battleWorld) newBattle(world);
      minimap.update();
      overlay_.update();
      const now = performance.now();
      if (now - last < 100) return;
      last = now;
      hud.update();
      selection.update();
      build.update();
      rival.update(waveWarning);
      guide.update({ wave: rival.wave });
      boons.update();
      watch(world);
      voice.update();
      // one minute's notice, with time still to change the answer
      if (world.time >= warnAt(world) && world.time < warnAt(world) + 30 && warned !== world) {
        const w = weaker(world, game.local || 0);
        if (w) {
          warned = world;
          toast(`In one minute the weaker Heart withers: now ${whose(w)} (you ${w.you}%, rival ${w.them}%)`, 'alarm epoch');
          game.audio?.ui('alert');
        }
      }
    },
    toast,
    mark: (x, y, type) => overlay_.mark(x, y, type),
    askSiphon: (x, y, res, kind) => overlay_.askSiphon(x, y, res, kind),
    /** optional: feed drained world events for richer alerts */
    event(e) {
      const me = game.local || 0;
      voice.event(e);
      if (e.type === 'reject' && e.team === me) toast(e.reason);
      else if (e.type === 'alert' && e.x !== undefined && (e.team === undefined || e.team === me)) alert(e.x, e.y, e.msg);
      else if (e.type === 'alert' && e.x === undefined && (e.team === undefined || e.team === me)) {
        // news from the whole planet (the Quickening): a banner with nowhere to look
        const w = /wither/i.test(e.msg) && game.world && weaker(game.world, me);
        toast(w ? `The weaker Heart begins to wither: ${whose(w)}` : e.msg, 'alarm epoch');
        game.audio?.ui('alert');
      } else if (e.type === 'omen') {
        const o = OMEN_BY_ID[e.id];
        if (e.phase === 'warn') { game.lastAlert = { x: e.x, y: e.y }; minimap.ping(e.x, e.y); toast(`${o.name}. ${o.line}  ·  Space to look`, 'alarm epoch'); }
        else if (e.phase === 'claimed') toast(e.team === me ? `${o.name} is yours. ${o.gift}` : `The rival has taken the ${o.name.replace(/^The /, '')}`, 'alarm');
      } else if (e.type === 'champion') {
        const c = CHAMPION_BY_ID[e.id];
        if (e.phase === 'rise') { game.lastAlert = { x: e.x, y: e.y }; minimap.ping(e.x, e.y); toast(`${c.name} is coming for your Heart. ${c.line}`, 'alarm epoch'); }
        else toast(`${c.name} is dead. +${CHAMPION.prize} Codons, and a choice of evolution`);
      } else if (e.type === 'milestone' && e.team === me) toast(`Hunger sated: ${MILESTONES[e.id]?.name || e.id}`);
    },
    openPause() {
      if (screen !== 'battle' || overlay || boons.open) return;
      pausedBefore = game.paused;
      game.controls?.cancel?.();
      game.setPaused(true);
      setOverlay('pause');
    },
    closePause() {
      if (!overlay) return;
      setOverlay(null);
      game.setPaused(pausedBefore);
    },
    get blocking() { return screen !== 'battle' || !!overlay || boons.open; },
    get screen() { return screen; },
    get buildArmed() { return build.armed; },
    armBuild: (on) => build.arm(on),
    buildKey: (k) => build.key(k),
    toggleEvolutions: () => hud.toggleEvo(),
  };

  addEventListener('keydown', (e) => {
    const esc = e.code === 'Escape';
    if (boons.open && screen === 'battle') {
      const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (n) { e.preventDefault(); boons.pick(n[1] - 1); }
      else if (e.code === 'KeyR') boons.reroll();
      else if (e.code === 'KeyX') boons.banish();
      else if (esc) e.preventDefault();
      return;
    }
    if (overlay && esc) {
      e.preventDefault();
      if (overlay === 'pause') ui.closePause(); else setOverlay('pause');
      return;
    }
    if (screen === 'event' || screen === 'feast') {
      const n = /^Digit([1-4])$/.exec(e.code);
      if (n) { e.preventDefault(); screenRoot.querySelectorAll('.choice, .gene')[n[1] - 1]?.click(); }
    } else if (esc && (screen === 'codex' || screen === 'settings' || screen === 'strains' || screen === 'memory' || screen === 'deeds')) {
      e.preventDefault();
      screenRoot.querySelector('.back, .page-head .act, .plate .primary')?.click();
    }
  }, true);

  show(hudRoot, false);
  show(worldRoot, false);
  return ui;
}
