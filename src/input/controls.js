// Classic RTS input. Owns selection, placement mode, the vein tool and targeted orders.
import * as THREE from 'three';
import { BUILDINGS, UNITS, POWERS } from '../ui/cfg.js';
import { perceives } from '../sim/signatures.js';
import { planVein, VeinTrace } from './veinpath.js';
import { suggestRes } from '../ui/flow.js';
import { mul } from '../ui/cfg.js';

const cursor = (body, x, y, fallback) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>${body}</svg>`)}") ${x} ${y}, ${fallback}`;
const ring = (c) => `<circle cx='16' cy='16' r='9' fill='none' stroke='#140a07' stroke-width='5'/><circle cx='16' cy='16' r='9' fill='none' stroke='${c}' stroke-width='2.5'/>`;
const CURSORS = {
  default: 'default',
  pick: 'pointer',
  attack: cursor(`${ring('#ff6a52')}<path d='M16 2v10M16 20v10M2 16h10M20 16h10' stroke='#ff6a52' stroke-width='2.5'/>`, 16, 16, 'crosshair'),
  move: cursor(`${ring('#b6ec6a')}<circle cx='16' cy='16' r='2.5' fill='#b6ec6a'/>`, 16, 16, 'crosshair'),
  target: 'crosshair',
  invalid: cursor(`${ring('#ff6a52')}<path d='M10 10l12 12' stroke='#ff6a52' stroke-width='3'/>`, 16, 16, 'not-allowed'),
  build: 'cell',
};
const BELTLIKE = new Set(['vein', 'crossvein', 'ganglion', 'valve', 'tendon']);
const DRAG_SOURCES = new Set(['extract', 'refine']);

export function createControls(game) {
  const me = () => game.local || 0;
  const dom = () => game.ctx?.renderer?.domElement;
  const groups = {};
  let mode = null; // null | 'place' | 'vein' | 'attack' | 'rally' | 'power'
  let powerId = null;
  let mouse = { x: innerWidth / 2, y: innerHeight / 2, in: false };
  let drag = null; // {kind:'box'|'vein'|'pan'|'paint'|'erase', ...}
  let ghostKey = '', plan = null;
  let preview = null; // read by the on-screen overlay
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
  /** the body drawn under the pointer: bodies stand above the soil, fliers well above, and small ones need slack */
  function unitAtScreen(sx, sy, g, foesOnly) {
    let best = null, bd = 1;
    for (const u of game.world.units.values()) {
      if (Math.abs(u.x - g.x) > 6 || Math.abs(u.y - g.y) > 6) continue;
      if (u.team === me() ? foesOnly : tileVis(u.x, u.y) !== 2 || !perceives(me(), u)) continue;
      const lift = UNITS[u.kind]?.fly ? 1.6 : 0.35, r = UNITS[u.kind]?.radius || u.radius || 0.4;
      const p = toScreen(u.x, u.y, lift), top = toScreen(u.x, u.y, lift + r);
      if (!p || !top) continue;
      const d = Math.hypot(p.x - sx, p.y - sy) / Math.max(14, Math.hypot(top.x - p.x, top.y - p.y) * 1.4);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  function pickAt(g, at, foesOnly) {
    const w = game.world;
    if (at) {
      const u = (foesOnly && unitAtScreen(at.x, at.y, g, true)) || unitAtScreen(at.x, at.y, g);
      if (u) return u;
    }
    let best = null, bd = Infinity;
    for (const u of w.units.values()) {
      if (u.team !== me() && (tileVis(u.x, u.y) !== 2 || !perceives(me(), u))) continue;
      const d = Math.hypot(u.x - g.x, u.y - g.y) - (UNITS[u.kind]?.radius || u.radius || 0.4);
      if (d < 0.35 && d < bd) { bd = d; best = u; }
    }
    if (best) return best;
    return bodyAt(g);
  }
  /**
   * The organ under the pointer. Organs stand up from the ground, so a click on a body
   * lands on the soil behind it: when that tile is bare, look a little toward the camera.
   */
  function bodyAt(g) {
    const w = game.world, cam = game.ctx?.camera?.position;
    const dx = cam ? cam.x - g.x : 0, dy = cam ? cam.z - g.y : 0, l = Math.hypot(dx, dy) || 1;
    for (const back of cam ? [0, 0.6, 1.1] : [0]) {
      const tx = Math.floor(g.x + (dx / l) * back), ty = Math.floor(g.y + (dy / l) * back);
      if (tx < 0 || ty < 0 || tx >= w.W || ty >= w.H) continue;
      const b = w.buildings.get(w.occ[ty * w.W + tx]);
      if (b && (b.team === me() || tileVis(tx, ty) >= 1) && (!back || !BELTLIKE.has(b.kind))) return b;
    }
    return null;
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
  function clearGhost() { ghostKey = ''; plan = null; preview = null; game.buildingsView?.setGhost?.(null); }
  function cancel() {
    if (!mode) return false;
    mode = null; powerId = null; drag = null;
    game.placement = null;
    clearGhost();
    setCursor();
    return true;
  }
  function setCursor(name) {
    const el = dom();
    if (!el) return;
    const c = CURSORS[name || (mode === 'attack' ? 'attack' : mode === 'power' || mode === 'rally' ? 'target' : mode ? 'build' : 'default')];
    if (el._cursor !== c) { el._cursor = c; el.style.cursor = c; }
  }
  /** pick a cursor from what is under the mouse */
  function hoverCursor() {
    if (mode === 'place') return setCursor(preview && !preview.ok ? 'invalid' : 'build');
    if (mode === 'vein') return setCursor(preview && !preview.ok ? 'invalid' : 'build');
    if (mode) return setCursor();
    if (!mouse.in || drag) return setCursor('default');
    const g = ground();
    if (!g) return setCursor('default');
    const t = pickAt(g, mouse, myUnits().length > 0);
    if (myUnits().length) {
      if (t && t.team !== me()) return setCursor('attack');
      const w = game.world, i = Math.floor(g.y) * w.W + Math.floor(g.x);
      return setCursor(w.map.tile[i] ? 'invalid' : 'move');
    }
    setCursor(t ? 'pick' : 'default');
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
  const tileOf = (g) => [Math.floor(g.x), Math.floor(g.y)];
  const organAt = (tx, ty) => {
    const w = game.world;
    return tx >= 0 && ty >= 0 && tx < w.W && ty < w.H ? w.buildings.get(w.occ[ty * w.W + tx]) : null;
  };
  function veinPlan(trace) {
    const team = game.world.teams[me()];
    return planVein(game.world, me(), trace.cells, team.pool[0], mul(team, 'build.cost'));
  }
  function startTrace(tx, ty, body) {
    return new VeinTrace(tx, ty, body ? { x: body.x, y: body.y, size: BUILDINGS[body.kind].size } : null);
  }
  function updateGhost() {
    if (!game.placement || !game.world) return;
    const g = mouse.in ? ground() : null;
    if (!g) return;
    const w = game.world, pool = w.teams[me()].pool;
    if (mode === 'vein') {
      const [tx, ty] = tileOf(g);
      const s = drag?.kind === 'vein' ? drag : null;
      const line = s?.trace.cells;
      const key = `v${line ? line.join(';') : `${tx},${ty}`},${w.topo},${Math.floor(pool[0])},${drag?.kind}`;
      if (key === ghostKey) return;
      ghostKey = key;
      if (line?.length > 1) {
        plan = veinPlan(s.trace);
        preview = { type: 'vein', ...plan };
        game.buildingsView?.setGhost?.(plan.ok ? { cells: plan.cells.map((c) => [c.x, c.y]) } : null);
      } else {
        plan = null;
        const b = organAt(tx, ty);
        const hover = b && b.team === me() ? b : null;
        preview = { type: 'veinHover', x: tx, y: ty, rot: game.placement.rot, on: hover?.kind || null, erasing: drag?.kind === 'erase', ok: !w.map.tile[ty * w.W + tx] };
        game.buildingsView?.setGhost?.(hover || drag?.kind === 'erase' ? null : { cells: [[tx, ty]] });
      }
    } else if (mode === 'place') {
      const { kind, rot } = game.placement;
      const { x, y } = placementAt(g);
      const check = w.canPlace(me(), kind, x, y, rot);
      const def = BUILDINGS[kind];
      let ores = 0, ore = 0;
      if (def.ores) {
        for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
          const o = w.map.ore[(y + j) * w.W + x + i];
          if (def.ores.includes(o)) { ores++; ore = o; }
        }
      }
      const res = kind === 'siphon' ? suggestRes(w, me(), x + 0.5, y + 0.5) : null;
      preview = { type: 'place', kind, x, y, size: def.size, ok: check.ok, reason: check.reason, ores, ore, res };
      const key = `p${kind},${x},${y},${rot},${check.ok}`;
      if (key === ghostKey) return;
      ghostKey = key;
      game.buildingsView?.setGhost?.({ kind, x, y, rot, ok: check.ok });
    }
  }
  function tryBuild(g, quiet) {
    const { kind, rot } = game.placement;
    let { res } = game.placement;
    const { x, y } = placementAt(g);
    const check = game.world.canPlace(me(), kind, x, y, rot);
    if (!check.ok) {
      if (!quiet) { sound('deny'); game.ui?.toast?.(check.reason || 'Cannot grow there'); }
      return false;
    }
    const filtered = kind === 'siphon' || kind === 'valve';
    if (filtered) res = suggestRes(game.world, me(), x + 0.5, y + 0.5);
    game.issue({ t: 'build', kind, x, y, rot, res });
    if (filtered) game.ui?.askSiphon?.(x, y, res, kind);
    sound('place');
    return true;
  }
  /** grow what the preview shows */
  function commitVein(p) {
    if (!p.path.length) { sound('deny'); game.ui?.toast?.(`No vein: ${p.reason || 'no route'}`); return; }
    if (p.ganglion) game.issue({ t: 'build', kind: 'ganglion', x: p.ganglion[0], y: p.ganglion[1], rot: 0 });
    game.issue({ t: 'veinPath', cells: p.path, exact: true });
    if (!p.ok) game.ui?.toast?.(p.reason);
    sound('place');
  }
  /** a click without a drag: turn the vein under it, or lay a single one */
  function clickVein(tx, ty) {
    const b = organAt(tx, ty);
    if (b && b.team === me() && (b.kind === 'vein' || b.kind === 'valve')) { game.issue({ t: 'aim', id: b.id, rot: b.rot + 1 }); sound('click'); }
    else if (!b) {
      const check = game.world.canPlace(me(), 'vein', tx, ty, game.placement.rot);
      if (check.ok) { game.issue({ t: 'build', kind: 'vein', x: tx, y: ty, rot: game.placement.rot }); sound('place'); }
      else { sound('deny'); game.ui?.toast?.(check.reason); }
    }
  }
  function eraseAt(g) {
    const [tx, ty] = tileOf(g);
    const b = organAt(tx, ty);
    if (!b || b.team !== me() || !BELTLIKE.has(b.kind) || drag.done.has(b.id)) return;
    drag.done.add(b.id);
    game.issue({ t: 'demolish', ids: [b.id] });
    sound('demolish');
  }

  // ---- orders ----
  function orderAt(x, y, queue, at) {
    const units = myUnits(), hatch = myHatcheries();
    const target = pickAt({ x, y }, at, true);
    if (units.length) {
      if (target && target.team !== me()) game.issue({ t: 'attack', units, target: target.id, queue });
      else game.issue({ t: 'move', units, x, y, queue });
    }
    if (hatch.length) game.issue({ t: 'rally', ids: hatch, x, y });
    if (units.length || hatch.length) {
      sound('order');
      const foe = units.length && target && target.team !== me();
      game.ui?.mark?.(foe ? target.cx ?? target.x : x, foe ? target.cy ?? target.y : y, foe ? 'attack' : units.length ? 'move' : 'rally');
    }
  }
  /** resolve a pending targeted order (attack-move, rally, power) */
  function targetAt(x, y, keep, at) {
    if (mode === 'attack') {
      const units = myUnits(), target = pickAt({ x, y }, at, true);
      if (target && target.team !== me()) game.issue({ t: 'attack', units, target: target.id, queue: keep });
      else game.issue({ t: 'amove', units, x, y, queue: keep });
      game.ui?.mark?.(x, y, 'attack');
    } else if (mode === 'rally') game.issue({ t: 'rally', ids: myHatcheries(), x, y });
    else if (mode === 'power') game.issue({ t: 'power', id: powerId, x, y });
    else return;
    if (mode !== 'attack') game.ui?.mark?.(x, y, mode === 'rally' ? 'rally' : 'attack');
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
      // in the vein tool, a right drag rips veins up; a plain right click puts the tool down
      if (mode === 'vein') {
        drag = { kind: 'erase', done: new Set(), x: e.clientX, y: e.clientY, moved: false };
        if (g) eraseAt(g);
        ghostKey = ''; updateGhost();
        return;
      }
      if (cancel()) return;
      if (g) orderAt(g.x, g.y, e.shiftKey, mouse);
      return;
    }
    if (e.button !== 0) return;
    if (mode === 'attack' || mode === 'rally' || mode === 'power') { if (g) targetAt(g.x, g.y, e.shiftKey, mouse); return; }
    if (mode === 'vein') {
      if (g) {
        const body = bodyAt(g);
        const feeds = body && body.team === me() && (DRAG_SOURCES.has(BUILDINGS[body.kind]?.cat) || body.kind === 'siphon');
        const [sx, sy] = feeds ? [Math.floor(body.cx), Math.floor(body.cy)] : tileOf(g);
        drag = { kind: 'vein', trace: startTrace(sx, sy, feeds ? body : null), x: e.clientX, y: e.clientY }; ghostKey = ''; updateGhost();
      }
      return;
    }
    if (mode === 'place') {
      if (!g) return;
      const built = tryBuild(g);
      if (BUILDINGS[game.placement.kind].size === 1) drag = { kind: 'paint', done: new Set([`${Math.floor(g.x)},${Math.floor(g.y)}`]) };
      else if (built && !e.shiftKey) cancel();
      return;
    }
    // a drag that starts on a feeder organ draws a vein out of it
    const under = g && bodyAt(g);
    const feeder = under && under.team === me() && (DRAG_SOURCES.has(BUILDINGS[under.kind]?.cat) || under.kind === 'siphon') ? under : null;
    drag = { kind: 'box', x: e.clientX, y: e.clientY, moved: false, feeder };
  }
  function move(e) {
    mouse = { x: e.clientX, y: e.clientY, in: e.target === dom() || !!drag };
    if (!game.world) return;
    if (drag?.kind === 'pan') {
      game.rig?.panPixels?.(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX; drag.y = e.clientY;
    } else if (drag?.kind === 'box') {
      drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5;
      if (drag.moved && drag.feeder && !e.shiftKey) {
        const { x, y, feeder } = drag;
        enter('vein');
        game.placement = { kind: 'vein', rot: 0, res: null };
        drag = { kind: 'vein', trace: startTrace(Math.floor(feeder.cx), Math.floor(feeder.cy), feeder), x, y, once: true };
      } else if (drag.moved) {
        boxEl.hidden = false;
        Object.assign(boxEl.style, {
          left: Math.min(drag.x, e.clientX) + 'px', top: Math.min(drag.y, e.clientY) + 'px',
          width: Math.abs(e.clientX - drag.x) + 'px', height: Math.abs(e.clientY - drag.y) + 'px',
        });
      }
    } else if (drag?.kind === 'erase') {
      drag.moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5;
      const g = ground();
      if (g) eraseAt(g);
    } else if (drag?.kind === 'paint') {
      const g = ground();
      if (g) {
        const k = `${Math.floor(g.x)},${Math.floor(g.y)}`;
        if (!drag.done.has(k)) { drag.done.add(k); tryBuild(g, true); }
      }
    }
    if (drag?.kind === 'vein') traceTo(e);
    updateGhost();
  }
  /** every position the pointer passed through, so a quick stroke keeps its shape */
  function traceTo(e) {
    const seen = e.getCoalescedEvents?.() ?? [];
    for (const p of seen.length ? seen : [e]) {
      const g = ground(p.clientX, p.clientY);
      if (g) drag.trace.to(g.x, g.y, e.shiftKey);
    }
  }
  function up(e) {
    const d = drag;
    if (!d) return;
    if (d.kind === 'pan') { if (e.button === 1) drag = d.prev; return; }
    if (d.kind === 'erase') {
      if (e.button !== 2) return;
      drag = null; ghostKey = '';
      if (!d.moved && !d.done.size) cancel(); else updateGhost();
      return;
    }
    if (e.button !== 0) return;
    drag = null;
    boxEl.hidden = true;
    if (!game.world) return;
    if (d.kind === 'vein') {
      const g = ground(e.clientX, e.clientY);
      if (g && mode === 'vein') {
        if (d.trace.cells.length > 1) commitVein(veinPlan(d.trace));
        else if (!d.trace.body) clickVein(...d.trace.cells[0]);
      }
      ghostKey = '';
      if (d.once) cancel(); else updateGhost();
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
    const t = g && pickAt(g, { x: e.clientX, y: e.clientY });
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
    if (game.ui?.buildArmed && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && game.ui.buildKey(k)) { eat(); return; }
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
      if (!game.placement) return;
      const g = mode === 'vein' && mouse.in ? ground() : null;
      const b = g && organAt(...tileOf(g));
      if (b && b.team === me() && (b.kind === 'vein' || b.kind === 'valve')) game.issue({ t: 'aim', id: b.id, rot: b.rot + 1 });
      else game.placement.rot = (game.placement.rot + 1) % 4;
      ghostKey = ''; updateGhost();
      return;
    }
    if (k === 'b') { game.ui?.armBuild(true); return; }
    if (k === 'v') { veinTool(); return; }
    if (k === 'a') { attackMove(); return; }
    if (k === 'g') {
      const units = myUnits().filter((id) => UNITS[game.world.units.get(id).kind].roots);
      if (units.length) { game.issue({ t: 'root', units }); sound('order'); }
      return;
    }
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
  let raf = 0, prevT = performance.now(), cursorT = 0;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - prevT) / 1000);
    prevT = t;
    if (!game.rig || !game.world || game.ui?.blocking) return;
    let dx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
    let dy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
    if ((game.settings?.edgePan ?? true) && document.hasFocus() && mouse.inWindow && !mouse.onHud) {
      if (mouse.x <= 2) dx -= 1; else if (mouse.x >= innerWidth - 3) dx += 1;
      if (mouse.y <= 2) dy -= 1; else if (mouse.y >= innerHeight - 3) dy += 1;
    }
    const speed = 30 * ((game.rig.dist || 42) / 42) * dt;
    if (dx || dy) { game.rig.pan(dx * speed, dy * speed); updateGhost(); }
    const yaw = (held.has('e') ? 1 : 0) - (held.has('q') ? 1 : 0);
    if (yaw) game.rig.rotate(yaw * 1.8 * dt);
    if (mode) updateGhost();
    if (t - cursorT > 60) { cursorT = t; hoverCursor(); }
  }
  raf = requestAnimationFrame(frame);

  const track = (e) => { mouse = { ...mouse, x: e.clientX, y: e.clientY, inWindow: true }; };
  const leave = () => { if (mouse) mouse.inWindow = false; };
  // a pointer resting on a control is using it, not asking the camera to move
  const HUD = 'button, input, select, .panel, .res, .psyche, .clock, .minimap, .build, .selection';
  const moveAll = (e) => { move(e); mouse.inWindow = true; // bars stop a few pixels short of the screen edge: look just inside it for what the pointer is over
    const under = e.clientY <= 2 ? document.elementFromPoint(e.clientX, 30) : e.target;
    mouse.onHud = !!under?.closest?.(HUD);
  };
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
    /** what the current tool would do, for the overlay */
    get preview() { return mode === 'place' || mode === 'vein' ? (mouse.in ? preview : null) : null; },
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
