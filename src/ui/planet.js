// The conquest map screen: a 3D planet (render/planet.js) with the atlas labels laid over it.
// Where WebGL cannot be had, the old engraved SVG map stands in.
import './planet.css';
import * as THREE from 'three';
import { TALE_BY_ID } from '../config/events.js';
import { hungersFor } from '../config/milestones.js';
import { BOON_BY_ID } from '../config/boons.js';
import { LAW_BY_ID } from '../config/laws.js';
import { CHAMPION_BY_ID } from '../config/champions.js';
import { AFFIX_BY_ID } from '../config/affixes.js';
import { BIOME_HAZARD, HAZARDS } from '../config/hazards.js';
import { el, btn, cap } from './dom.js';
import { STRAINS, BIOMES, resName } from './cfg.js';
import { glyph, resIcon } from './icons.js';
import { available } from '../meta/run.js';
import { PLASMID_BY_ID, VIAL_BY_ID } from '../config/plasmids.js';
import { FACES } from '../config/faces.js';
import { memoryEffects } from '../config/memory.js';
import { createPlanetView } from '../render/planet.js';

const TYPE = { battle: 'Rival territory', elite: 'Entrenched rival', boss: 'The First Hunger', feast: 'Feast', mutation: 'Mutation', event: 'Mutation', market: 'Gene Market', splice: 'Splicing pool', tangle: 'Tangled strand', echoes: 'Echoing hall', bed: 'Crossing bed', vault: 'Vault', rest: 'Dormancy', vow: 'The Old Witness' };
const TYPE_ICON = { battle: 'battle', elite: 'elite', boss: 'boss', feast: 'feast', mutation: 'event', event: 'event', market: 'market', splice: 'splice', tangle: 'tangle', echoes: 'echoes', bed: 'bed', vault: 'vault', rest: 'rest', vow: 'vow' };
const REWARD = {
  battle: 'Codons and 2 essence', elite: 'More Codons, 4 essence, and a rare evolution or a plasmid from its Heart', boss: '10 essence, and the planet',
  feast: 'A lasting provision or an evolution · 1 essence', mutation: 'A bargain with something strange · 1 essence', event: 'A bargain · 1 essence',
  market: 'Evolutions, plasmids and vials, for Codons', splice: 'Cut, copy or transmute an evolution', tangle: 'Up to a rare evolution, if you mend it well · 1 essence', echoes: 'Whatever you can pair from memory · 1 essence', bed: 'Two evolutions in, one child out · 1 essence', vault: 'One of two plasmids · 1 essence', rest: 'A dream, or a quiet advantage · 1 essence', vow: 'Swear something about the next battle, and be paid if you keep it · 1 essence',
};
const STOP = {
  market: 'Something trades here. It has no teeth, which is how you know it is dangerous.', tangle: 'A gene that has been put back in the wrong order. Someone patient could turn it round.', echoes: 'A hall where everything has been said twice, and nothing in the same place.', bed: 'Warm ground, dug into a square. Two things lie down in it. One gets up.', splice: 'Still water that takes a strand apart without tearing it.',
  vault: 'Old code, sealed by something that meant to come back.', rest: 'Nothing hunts here. The brood could sleep.', vow: 'Something old, with a great deal of time and one eye.', feast: 'No rival, only plenty.', mutation: 'No rival. Something else is here.',
};
const FIGHT = new Set(['battle', 'elite', 'boss']);

let live = null; // the one mounted map
/** regions each run had taken when last looked at, so a fresh victory is seen to grow */
const seen = new Map();

/** courses whose Hunger differs from region to region */
const VARIED = new Set([1, 2, 3, 4, 5, 6, 8]);
export function createPlanetScreen(game, ui, { page, chips, title, extras: { codon, lineageRow, plateFor } }) {
  let own = null; // a renderer of our own, only where the engine's is not there (dev bench)

  function make3d(run, root, grow) {
    let renderer = game.engine?.renderer, canvas = renderer?.domElement;
    if (game.planetFallback) throw new Error('planet: fallback forced');
    if (!renderer) {
      if (!own) {
        canvas = document.createElement('canvas');
        canvas.className = 'planet-canvas';
        own = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      }
      renderer = own;
      canvas = own.domElement;
      root.prepend(canvas);
    }
    if (renderer.getContext().isContextLost()) throw new Error('planet: context lost');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { view: createPlanetView({ renderer, run, reduced, grow }), renderer, canvas, reduced };
  }

  return function planet(data) {
    const run = data?.nodes ? data : data?.run || game.run;
    if (!run) return title();
    live?.dispose();

    const open = new Set(available(run).map((n) => n.id));
    const taken = new Set(run.history.map((h) => h.id));
    const before = seen.get(run.seed);
    const grow = before !== undefined && run.history.length > before ? run.history[run.history.length - 1].id : null;
    seen.set(run.seed, run.history.length);

    const info = el('aside', { class: 'region panel', 'aria-live': 'polite' });
    let shown = null;
    /** a rival's genome at a glance: its lineages, then the parts that are not common */
    const genome = (ids) => {
      const rank = { chimera: 0, apex: 0, rare: 1 }, odd = [...new Set(ids)].filter((id) => BOON_BY_ID[id]?.rarity in rank).sort((a, b) => rank[BOON_BY_ID[a].rarity] - rank[BOON_BY_ID[b].rarity]);
      return el('div', 'foe-genome', el('div', 'lbl', `${ids.length} evolutions`), lineageRow(ids), odd.length ? chips(odd.slice(0, 3)) : '', odd.length > 3 ? el('span', 'dim', `and ${odd.length - 3} more worth fearing`) : '');
    };
    const describe = (n) => {
      if (shown === n.id) return;
      shown = n.id;
      const rival = STRAINS[n.rival];
      const fight = FIGHT.has(n.type);
      const hazard = fight && HAZARDS[BIOME_HAZARD[n.biome]];
      const hidden = n.affixes?.length && (n.front ?? n.layer) > (run.front ?? run.layer) + memoryEffects(run.memory).sight && !taken.has(n.id);
      info.replaceChildren(
        el('div', 'lbl', TYPE[n.type] || cap(n.type)),
        el('h3', null, n.name),
        fight ? el('p', 'dim', `${BIOMES[n.biome]?.name || n.biome}. ${BIOMES[n.biome]?.desc || ''}`) : '',
        fight ? el('div', null,
          el('p', null, el('b', { style: `color:${rival?.accent || '#fff'}` }, rival?.name || n.rival), el('br'), el('span', 'dim', rival?.desc || '')),
          el('p', 'num', `Ferocity ${'▮'.repeat(Math.max(1, Math.round(n.difficulty * 3)))}  ·  map ${n.size}`),
          n.type === 'boss' ? el('div', 'law', el('div', 'lbl', 'The face it wears this time'), el('b', null, FACES[n.face ?? 'maw'].name), el('p', null, FACES[n.face ?? 'maw'].desc)) : '',
          LAW_BY_ID[n.law] ? el('div', 'law', el('div', 'lbl', 'Law of this ground, for both broods'), el('b', null, LAW_BY_ID[n.law].name), el('p', null, LAW_BY_ID[n.law].desc)) : '',
          hidden ? el('p', 'dim', 'Entrenched. Its adaptations are too far off to scent.')
            : (n.affixes || []).map((id) => el('p', null, el('b', null, AFFIX_BY_ID[id]?.name), el('br'), el('span', 'dim', AFFIX_BY_ID[id]?.desc))),
          CHAMPION_BY_ID[n.champion] ? el('div', 'law', el('div', 'lbl', 'Its champion will come for you'), el('b', null, CHAMPION_BY_ID[n.champion].name), el('p', null, CHAMPION_BY_ID[n.champion].desc, ' Kill it for 40 Codons and a choice of evolution.')) : '',
          n.rivalBoons?.length ? genome(n.rivalBoons) : '')
          : el('p', null, STOP[n.type] || ''),
        fight && !taken.has(n.id) ? el('div', 'asks', el('div', 'lbl', 'What this ground hungers for'), el('p', null, hungersFor(n.seed).filter((h) => VARIED.has(h.course)).map((h) => el('span', { title: h.desc }, h.name)))) : '',
        hazard ? el('div', 'row2', el('div', 'lbl', 'Hazard'), el('b', null, hazard.name), el('span', 'dim', hazard.line)) : '',
        el('div', 'row2', el('div', 'lbl', 'Reward'), el('span', null, REWARD[n.type] || '')),
        el('p', 'go', open.has(n.id) ? fight ? 'Click to descend' : 'Click to go there' : taken.has(n.id) ? fight ? 'Already devoured' : 'Already passed' : 'Not yet within reach'));
    };

    const items = [...(run.plasmids ?? []).map((id) => ['plasmid', PLASMID_BY_ID[id], id]), ...(run.vials ?? []).map((id) => ['vial', VIAL_BY_ID[id], id])].filter((x) => x[1]);
    const follow = (run.tales ?? []).filter((t) => TALE_BY_ID[t.id]);
    const belt = items.length || follow.length ? el('div', 'belt',
      items.map(([kind, it, id]) => el('span', { class: `ring-item k-${kind} rar-${it.rarity || 'common'}`, title: `${it.name}\n${it.desc}` }, el('img', { src: plateFor(kind, id), alt: it.name }), el('span', null, it.name))),
      follow.map((t) => el('span', { class: 'tale', title: 'This comes back to you after the next battle won, or before the First Hunger.' }, `${TALE_BY_ID[t.id].note}…`))) : '';
    const atlas = el('div', 'atlas');
    const bonus = Object.entries(run.startBonus || {}).filter((e) => e[1]);
    const root = page('planet',
      el('div', 'page-head row',
        el('div', null, el('h1', null, 'Voracity'), el('p', null, `${STRAINS[run.strain].name} ${run.depth ? ` · depth ${run.depth}` : ''} · front ${Math.min(6, (run.front ?? run.layer) + 1)} of 6 · essence ${run.essence}`), el('p', { class: 'awaits', title: FACES[run.nodes.at(-1).face ?? 'maw'].desc }, 'At the end waits ', el('b', null, FACES[run.nodes.at(-1).face ?? 'maw'].name)), el('div', 'purse', codon(run.codons ?? 0))),
        el('div', 'carried', el('div', 'lbl', 'Evolutions carried'), run.boons.length ? [lineageRow(run.boons), chips(run.boons)] : el('span', 'dim', 'None yet'),
          bonus.length ? el('div', 'bonus', el('span', 'lbl', 'Each battle '), bonus.map(([k, v]) => el('span', { class: 'c', title: resName(k), html: resIcon(k) }, el('span', 'num', (v > 0 ? '+' : '') + v)))) : ''),
        el('div', 'head-btns', btn('act', () => ui.show('codex', { back: 'planet' }), 'Codex'), btn('act', () => ui.show('title'), 'Title'))),
      belt, el('div', 'atlas-wrap', atlas, info));

    let three = null;
    try {
      three = make3d(run, root, grow);
    } catch (e) {
      console.warn('[planet] no 3D map, using the drawn one:', e.message);
    }

    let descend = (n) => game.enterRegion(n.id);
    let keyed = false;
    const buttons = new Map();
    for (const n of run.nodes) {
      const state = open.has(n.id) ? 'open' : taken.has(n.id) ? 'done' : 'far';
      const b = btn(`node ${state} t-${n.type}${FIGHT.has(n.type) ? '' : ' stop'}${n.layer > run.layer + 1 ? ' distant' : ''}`, () => { if (open.has(n.id)) descend(n); else { describe(n); three?.view.focus(n.id, true); } },
        el('span', { html: glyph(TYPE_ICON[n.type]) }), el('span', 'nname', n.name.replace(/^The /, ''), n.type === 'boss' ? el('em', 'nlaw', FACES[n.face ?? 'maw'].name) : LAW_BY_ID[n.law] && state !== 'done' ? el('em', 'nlaw', LAW_BY_ID[n.law].name) : ''));
      b.setAttribute('aria-label', `${n.name}, ${TYPE[n.type]}, ${state === 'open' ? 'can be entered' : state === 'done' ? 'conquered' : 'out of reach'}`);
      b.addEventListener('mouseenter', () => { describe(n); three?.view.hover(n.id); });
      b.addEventListener('mouseleave', () => three?.view.hover(null));
      b.addEventListener('focus', () => {
        describe(n);
        // only a real key press turns the globe: the screen's own opening focus must not
        const byKey = keyed && b.matches(':focus-visible');
        three?.view.hover(byKey ? n.id : null);
        if (byKey) three?.view.focus(n.id);
      });
      buttons.set(n.id, b);
      atlas.append(b);
    }
    describe(run.nodes.find((n) => open.has(n.id)) || run.nodes[0]);

    // arrows walk the graph: left and right between fronts, up and down within one
    root.addEventListener('keydown', (e) => {
      keyed = true;
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const id = [...buttons].find(([, b]) => b === document.activeElement)?.[0];
      const from = run.nodes.find((n) => n.id === id);
      let next = from ? null : run.nodes.find((n) => open.has(n.id));
      if (from && d[0]) next = run.nodes.filter((n) => n.layer === from.layer + d[0]).sort((a, b) => Math.abs(a.y - from.y) - Math.abs(b.y - from.y))[0];
      else if (from) next = run.nodes.filter((n) => n.layer === from.layer && (n.y - from.y) * d[1] > 0).sort((a, b) => Math.abs(a.y - from.y) - Math.abs(b.y - from.y))[0];
      buttons.get(next?.id)?.focus({ preventScroll: true, focusVisible: true });
    });

    if (!three) {
      drawnMap(run, atlas, buttons, taken);
      return root;
    }

    const { view, renderer, canvas, reduced } = three;
    root.classList.add('planet3d');
    atlas.append(el('p', 'planet-hint', 'Drag to turn · wheel to draw near · arrows and Enter to choose'));

    // ---------- pointer: drag with inertia, wheel, hover and click on the land itself ----------
    let press = null, over = null;
    const onNode = (e) => e.target.closest?.('.node');
    atlas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || onNode(e) || view.diving) return;
      press = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      atlas.setPointerCapture(e.pointerId);
      view.drag(true);
    });
    atlas.addEventListener('pointermove', (e) => {
      if (press) {
        const now = performance.now(), dx = e.clientX - press.x, dy = e.clientY - press.y;
        press.moved += Math.abs(dx) + Math.abs(dy);
        view.rotate(dx, dy, (now - press.t) / 1000);
        press.x = e.clientX; press.y = e.clientY; press.t = now;
        atlas.classList.add('dragging');
        return;
      }
      if (onNode(e) || view.diving) return;
      const c = canvas.getBoundingClientRect();
      const id = view.pick(e.clientX - c.left, e.clientY - c.top);
      if (id === over) return;
      over = id;
      view.hover(id);
      atlas.classList.toggle('over', open.has(id));
      if (id) describe(run.nodes.find((n) => n.id === id));
    });
    const lift = (e) => {
      if (!press) return;
      const click = press.moved < 6 && e.type === 'pointerup';
      view.release(performance.now() - press.t > 80);
      press = null;
      atlas.classList.remove('dragging');
      if (!click) return;
      const c = canvas.getBoundingClientRect();
      const id = view.pick(e.clientX - c.left, e.clientY - c.top);
      if (open.has(id)) descend(run.nodes.find((n) => n.id === id));
      else if (id) { describe(run.nodes.find((n) => n.id === id)); view.focus(id, true); }
    };
    atlas.addEventListener('pointerup', lift);
    atlas.addEventListener('pointercancel', lift);
    atlas.addEventListener('pointerleave', () => { if (!press) { over = null; view.hover(null); } });
    atlas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomBy(Math.exp(-Math.sign(e.deltaY) * 0.07)); }, { passive: false });

    // ---------- descend ----------
    let going = null;
    const skip = (e) => { e.preventDefault(); e.stopPropagation(); land(); };
    function unhook() {
      removeEventListener('keydown', skip, true);
      removeEventListener('pointerdown', skip, true);
    }
    function land() {
      if (!going) return;
      const n = going;
      going = null;
      unhook();
      game.enterRegion(n.id);
    }
    descend = (n) => {
      if (going || (game.loading && !game.backdrop)) return;
      game.audio?.ui('click');
      if (reduced || !FIGHT.has(n.type)) { game.enterRegion(n.id); return; }
      going = n;
      root.classList.add('diving');
      view.dive(n.id, 1.2);
      setTimeout(() => {
        if (!going) return;
        addEventListener('keydown', skip, true);
        addEventListener('pointerdown', skip, true);
      }, 0);
    };

    // ---------- loop ----------
    let raf = 0, last = performance.now(), dead = false, mounted = false;
    const size = new THREE.Vector2();
    const cache = new Map();
    const dispose = () => {
      if (dead) return;
      dead = true;
      cancelAnimationFrame(raf);
      going = null;
      unhook();
      view.dispose();
      if (live === handle) live = null;
      if (renderer === own) { own.dispose(); own.forceContextLoss(); own = null; canvas.remove(); }
    };
    const handle = { dispose, view };
    live = handle;
    const step = (now) => {
      if (dead) return;
      if ((mounted && !root.isConnected) || (game.loading && !game.backdrop)) return dispose();
      raf = requestAnimationFrame(step);
      if (!root.isConnected) return;
      mounted = true;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (renderer === own) {
        renderer.getSize(size);
        if (size.x !== innerWidth || size.y !== innerHeight) {
          renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
          renderer.setSize(innerWidth, innerHeight, false);
        }
      }
      // the globe fills the space the labels live in, a touch larger than it
      const a = atlas.getBoundingClientRect(), c = canvas.getBoundingClientRect();
      const f = view.frame;
      f.cx = a.left - c.left + a.width / 2;
      f.cy = a.top - c.top + a.height / 2 + 2;
      f.r = Math.min(a.height * 0.515, a.width * 0.43);
      view.render(dt);
      if (going) { if (view.landed) land(); return; }
      const k = a.width / (atlas.offsetWidth || a.width); // css zoom from the interface size
      for (const [id, b] of buttons) {
        const p = view.project(id);
        const x = (p.x + c.left - a.left) / k, y = (p.y + c.top - a.top) / k;
        // round the back of the world, or run off the foot of the page
        const fade = Math.max(0, Math.min(1, (p.facing - 0.06) / 0.24, (a.height / k - y - 12) / 30));
        const t = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-22px)`;
        const was = cache.get(id) || {};
        if (was.t !== t) b.style.transform = t;
        const o = fade.toFixed(2);
        if (was.o !== o) {
          b.style.opacity = o;
          b.style.pointerEvents = fade < 0.35 ? 'none' : '';
          b.style.zIndex = open.has(id) ? 3 : 2;
        }
        cache.set(id, { t, o });
        b.classList.toggle('hot', over === id);
      }
    };
    raf = requestAnimationFrame(step);
    return root;
  };
}

/** the engraved SVG map, for machines without WebGL */
function drawnMap(run, atlas, buttons, taken) {
  const W = 1000, H = 600;
  const pos = (n) => [105 + n.x * 790, 60 + n.y * 480];
  const byId = Object.fromEntries(run.nodes.map((n) => [n.id, n]));
  let rnd = run.seed >>> 0 || 1;
  const r = () => ((rnd = (Math.imul(rnd, 48271) >>> 0) || 1) / 4294967296);
  const blob = (x, y, R, k = 11) => {
    const pts = Array.from({ length: k }, (_, i) => { const a = (i / k) * 6.283, d = R * (0.7 + r() * 0.55); return [x + Math.cos(a) * d * 1.15, y + Math.sin(a) * d * 0.9]; });
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let d = `M${mid(pts[k - 1], pts[0])}`;
    pts.forEach((p, i) => (d += `Q${p} ${mid(p, pts[(i + 1) % k])}`));
    return d + 'z';
  };
  let art = `<defs><radialGradient id="globe" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#8a5a37"/><stop offset=".6" stop-color="#4c2a1c"/><stop offset="1" stop-color="#190d09"/></radialGradient><clipPath id="disc"><ellipse cx="500" cy="300" rx="495" ry="296"/></clipPath></defs>
    <ellipse cx="500" cy="300" rx="495" ry="296" fill="url(#globe)"/><g clip-path="url(#disc)">`;
  for (let i = 0; i < 26; i++) art += `<path d="${blob(r() * W, r() * H, 26 + r() * 80)}" fill="${['#a5703f', '#2a1510', '#6d2b22', '#6b5a2c', '#b9a47e'][i % 5]}" opacity="${(0.07 + r() * 0.13).toFixed(2)}"/>`;
  for (let i = 0; i < 34; i++) {
    let x = r() * W, y = r() * H, d = `M${x | 0} ${y | 0}`;
    for (let j = 0; j < 6; j++) { x += (r() - 0.35) * 46; y += (r() - 0.5) * 34; d += `L${x | 0} ${y | 0}`; }
    art += `<path d="${d}" fill="none" stroke="#120906" stroke-width="${(0.6 + r() * 1.8).toFixed(1)}" opacity=".55"/>`;
  }
  for (let i = 1; i < 8; i++) art += `<ellipse cx="500" cy="300" rx="${i * 70}" ry="296" fill="none" stroke="#efe6d2" stroke-width=".6" opacity=".09"/><path d="M0 ${i * 75}Q500 ${i * 75 + (i - 4) * 14} 1000 ${i * 75}" fill="none" stroke="#efe6d2" stroke-width=".6" opacity=".09"/>`;
  for (const n of run.nodes) {
    const [x, y] = pos(n);
    art += `<path d="${blob(x, y, n.type === 'boss' ? 78 : 50)}" fill="${BIOMES[n.biome]?.ground?.[1] || '#946a44'}" fill-opacity="${taken.has(n.id) ? .22 : .5}" stroke="#160b07" stroke-width="1.5"/>`;
    if (taken.has(n.id)) art += `<path d="${blob(x, y, 34)}" fill="${STRAINS[run.strain].color}" opacity=".55"/>`;
    const b = buttons.get(n.id);
    b.style.left = (x / W) * 100 + '%';
    b.style.top = (y / H) * 100 + '%';
  }
  art += '</g>';
  for (const [a, b] of run.edges) {
    const [x1, y1] = pos(byId[a]), [x2, y2] = pos(byId[b]);
    const walked = taken.has(a) && taken.has(b);
    const next = a === run.current;
    art += `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 - 24} ${x2} ${y2}" fill="none" stroke="${walked ? STRAINS[run.strain].color : next ? '#f3e9d2' : '#d9c9a8'}" stroke-width="${walked ? 4 : next ? 2.5 : 1.5}" stroke-dasharray="${walked ? '' : '3 7'}" stroke-linecap="round" opacity="${walked || next ? 1 : .45}"/>`;
  }
  atlas.prepend(el('div', { class: 'globe', html: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${art}</svg>` }));
}
