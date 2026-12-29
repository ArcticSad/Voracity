// In-world annotations drawn over the canvas: tool previews, order marks, destination
// lines, "why is this machine idle" badges and the siphon's resource chooser.
import { el, btn } from './dom.js';
import { BUILDINGS, RES, resName, costList, mul } from './cfg.js';
import { resIcon, glyph } from './icons.js';
import { organStatus } from './selection.js';
import { needsOf } from './flow.js';

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const MAX_BADGES = 8, MAX_LINES = 40;
const MARK = { move: '#b6ec6a', attack: '#ff6a52', rally: '#f0b552' };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const icon = (svg, x, y, s) => svg.replace('<svg', `<svg x="${x}" y="${y}" width="${s}" height="${s}"`);

/** What to show over an idle machine, or null. */
export function badgeFor(world, b) {
  const cat = BUILDINGS[b.kind].cat;
  if (b.progress < 1 || !(cat === 'extract' || cat === 'refine' || cat === 'hatch' || b.kind === 'siphon')) return null;
  const [msg, sev] = organStatus(world, b);
  if (sev === 'ok' || sev === 'info') return null;
  if (/psyche/i.test(msg)) return { type: 'psyche', msg };
  if (/^Starved/.test(msg)) {
    const short = needsOf(b).find(([r, n]) => b.inv[RES.indexOf(r)] < n);
    const res = short?.[0] ?? (typeof b.res === 'number' ? RES[b.res] : b.res);
    return { type: 'starved', res, msg };
  }
  return { type: 'blocked', msg };
}

export function createOverlay(game) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'worldfx');
  svg.setAttribute('aria-hidden', 'true');
  const chooser = el('div', { class: 'chooser panel', hidden: true, role: 'dialog', 'aria-label': 'Choose what the siphon draws' });
  const marks = [], since = new Map();
  let badges = [], badgeAt = -1, ask = null, html = '', cur = null;
  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; });
  addEventListener('pointerdown', (e) => { if (ask && !chooser.contains(e.target)) closeChooser(); }, true);
  // any command means the player has moved on: never leave the chooser in the way
  addEventListener('keydown', () => { if (ask) closeChooser(); }, true);

  const me = () => game.local || 0;
  function project(x, y, lift = 0.1) {
    const cam = game.ctx.camera, r = game.ctx.renderer.domElement.getBoundingClientRect();
    const v = cam.position.clone().set(x, game.ctx.heightAt(x, y) + lift, y).project(cam);
    return v.z > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  }
  const path = (pts) => pts.every(Boolean) ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '';
  const square = (x, y, size = 1, inset = 0.08) => path([[x + inset, y + inset], [x + size - inset, y + inset], [x + size - inset, y + size - inset], [x + inset, y + size - inset]].map((p) => project(...p))) + 'Z';
  function chevron(x, y, dir, color) {
    const fx = DX[dir], fy = DY[dir], cx = x + 0.5, cy = y + 0.5;
    const d = path([
      project(cx - fx * 0.12 - fy * 0.24, cy - fy * 0.12 + fx * 0.24, 0.35),
      project(cx + fx * 0.2, cy + fy * 0.2, 0.35),
      project(cx - fx * 0.12 + fy * 0.24, cy - fy * 0.12 - fx * 0.24, 0.35),
    ]);
    return d ? `<path d="${d}" class="chev" stroke="${color}"/>` : '';
  }
  function label(x, y, text, cls = '') {
    const w = text.length * 6.6 + 18;
    const lx = Math.min(x + 18, innerWidth - w - 6), ly = Math.min(y + 22, innerHeight - 30);
    return `<g class="tag ${cls}" transform="translate(${lx.toFixed(0)} ${ly.toFixed(0)})"><rect width="${w.toFixed(0)}" height="22" rx="2"/><text x="9" y="15">${esc(text)}</text></g>`;
  }

  function placeText(world, p) {
    const def = BUILDINGS[p.kind];
    if (!p.ok) {
      if (p.reason !== 'Not enough matter') return [p.reason, 'bad'];
      const team = world.teams[me()], m = mul(team, 'build.cost');
      const lack = costList(def.cost).map(([r, n]) => [r, Math.ceil(n * m - 1e-9) - Math.floor(team.pool[RES.indexOf(r)])]).filter((e) => e[1] > 0);
      return [`Short ${lack.map(([r, n]) => `${n} ${resName(r).toLowerCase()}`).join(', ')}`, 'bad'];
    }
    if (def.ores) return [`+${(def.rate * p.ores * mul(world.teams[me()], 'extract.rate')).toFixed(1)}/s ${resName(RES[p.ore - 1]).toLowerCase()}`, 'good'];
    if (p.res) return [`Will draw ${resName(p.res).toLowerCase()}`, 'good'];
    return null;
  }

  function toolPreview(world) {
    const p = game.controls?.preview;
    if (!p) return '';
    let s = '';
    if (p.type === 'place') {
      s += `<path d="${square(p.x, p.y, p.size, 0.02)}" class="foot ${p.ok ? 'good' : 'bad'}"/>`;
      const t = placeText(world, p);
      if (p.kind === 'valve' || p.kind === 'tendon') s += chevron(p.x, p.y, game.placement?.rot || 0, '#f4ffd8');
      if (t) s += label(mx, my, t[0], t[1]);
      else if (p.kind === 'valve' || p.kind === 'tendon') s += label(mx, my, 'R turns it');
    } else if (p.type === 'vein') {
      for (const c of p.cells) {
        s += `<path d="${square(c.x, c.y)}" class="foot ${c.bad ? 'bad' : 'good'}"/>`;
        if (c.kind === 'crossvein') s += chevron(c.x, c.y, c.dir, '#ffd37a');
        else s += chevron(c.x, c.y, c.dir, c.bad ? '#ff8a76' : '#f4ffd8');
      }
      const into = p.target ? ` into ${BUILDINGS[p.target.kind].name}` : '';
      const extra = p.ganglion ? ' · splits here' : p.cells.some((c) => c.kind === 'crossvein') ? ' · crosses' : '';
      s += label(mx, my, p.ok ? `${p.cost} biomass${into}${extra}` : p.reason, p.ok ? 'good' : 'bad');
    } else if (p.type === 'veinHover') {
      if (p.erasing) s += label(mx, my, 'Ripping up veins', 'bad');
      else if (p.on === 'vein' || p.on === 'valve') s += label(mx, my, 'Drag to extend or branch · click turns · right-drag removes');
      else if (p.on) s += label(mx, my, `Drag out of the ${BUILDINGS[p.on].name}`, 'good');
      else s += chevron(p.x, p.y, p.rot, '#f4ffd8');
    }
    return s;
  }

  function orderMarks(now) {
    let s = '';
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], k = (now - m.t) / 900;
      if (k >= 1) { marks.splice(i, 1); continue; }
      const r = 0.85 - 0.55 * Math.min(1, k * 1.8);
      const pts = Array.from({ length: 16 }, (_, j) => project(m.x + Math.cos(j / 16 * 6.283) * r, m.y + Math.sin(j / 16 * 6.283) * r));
      const d = path(pts);
      if (d) s += `<path d="${d}Z" class="mark" stroke="${MARK[m.type]}" opacity="${(1 - k * k).toFixed(2)}"/>`;
    }
    return s;
  }

  function routes(world) {
    let s = '', n = 0;
    const seen = new Set();
    for (const id of game.selection) {
      if (n >= MAX_LINES) break;
      const u = world.units.get(id);
      if (u) {
        const o = u.order;
        if (u.team !== me() || !o || !(o.t === 'move' || o.t === 'amove' || o.t === 'attack')) continue;
        const t = o.t === 'attack' ? world.units.get(o.target) || world.buildings.get(o.target) : null;
        const x = t ? t.cx ?? t.x : o.x, y = t ? t.cy ?? t.y : o.y;
        if (x === undefined) continue;
        const d = path([project(u.x, u.y), project(x, y)]);
        if (!d) continue;
        const color = o.t === 'move' ? MARK.move : MARK.attack;
        s += `<path d="${d}" class="route" stroke="${color}"/>`;
        const key = `${Math.round(x / 2)},${Math.round(y / 2)}`;
        if (!seen.has(key)) { seen.add(key); const q = project(x, y); s += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4" fill="${color}" class="dot"/>`; }
        n++;
      } else {
        const b = world.buildings.get(id);
        if (!b?.rally || b.team !== me()) continue;
        const a = project(b.cx, b.cy), q = project(b.rally.x, b.rally.y);
        if (!a || !q) continue;
        s += `<path d="${path([a, q])}" class="route" stroke="${MARK.rally}"/><path d="M${q[0]} ${q[1]}v-22l14 5-14 6" class="flag"/>`;
        n++;
      }
    }
    return s;
  }

  function refreshBadges(world) {
    if (world.time - badgeAt < 0.25 && world.time >= badgeAt) return;
    badgeAt = world.time;
    const out = [];
    for (const b of world.buildings.values()) {
      if (b.team !== me()) continue;
      const badge = badgeFor(world, b);
      if (!badge) { since.delete(b.id); continue; }
      if (!since.has(b.id)) since.set(b.id, world.time);
      // brief gaps between deliveries are not worth a warning
      if (world.time - since.get(b.id) >= 2.5) out.push({ ...badge, b });
    }
    badges = out;
  }

  function drawBadges(world) {
    refreshBadges(world);
    const cx = innerWidth / 2, cy = innerHeight / 2;
    return badges.filter((g) => !g.b.dead)
      .map((g) => ({ g, p: project(g.b.cx, g.b.cy, 0.9 + g.b.size * 0.45) }))
      .filter(({ p }) => p && p[0] > 0 && p[1] > 60 && p[0] < innerWidth && p[1] < innerHeight)
      .sort((a, b) => Math.hypot(a.p[0] - cx, a.p[1] - cy) - Math.hypot(b.p[0] - cx, b.p[1] - cy))
      .slice(0, MAX_BADGES)
      .map(({ g, p }) => {
        let art;
        if (g.type === 'starved' && g.res) art = icon(resIcon(g.res), -9, -9, 18);
        else if (g.type === 'psyche') art = `<g style="color:#efe6d2">${icon(glyph('psyche'), -10, -10, 20)}</g>`;
        else art = '<path d="M-7 0h14" stroke="#e2a94a" stroke-width="4.5"/>'; // no way out
        const why = !game.controls?.preview && Math.hypot(mx - p[0], my - p[1]) < 18 ? label(mx, my, g.msg, 'bad') : '';
        return `<g class="badge ${g.type}" transform="translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})"><circle r="13"/>${art}</g>${why}`;
      }).join('');
  }

  function closeChooser() { ask = null; chooser.hidden = true; }
  function askSiphon(x, y, res, kind = 'siphon') {
    ask = { x, y, kind, until: performance.now() + 6000, placed: false };
    cur = res;
    const picks = RES.map((id) => {
      const b = btn('rpick' + (id === res ? ' on' : ''), () => {
        const w = game.world, at = w?.buildings.get(w.occ[y * w.W + x]);
        if (at?.kind === kind) game.issue({ t: 'config', id: at.id, res: id });
        game.audio?.ui('click');
        closeChooser();
      }, el('span', { html: resIcon(id) }));
      b.title = resName(id); b.setAttribute('aria-label', resName(id));
      return b;
    });
    chooser.replaceChildren(el('div', 'lbl', kind === 'valve' ? `Valve lets ${resName(res)} straight through. Change?` : `Siphon draws ${resName(res)}. Change?`), el('div', 'rpicks', picks));
    chooser.hidden = false;
  }
  function placeChooser(world) {
    if (!ask) return;
    const at = world.buildings.get(world.occ[ask.y * world.W + ask.x]);
    if (at?.kind === ask.kind) ask.placed = true;
    else if (ask.placed) return closeChooser();
    if (performance.now() > ask.until) return closeChooser();
    const p = project(ask.x + 0.5, ask.y + 0.5, 0);
    if (!p) return;
    chooser.style.left = Math.max(8, Math.min(innerWidth - 300, p[0] - 140)) + 'px';
    // well clear of the siphon itself: the next thing the player does is drag out of it
    chooser.style.top = Math.max(60, p[1] - 150) + 'px';
  }

  function update() {
    const world = game.world;
    if (!world || !game.ctx?.camera) return;
    const s = drawBadges(world) + routes(world) + orderMarks(performance.now()) + toolPreview(world);
    if (s !== html) { html = s; svg.innerHTML = s; }
    placeChooser(world);
  }
  return {
    node: svg, chooser, update, askSiphon,
    mark(x, y, type = 'move') { marks.push({ x, y, type, t: performance.now() }); if (marks.length > 6) marks.shift(); },
    reset() { marks.length = 0; since.clear(); badges = []; badgeAt = -1; html = ''; svg.innerHTML = ''; closeChooser(); },
  };
}
