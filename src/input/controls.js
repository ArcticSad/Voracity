// Classic RTS input. Owns selection, placement mode, the vein tool and targeted orders.
import * as THREE from 'three';
import { BUILDINGS, UNITS, POWERS } from '../ui/cfg.js';
import { findVeinPath } from './veinpath.js';

export function createControls(game) {
  const me = () => game.local || 0;
  const dom = () => game.ctx?.renderer?.domElement;
  const groups = {};
  let mode = null; // null | 'place' | 'vein' | 'attack' | 'rally' | 'power'
  let powerId = null;
  let mouse = { x: innerWidth / 2, y: innerHeight / 2, in: false };
  let drag = null; // {kind:'box'|'vein'|'pan'|'paint', ...}
  let ghostKey = '', veinCells = [];
  let lastClick = { t: 0, id: null }, lastRecall = { t: 0, n: null };
  const held = new Set();
  const boxEl = document.createElement('div');
  boxEl.className = 'selbox';
  boxEl.hidden = true;
  document.body.append(boxEl);

  const blocked = () => !game.world || game.ui?.blocking;
  const ground = (x = mouse.x, y = mouse.y) => game.rig?.screenToGround(x, y);
  const sound = (n) => game.audio?.ui(n);
  const things = () => [...game.selection].map((id) => game.world.units.get(id) || game.world.buildings.get(id)).filter(Boolean);
  const myUnits = () => things().filter((t) => t.team === me() && game.world.units.has(t.id)).map((t) => t.id);
  const myOrgans = () => things().filter((t) => t.team === me() && game.world.buildings.has(t.id));
  const myHatcheries = () => myOrgans().filter((b) => BUILDINGS[b.kind]?.cat === 'hatch').map((b) => b.id);

  const tileVis = (x, y) => {
    const w = game.world, v = w.vis?.[me()];
    return v ? v[Math.floor(y) * w.W + Math.floor(x)] : 2;
  };
  function pickAt(g) {
    const w = game.world;
    let best = null, bd = Infinity;
    for (const u of w.units.values()) {
      if (u.team !== me() && tileVis(u.x, u.y) !== 2) continue;
      const d = Math.hypot(u.x - g.x, u.y - g.y) - (UNITS[u.kind]?.radius || u.radius || 0.4);
      if (d < 0.35 && d < bd) { bd = d; best = u; }
    }
    if (best) return best;
    const tx = Math.floor(g.x), ty = Math.floor(g.y);
    if (tx < 0 || ty < 0 || tx >= w.W || ty >= w.H) return null;
    const b = w.buildings.get(w.occ[ty * w.W + tx]);
    return b && (b.team === me() || tileVis(tx, ty) >= 1) ? b : null;
  }

  const v = new THREE.Vector3();
  function toScreen(x, y, lift) {
    const cam = game.ctx?.camera, el = dom();
    if (!cam || !el) return null;
    v.set(x, (game.ctx.heightAt?.(x, y) || 0) + lift, y).project(cam);
    if (v.z > 1) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }
  function unitsInRect(x0, y0, x1, y1, filter) {
    const out = [];
    for (const u of game.world.units.values()) {
      if (u.team !== me() || (filter && !filter(u))) continue;
      const p = toScreen(u.x, u.y, UNITS[u.kind]?.fly ? 1.6 : 0.35);
      if (p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) out.push(u.id);
    }
    return out;
  }
  function select(ids, add) {
    if (!add) game.selection.clear();
    for (const id of ids) game.selection.add(id);
    if (ids.length) sound('select');
  }

  // ---- modes ----
  function clearGhost() { ghostKey = ''; veinCells = []; game.buildingsView?.setGhost?.(null); }
  function cancel() {
    if (!mode) return false;
    mode = null; powerId = null; drag = null;
    game.placement = null;
    clearGhost();
    setCursor();
    return true;
  }
  function setCursor() {
    const el = dom();
    if (el) el.style.cursor = mode === 'attack' || mode === 'power' || mode === 'rally' ? 'crosshair' : mode ? 'cell' : 'default';
  }
  function enter(m) { cancel(); mode = m; setCursor(); }
  function place(kind) {
    if (kind === 'vein') return veinTool();
    enter('place');
    game.placement = { kind, rot: 0, res: null };
    updateGhost();
  }
  function veinTool() {
    if (mode === 'vein') return cancel();
    enter('vein');
    game.placement = { kind: 'vein', rot: 0, res: null };
    updateGhost();
  }
  function attackMove() { if (myUnits().length) enter('attack'); }
  function rally() { if (myHatcheries().length) enter('rally'); }
  function power(id) {
    const p = game.world.teams[me()].powers?.find((q) => q.id === id);
    if (!p) return;
    enter('power'); powerId = id;
    game.ui?.toast?.(`${POWERS[id]?.name || id}: click a target, right-click to cancel`);
  }

  function placementAt(g) {
    const d = BUILDINGS[game.placement.kind];
    return { x: Math.round(g.x - d.size / 2), y: Math.round(g.y - d.size / 2) };
  }
  function updateGhost() {
    if (!game.placement || !game.world) return;
    const g = mouse.in ? ground() : null;
    if (mode === 'vein') {
      if (!g) return;
      const tx = Math.floor(g.x), ty = Math.floor(g.y);
      const s = drag?.kind === 'vein' ? drag : { sx: tx, sy: ty };
      const key = `v${s.sx},${s.sy},${tx},${ty},${game.world.buildings.size}`;
      if (key === ghostKey) return;
      ghostKey = key;
      veinCells = drag ? findVeinPath(game.world, me(), s.sx, s.sy, tx, ty) : [[tx, ty]];
      game.buildingsView?.setGhost?.({ cells: veinCells });
    } else if (mode === 'place') {
      if (!g) return;
      const { kind, rot } = game.placement;
      const { x, y } = placementAt(g);
      const ok = game.world.canPlace(me(), kind, x, y, rot).ok;
      const key = `p${kind},${x},${y},${rot},${ok}`;
      if (key === ghostKey) return;
      ghostKey = key;
      game.buildingsView?.setGhost?.({ kind, x, y, rot, ok });
    }
  }
  function tryBuild(g, quiet) {
    const { kind, rot, res } = game.placement;
    const { x, y } = placementAt(g);
    const check = game.world.canPlace(me(), kind, x, y, rot);
    if (!check.ok) {
      if (!quiet) { sound('deny'); game.ui?.toast?.(check.reason || 'Cannot grow there'); }
      return false;
    }
    game.issue({ t: 'build', kind, x, y, rot, res });
    sound('place');
    return true;
  }

  // ---- orders ----
  function orderAt(x, y, queue) {
    const units = myUnits(), hatch = myHatcheries();
    const target = pickAt({ x, y });
    if (units.length) {
      if (target && target.team !== me()) game.issue({ t: 'attack', units, target: target.id, queue });
      else game.issue({ t: 'move', units, x, y, queue });
    }
    if (hatch.length) game.issue({ t: 'rally', ids: hatch, x, y });
    if (units.length || hatch.length) sound('order');
  }
  /** resolve a pending targeted order (attack-move, rally, power) */
  function targetAt(x, y, keep) {
    if (mode === 'attack') {
      const units = myUnits(), target = pickAt({ x, y });
      if (target && target.team !== me()) game.issue({ t: 'attack', units, target: target.id, queue: keep });
      else game.issue({ t: 'amove', units, x, y, queue: keep });
    } else if (mode === 'rally') game.issue({ t: 'rally', ids: myHatcheries(), x, y });
    else if (mode === 'power') game.issue({ t: 'power', id: powerId, x, y });
    else return;
    sound('order');
    if (!keep || mode !== 'attack') cancel();
  }

  // ---- mouse ----
  function down(e) {
    if (blocked()) return;
    mouse = { x: e.clientX, y: e.clientY, in: true };
    if (e.button === 1) {
      e.preventDefault();
      drag = { kind: 'pan', x: e.clientX, y: e.clientY, prev: drag };
      return;
    }
    const g = ground();
    if (e.button === 2) {
      if (cancel()) return;
      if (g) orderAt(g.x, g.y, e.shiftKey);
      return;
    }
    if (e.button !== 0) return;
    if (mode === 'attack' || mode === 'rally' || mode === 'power') { if (g) targetAt(g.x, g.y, e.shiftKey); return; }
    if (mode === 'vein') { if (g) { drag = { kind: 'vein', sx: Math.floor(g.x), sy: Math.floor(g.y) }; ghostKey = ''; updateGhost(); } return; }
    if (mode === 'place') {
      if (!g) return;
      const built = tryBuild(g);
      if (BUILDINGS[game.placement.kind].size === 1) drag = { kind: 'paint', done: new Set([`${Math.floor(g.x)},${Math.floor(g.y)}`]) };
      else if (built && !e.shiftKey) cancel();
      return;
    }
    drag = { kind: 'box', x: e.clientX, y: e.clientY, moved: false };
  }
  function move(e) {
    mouse = { x: e.clientX, y: e.clientY, in: e.target === dom() || !!drag };
    if (!game.world) return;
    if (drag?.kind === 'pan') {
      game.rig?.panPixels?.(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
    } else if (drag?.kind === 'box') {
      drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5;
      if (drag.moved) {
        boxEl.hidden = false;
        Object.assign(boxEl.style, {
          left: Math.min(drag.x, e.clientX) + 'px', top: Math.min(drag.y, e.clientY) + 'px',
          width: Math.abs(e.clientX - drag.x) + 'px', height: Math.abs(e.clientY - drag.y) + 'px',
        });
      }
    } else if (drag?.kind === 'paint') {
      const g = ground();
      if (g) {
        const k = `${Math.floor(g.x)},${Math.floor(g.y)}`;
        if (!drag.done.has(k)) { drag.done.add(k); tryBuild(g, true); }
      }
    }
    updateGhost();
  }
  function up(e) {
    const d = drag;
    if (!d) return;
    if (d.kind === 'pan') { if (e.button === 1) drag = d.prev; return; }
    if (e.button !== 0) return;
    drag = null;
    boxEl.hidden = true;
    if (!game.world) return;
    if (d.kind === 'vein') {
      updateGhost();
      // recompute from the drag origin with the release tile
      const g = ground(e.clientX, e.clientY);
      const cells = g ? findVeinPath(game.world, me(), d.sx, d.sy, Math.floor(g.x), Math.floor(g.y)) : veinCells;
      if (cells.length) { game.issue({ t: 'veinPath', cells }); sound('place'); }
      else { sound('deny'); game.ui?.toast?.('No route for a vein there'); }
      ghostKey = '';
      return;
    }
    if (d.kind === 'paint') { if (!e.shiftKey) cancel(); return; }
    if (d.moved) {
      const x0 = Math.min(d.x, e.clientX), x1 = Math.max(d.x, e.clientX), y0 = Math.min(d.y, e.clientY), y1 = Math.max(d.y, e.clientY);
      let ids = unitsInRect(x0, y0, x1, y1);
      if (!ids.length) {
        ids = [...game.world.buildings.values()].filter((b) => {
          if (b.team !== me() || BUILDINGS[b.kind]?.cat === 'logistics') return false;
          const p = toScreen(b.cx, b.cy, 0.5);
          return p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
        }).map((b) => b.id);
      }
      if (ids.length || !e.shiftKey) select(ids, e.shiftKey);
      return;
    }
    const g = ground(e.clientX, e.clientY);
    const t = g && pickAt(g);
    const now = performance.now();
    if (!t) { if (!e.shiftKey) game.selection.clear(); return; }
    const double = lastClick.id === t.id && now - lastClick.t < 320;
    lastClick = { t: now, id: t.id };
    if (double && t.team === me() && game.world.units.has(t.id)) {
      select(unitsInRect(0, 0, innerWidth, innerHeight, (u) => u.kind === t.kind), e.shiftKey);
    } else if (e.shiftKey && game.selection.has(t.id)) game.selection.delete(t.id);
    else select([t.id], e.shiftKey && t.team === me());
  }
  function wheel(e) {
    if (blocked()) return;
    e.preventDefault();
    game.rig?.zoom(e.deltaY * (e.deltaMode === 1 ? 33 : 1));
  }

  // ---- keyboard ----
  function focusIds(ids) {
    const list = ids.map((id) => game.world.units.get(id) || game.world.buildings.get(id)).filter(Boolean);
    if (!list.length) return;
    const x = list.reduce((s, t) => s + (t.x ?? 0) + (t.size ? t.size / 2 : 0), 0) / list.length;
    const y = list.reduce((s, t) => s + (t.y ?? 0) + (t.size ? t.size / 2 : 0), 0) / list.length;
    game.rig?.focus(x, y);
  }
  function group(n, assign) {
    if (assign) { groups[n] = [...game.selection]; game.ui?.toast?.(`Group ${n} bound (${groups[n].length})`); return; }
    const ids = (groups[n] || []).filter((id) => game.world.units.has(id) || game.world.buildings.has(id));
    if (!ids.length) return;
    select(ids, false);
    const now = performance.now();
    if (lastRecall.n === n && now - lastRecall.t < 350) focusIds(ids);
    lastRecall = { n, t: now };
  }
  function keydown(e) {
    if (e.defaultPrevented || !game.world) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (game.ui?.blocking) return;
    const k = e.key.toLowerCase();
    const code = e.code;
    const eat = () => e.preventDefault();
    if (/^Digit\d$/.test(code)) { eat(); group(+code.slice(5), e.ctrlKey || e.metaKey); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (code.startsWith('Arrow')) { eat(); held.add(code); return; }
    if (e.repeat && k !== 'q' && k !== 'e') return;
    if (code === 'Escape') {
      eat();
      if (cancel()) return;
      if (game.ui?.buildArmed) { game.ui.armBuild(false); return; }
      game.ui?.openPause();
      return;
    }
    if (code === 'KeyP' || code === 'Pause') { eat(); game.setPaused(!game.paused); return; }
    if (code === 'Tab') { eat(); game.ui?.toggleEvolutions(); return; }
    if (game.ui?.buildKey?.(k)) { eat(); return; }
    if (code === 'Space') { eat(); const a = game.lastAlert; if (a) game.rig?.focus(a.x, a.y); return; }
    if (code === 'F2') {
      eat(); cancel();
      select([...game.world.units.values()].filter((u) => u.team === me()).map((u) => u.id), false);
      return;
    }
    if (code === 'Delete' || code === 'Backspace') {
      const ids = myOrgans().filter((b) => b.kind !== 'heart').map((b) => b.id);
      if (ids.length) { eat(); game.issue({ t: 'demolish', ids }); sound('demolish'); }
      return;
    }
    if (k === 'q' || k === 'e') { held.add(k); return; }
    if (k === 'r') {
      if (game.placement) { game.placement.rot = (game.placement.rot + 1) % 4; ghostKey = ''; updateGhost(); }
      return;
    }
    if (k === 'b') { game.ui?.armBuild(true); return; }
    if (k === 'v') { veinTool(); return; }
    if (k === 'a') { attackMove(); return; }
    if (k === 's' || k === 'h') {
      const units = myUnits();
      if (units.length) { game.issue({ t: k === 's' ? 'stop' : 'hold', units }); sound('order'); }
      return;
    }
    const slot = 'zxcf'.indexOf(k);
    if (slot >= 0) { const p = game.world.teams[me()].powers?.[slot]; if (p) power(p.id); }
  }
  function keyup(e) { held.delete(e.code); held.delete(e.key.toLowerCase()); }

  // ---- held camera keys and edge scroll, on our own frame clock ----
  let raf = 0, prevT = performance.now();
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - prevT) / 1000);
    prevT = t;
    if (!game.rig || !game.world || game.ui?.blocking) return;
    let dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
    let dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
    if ((game.settings?.edgePan ?? true) && document.hasFocus() && mouse.inWindow) {
      if (mouse.x <= 2) dx -= 1; else if (mouse.x >= innerWidth - 3) dx += 1;
      if (mouse.y <= 2) dy -= 1; else if (mouse.y >= innerHeight - 3) dy += 1;
    }
    const speed = 30 * ((game.rig.dist || 42) / 42) * dt;
    if (dx || dy) { game.rig.pan(dx * speed, dy * speed); updateGhost(); }
    const yaw = (held.has('e') ? 1 : 0) - (held.has('q') ? 1 : 0);
    if (yaw) game.rig.rotate(yaw * 1.8 * dt);
    if (mode) updateGhost();
  }
  raf = requestAnimationFrame(frame);

  const track = (e) => { mouse = { ...mouse, x: e.clientX, y: e.clientY, inWindow: true }; };
  const leave = () => { if (mouse) mouse.inWindow = false; };
  const moveAll = (e) => { move(e); mouse.inWindow = true; };
  const blur = () => { held.clear(); drag = null; boxEl.hidden = true; };
  const noMenu = (e) => e.preventDefault();
  let bound = null;
  /** (re)bind to the render canvas; safe to call repeatedly */
  function attach() {
    const el = dom();
    if (!el || el === bound) return;
    bound = el;
    el.addEventListener('pointerdown', down);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', noMenu);
  }
  attach();
  addEventListener('pointermove', moveAll);
  addEventListener('pointerdown', track, true);
  addEventListener('pointerup', up);
  addEventListener('keydown', keydown);
  addEventListener('keyup', keyup);
  addEventListener('blur', blur);
  document.documentElement.addEventListener('mouseleave', leave);

  return {
    place, veinTool, attackMove, rally, power, cancel, orderAt, targetAt, attach,
    get mode() { return mode; },
    get targeting() { return mode === 'attack' || mode === 'rally' || mode === 'power'; },
    update() { attach(); },
    /** call when a new battle begins */
    reset() { cancel(); game.selection.clear(); for (const k in groups) delete groups[k]; held.clear(); attach(); },
    dispose() {
      cancelAnimationFrame(raf);
      bound?.removeEventListener('pointerdown', down);
      bound?.removeEventListener('wheel', wheel);
      bound?.removeEventListener('contextmenu', noMenu);
      removeEventListener('pointermove', moveAll);
      removeEventListener('pointerdown', track, true);
      removeEventListener('pointerup', up);
      removeEventListener('keydown', keydown);
      removeEventListener('keyup', keyup);
      removeEventListener('blur', blur);
      document.documentElement.removeEventListener('mouseleave', leave);
      boxEl.remove();
    },
  };
}
